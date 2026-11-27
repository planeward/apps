import { and, desc, eq, inArray, isNull, max, sql } from "drizzle-orm";

import {
  getDb,
  pages,
  revisions,
  uploads,
  type Database,
  type Page,
  type Revision,
} from "@/db";
import { deleteObjects, presignGet } from "@/storage/s3";

import { parsePageContent, publishedTitleSchema } from "./page-input";
import {
  checkBaseVersion,
  nextRevisionNumber,
  pageStatus,
  revisionsToPrune,
  uploadsToCollect,
} from "./page-model";
import type {
  ConflictJson,
  DraftJson,
  PageImages,
  PublishedPageJson,
  RevisionJson,
  RevisionSummaryJson,
} from "./types";

/**
 * A channel's page. Both ids always come from verified claims (or, on the
 * dashboard, a channel checked against the claims' installation).
 */
export type PageScope = { installationId: string; channelId: string };

/** Who is writing: the viewer's `sub` and name. */
export type Actor = { id: string; name: string };

export type Outcome<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 400 | 404 | 409;
      error: string;
      conflict?: Omit<ConflictJson, "error">;
    };

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const fail = (status: 400 | 404, error: string) =>
  ({ ok: false, status, error }) as const;

function conflict(currentVersion: number, page: Page | undefined) {
  return {
    ok: false,
    status: 409,
    error: page?.draftUpdatedByName
      ? `${page.draftUpdatedByName} changed this page since you opened it.`
      : "This page changed since you opened it.",
    conflict: {
      currentVersion,
      updatedByName: page?.draftUpdatedByName ?? null,
    },
  } as const;
}

function inPage<T extends typeof pages | typeof revisions | typeof uploads>(
  table: T,
  scope: PageScope
) {
  return and(
    eq(table.installationId, scope.installationId),
    eq(table.channelId, scope.channelId)
  );
}

/** Serializes every write to one page. */
async function lockPage(tx: Tx, scope: PageScope) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${scope.installationId}::text || ':' || ${scope.channelId}::text, 0))`
  );
}

async function findPage(db: Database | Tx, scope: PageScope) {
  const [page] = await db
    .select()
    .from(pages)
    .where(inPage(pages, scope))
    .limit(1);
  return page;
}

/** Presigned links for `ids`, limited to this page's uploads. */
async function imageUrls(
  scope: PageScope,
  ids: readonly string[]
): Promise<PageImages> {
  if (ids.length === 0) return {};
  const rows = await getDb()
    .select({ id: uploads.id, objectKey: uploads.objectKey })
    .from(uploads)
    .where(and(inPage(uploads, scope), inArray(uploads.id, [...ids])));
  const signed = await Promise.all(
    rows.map(async (row) => [row.id, await presignGet(row.objectKey)] as const)
  );
  const images: PageImages = {};
  for (const [id, url] of signed) if (url) images[id] = url;
  return images;
}

function statusOf(page: Page | undefined) {
  return pageStatus(
    page
      ? {
          hasDraft: page.draftContent !== null,
          publishedRevisionId: page.publishedRevisionId,
          draftVersion: page.draftVersion,
          publishedVersion: page.publishedVersion,
        }
      : null
  );
}

function summary(
  revision: Pick<
    Revision,
    | "id"
    | "number"
    | "title"
    | "publishedAt"
    | "publishedByName"
    | "restoredFromNumber"
  >,
  publishedRevisionId: string | null | undefined
): RevisionSummaryJson {
  return {
    id: revision.id,
    number: revision.number,
    title: revision.title,
    publishedAt: revision.publishedAt.toISOString(),
    publishedByName: revision.publishedByName,
    restoredFromNumber: revision.restoredFromNumber,
    current: revision.id === publishedRevisionId,
  };
}

/**
 * The published page, with links for the published revision's images only:
 * members never get links to images that are only in the draft.
 */
export async function getPublished(scope: PageScope): Promise<{
  published: PublishedPageJson | null;
  status: ReturnType<typeof pageStatus>;
}> {
  const [row] = await getDb()
    .select({ page: pages, revision: revisions })
    .from(pages)
    .leftJoin(revisions, eq(revisions.id, pages.publishedRevisionId))
    .where(inPage(pages, scope))
    .limit(1);
  const status = statusOf(row?.page);
  const revision = row?.revision;
  if (!revision) return { published: null, status };
  return {
    published: {
      revisionId: revision.id,
      number: revision.number,
      title: revision.title,
      content: revision.content,
      images: await imageUrls(scope, revision.imageIds),
      publishedAt: revision.publishedAt.toISOString(),
      publishedByName: revision.publishedByName,
    },
    status,
  };
}

/** The editors' draft. */
export async function getDraft(scope: PageScope): Promise<DraftJson> {
  const [row] = await getDb()
    .select({
      page: pages,
      published: {
        number: revisions.number,
        publishedAt: revisions.publishedAt,
        publishedByName: revisions.publishedByName,
      },
    })
    .from(pages)
    .leftJoin(revisions, eq(revisions.id, pages.publishedRevisionId))
    .where(inPage(pages, scope))
    .limit(1);
  const page = row?.page;
  const published = row?.published;
  return {
    title: page?.draftTitle ?? "",
    content: page?.draftContent ?? null,
    version: page?.draftVersion ?? 0,
    updatedAt: page?.draftUpdatedAt?.toISOString() ?? null,
    updatedByName: page?.draftUpdatedByName ?? null,
    restoredFrom: page?.draftRestoredFrom ?? null,
    status: statusOf(page),
    images: await imageUrls(scope, page?.draftImageIds ?? []),
    published: published
      ? {
          number: published.number,
          publishedAt: published.publishedAt.toISOString(),
          publishedByName: published.publishedByName,
        }
      : null,
  };
}

function draftStamp(actor: Actor) {
  return {
    draftUpdatedAt: new Date(),
    draftUpdatedBy: actor.id,
    draftUpdatedByName: actor.name,
  };
}

/** Save the draft if `baseVersion` is still current. */
export async function saveDraft(
  scope: PageScope,
  actor: Actor,
  input: { title: string; content: unknown; baseVersion: number }
): Promise<Outcome<{ version: number; updatedAt: string }>> {
  const parsed = parsePageContent(input.content, { allowEmpty: true });
  if (!parsed.ok) return fail(400, parsed.error);
  const { content, imageIds } = parsed;

  return getDb().transaction(async (tx) => {
    await lockPage(tx, scope);
    const page = await findPage(tx, scope);
    const check = checkBaseVersion(page?.draftVersion ?? 0, input.baseVersion);
    if (!check.ok) return conflict(check.currentVersion, page);

    if (imageIds.length > 0) {
      const found = await tx
        .select({ id: uploads.id })
        .from(uploads)
        .where(and(inPage(uploads, scope), inArray(uploads.id, imageIds)));
      if (found.length !== imageIds.length) {
        return fail(
          400,
          "An image on the page is missing. Remove it and save again."
        );
      }
      await tx
        .update(uploads)
        .set({ attachedAt: new Date() })
        .where(
          and(
            inPage(uploads, scope),
            inArray(uploads.id, imageIds),
            isNull(uploads.attachedAt)
          )
        );
    }

    const stamp = draftStamp(actor);
    const values = {
      draftTitle: input.title,
      draftContent: content,
      draftImageIds: imageIds,
      draftVersion: input.baseVersion + 1,
      ...stamp,
    };
    await tx
      .insert(pages)
      .values({ ...scope, ...values })
      .onConflictDoUpdate({
        target: [pages.installationId, pages.channelId],
        set: values,
      });
    return {
      ok: true,
      data: {
        version: values.draftVersion,
        updatedAt: stamp.draftUpdatedAt.toISOString(),
      },
    } as const;
  });
}

/**
 * Delete images that neither the draft nor any kept revision uses, and
 * never-saved uploads older than a day. A storage failure keeps the rows, so
 * the next publish tries again.
 */
async function collectUploads(scope: PageScope): Promise<void> {
  try {
    await getDb().transaction(async (tx) => {
      await lockPage(tx, scope);
      const [page, kept, rows] = await Promise.all([
        findPage(tx, scope),
        tx
          .select({ imageIds: revisions.imageIds })
          .from(revisions)
          .where(inPage(revisions, scope)),
        tx
          .select({
            id: uploads.id,
            objectKey: uploads.objectKey,
            attachedAt: uploads.attachedAt,
            createdAt: uploads.createdAt,
          })
          .from(uploads)
          .where(inPage(uploads, scope)),
      ]);
      const referenced = new Set([
        ...(page?.draftImageIds ?? []),
        ...kept.flatMap((revision) => revision.imageIds),
      ]);
      const ids = new Set(uploadsToCollect(rows, referenced, new Date()));
      if (ids.size === 0) return;
      await deleteObjects(
        rows.filter((row) => ids.has(row.id)).map((row) => row.objectKey)
      );
      await tx
        .delete(uploads)
        .where(and(inPage(uploads, scope), inArray(uploads.id, [...ids])));
    });
  } catch (error) {
    console.error("[content] image cleanup failed", error);
  }
}

/** Publish the draft as a new revision and prune old revisions and images. */
export async function publish(
  scope: PageScope,
  actor: Actor,
  baseVersion: number
): Promise<Outcome<{ number: number }>> {
  const outcome = await getDb().transaction(
    async (tx): Promise<Outcome<{ number: number }>> => {
      await lockPage(tx, scope);
      const page = await findPage(tx, scope);
      if (!page?.draftContent) return fail(400, "Write the page first.");
      const check = checkBaseVersion(page.draftVersion, baseVersion);
      if (!check.ok) return conflict(check.currentVersion, page);
      if (
        page.publishedRevisionId &&
        page.publishedVersion === page.draftVersion
      ) {
        return fail(400, "There are no changes to publish.");
      }
      const title = publishedTitleSchema.safeParse(page.draftTitle);
      if (!title.success) {
        return fail(400, title.error.issues[0]?.message ?? "Add a title.");
      }
      const parsed = parsePageContent(page.draftContent, { allowEmpty: false });
      if (!parsed.ok) return fail(400, parsed.error);

      const [latest] = await tx
        .select({ number: max(revisions.number) })
        .from(revisions)
        .where(inPage(revisions, scope));
      const number = nextRevisionNumber(latest?.number);
      const [revision] = await tx
        .insert(revisions)
        .values({
          ...scope,
          number,
          title: title.data,
          content: parsed.content,
          contentText: parsed.text,
          imageIds: parsed.imageIds,
          publishedBy: actor.id,
          publishedByName: actor.name,
          restoredFromNumber: page.draftRestoredFrom,
        })
        .returning({ id: revisions.id });
      await tx
        .update(pages)
        .set({
          publishedRevisionId: revision!.id,
          publishedVersion: page.draftVersion,
          draftRestoredFrom: null,
        })
        .where(inPage(pages, scope));

      const numbers = await tx
        .select({ number: revisions.number })
        .from(revisions)
        .where(inPage(revisions, scope));
      const prune = revisionsToPrune(
        numbers.map((row) => row.number),
        { protect: number }
      );
      if (prune.length > 0) {
        await tx
          .delete(revisions)
          .where(
            and(inPage(revisions, scope), inArray(revisions.number, prune))
          );
      }
      return { ok: true, data: { number } };
    }
  );
  if (outcome.ok) await collectUploads(scope);
  return outcome;
}

/**
 * Throw away the draft's unpublished changes: back to the published
 * revision, or empty before the first publish.
 */
export async function discard(
  scope: PageScope,
  actor: Actor,
  baseVersion: number
): Promise<Outcome<{ version: number }>> {
  const outcome = await getDb().transaction(
    async (tx): Promise<Outcome<{ version: number }>> => {
      await lockPage(tx, scope);
      const page = await findPage(tx, scope);
      if (!page) return fail(400, "There's no draft to discard.");
      const check = checkBaseVersion(page.draftVersion, baseVersion);
      if (!check.ok) return conflict(check.currentVersion, page);

      const version = page.draftVersion + 1;
      const [published] = page.publishedRevisionId
        ? await tx
            .select()
            .from(revisions)
            .where(eq(revisions.id, page.publishedRevisionId))
            .limit(1)
        : [];
      await tx
        .update(pages)
        .set({
          ...(published
            ? {
                draftTitle: published.title,
                draftContent: published.content,
                draftImageIds: published.imageIds,
                publishedVersion: version,
              }
            : { draftTitle: "", draftContent: null, draftImageIds: [] }),
          draftVersion: version,
          draftRestoredFrom: null,
          ...draftStamp(actor),
        })
        .where(inPage(pages, scope));
      return { ok: true, data: { version } };
    }
  );
  if (outcome.ok) await collectUploads(scope);
  return outcome;
}

/** Kept revisions, newest first, without their content. */
export async function listRevisions(
  scope: PageScope
): Promise<RevisionSummaryJson[]> {
  const [page, rows] = await Promise.all([
    findPage(getDb(), scope),
    getDb()
      .select({
        id: revisions.id,
        number: revisions.number,
        title: revisions.title,
        publishedAt: revisions.publishedAt,
        publishedByName: revisions.publishedByName,
        restoredFromNumber: revisions.restoredFromNumber,
      })
      .from(revisions)
      .where(inPage(revisions, scope))
      .orderBy(desc(revisions.number)),
  ]);
  return rows.map((row) => summary(row, page?.publishedRevisionId));
}

async function findRevision(db: Database | Tx, scope: PageScope, id: string) {
  const [revision] = await db
    .select()
    .from(revisions)
    .where(and(inPage(revisions, scope), eq(revisions.id, id)))
    .limit(1);
  return revision;
}

/** One kept revision with its images, for editors. `id` is a checked uuid. */
export async function getRevision(
  scope: PageScope,
  id: string
): Promise<Outcome<RevisionJson>> {
  const [page, revision] = await Promise.all([
    findPage(getDb(), scope),
    findRevision(getDb(), scope, id),
  ]);
  if (!revision) return fail(404, "That version isn't kept any more.");
  return {
    ok: true,
    data: {
      ...summary(revision, page?.publishedRevisionId),
      content: revision.content,
      images: await imageUrls(scope, revision.imageIds),
    },
  };
}

/** Copy a kept revision into the draft. It isn't published until Publish. */
export async function restore(
  scope: PageScope,
  actor: Actor,
  id: string,
  baseVersion: number
): Promise<Outcome<{ version: number }>> {
  return getDb().transaction(
    async (tx): Promise<Outcome<{ version: number }>> => {
      await lockPage(tx, scope);
      const revision = await findRevision(tx, scope, id);
      if (!revision) return fail(404, "That version isn't kept any more.");
      const page = await findPage(tx, scope);
      const check = checkBaseVersion(page?.draftVersion ?? 0, baseVersion);
      if (!check.ok) return conflict(check.currentVersion, page);

      const version = (page?.draftVersion ?? 0) + 1;
      await tx
        .update(pages)
        .set({
          draftTitle: revision.title,
          draftContent: revision.content,
          draftImageIds: revision.imageIds,
          draftVersion: version,
          draftRestoredFrom: revision.number,
          ...draftStamp(actor),
        })
        .where(inPage(pages, scope));
      return { ok: true, data: { version } };
    }
  );
}
