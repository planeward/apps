import { and, asc, eq, sql } from "drizzle-orm";

import type { AppChannelAddedData } from "@planeward/sdk/server";

import { channels, getDb, pages, revisions } from "@/db";

import { pageStatus } from "./page-model";
import type { ChannelJson } from "./types";

/** `app.channel_added` (signed): record or refresh the channel. */
export async function upsertChannel(
  installationId: string,
  data: AppChannelAddedData
): Promise<void> {
  const values = {
    name: data.channelName,
    categoryId: data.categoryId,
    addedAt: new Date(data.addedAt),
  };
  await getDb()
    .insert(channels)
    .values({
      installationId,
      channelId: data.channelId,
      ...values,
    })
    .onConflictDoUpdate({
      target: [channels.installationId, channels.channelId],
      set: values,
    });
}

/** A verified experience token proves the channel exists; remember it. */
export async function rememberChannel(
  installationId: string,
  channelId: string
): Promise<void> {
  await getDb()
    .insert(channels)
    .values({ installationId, channelId })
    .onConflictDoNothing();
}

export async function channelExists(
  installationId: string,
  channelId: string
): Promise<boolean> {
  const [row] = await getDb()
    .select({ channelId: channels.channelId })
    .from(channels)
    .where(
      and(
        eq(channels.installationId, installationId),
        eq(channels.channelId, channelId)
      )
    )
    .limit(1);
  return Boolean(row);
}

/** The installation's channels with their page status, for the dashboard. */
export async function listChannels(
  installationId: string
): Promise<ChannelJson[]> {
  const rows = await getDb()
    .select({
      channelId: channels.channelId,
      name: channels.name,
      firstSeenAt: channels.firstSeenAt,
      page: {
        hasDraft: sql<boolean>`${pages.draftContent} is not null`,
        draftTitle: pages.draftTitle,
        draftVersion: pages.draftVersion,
        draftUpdatedAt: pages.draftUpdatedAt,
        publishedRevisionId: pages.publishedRevisionId,
        publishedVersion: pages.publishedVersion,
      },
      publishedTitle: revisions.title,
      publishedAt: revisions.publishedAt,
    })
    .from(channels)
    .leftJoin(
      pages,
      and(
        eq(pages.installationId, channels.installationId),
        eq(pages.channelId, channels.channelId)
      )
    )
    .leftJoin(revisions, eq(revisions.id, pages.publishedRevisionId))
    .where(eq(channels.installationId, installationId))
    .orderBy(asc(channels.name), asc(channels.firstSeenAt));

  return rows.map((row) => {
    // A left join yields a page object of nulls when there's no page.
    const page = row.page?.draftVersion == null ? null : row.page;
    const updatedAt = page?.draftUpdatedAt ?? row.publishedAt;
    return {
      channelId: row.channelId,
      name: row.name,
      status: pageStatus(
        page
          ? {
              hasDraft: Boolean(page.hasDraft),
              publishedRevisionId: page.publishedRevisionId,
              draftVersion: page.draftVersion,
              publishedVersion: page.publishedVersion,
            }
          : null
      ),
      title: row.publishedTitle ?? (page?.draftTitle || null),
      updatedAt: updatedAt ? updatedAt.toISOString() : null,
    };
  });
}
