import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import type { Viewer } from "@repo/planeward/server";

import {
  appChannels,
  getDb,
  pollBallots,
  pollOptions,
  polls,
  pollVotes,
  type Poll,
} from "@/db";

import { jsonError } from "./api";
import { validateBallot } from "./ballot";
import { pollRights } from "./poll-access";
import { parseClosesAt, type PollInput } from "./poll-input";
import { pollState, stateChangePatch } from "./poll-state";
import { toPollJson, type PollJson, type PollViewer } from "./poll-view";
import { canSeeVoters } from "./results";
import type { OptionVotersJson } from "./types";

export const PAGE_SIZE = 20;
export const VOTERS_PER_OPTION = 50;

export const uuidSchema = z.uuid();

export const offsetSchema = z.coerce.number().int().min(0).max(10_000).catch(0);

/** Experience routes only work inside a channel. */
export function requireChannel(
  viewer: Viewer
): { ok: true; channelId: string } | { ok: false; response: Response } {
  if (!viewer.channelId) {
    return {
      ok: false,
      response: jsonError(400, "Polls are only available in a channel."),
    };
  }
  return { ok: true, channelId: viewer.channelId };
}

/** Parse a JSON body with `schema`, or a 400 with the first issue. */
export async function parseBody<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonError(
        400,
        parsed.error.issues[0]?.message ?? "Invalid request."
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

export const notFound = () => jsonError(404, "Poll not found.");
export const missing = (key: string) =>
  jsonError(403, `Missing permission: ${key}`);

/**
 * Record a channel seen in a verified experience token, so dashboard routes
 * can target it before (or without) its `app.channel_added` webhook.
 */
export async function rememberChannel(
  installationId: string,
  channelId: string
): Promise<void> {
  await getDb()
    .insert(appChannels)
    .values({ installationId, channelId })
    .onConflictDoNothing();
}

/** Where a poll may be looked up: always the installation, maybe a channel. */
export type PollScope = { installationId: string; channelId?: string };

export function inScope(scope: PollScope, pollId?: string): SQL | undefined {
  return and(
    pollId ? eq(polls.id, pollId) : undefined,
    eq(polls.installationId, scope.installationId),
    scope.channelId ? eq(polls.channelId, scope.channelId) : undefined
  );
}

export async function findPoll(
  scope: PollScope,
  pollId: string
): Promise<Poll | null> {
  const [poll] = await getDb()
    .select()
    .from(polls)
    .where(inScope(scope, pollId))
    .limit(1);
  return poll ?? null;
}

/** What an experience viewer sees on a poll. */
export function experienceViewer(viewer: Viewer, poll: Poll): PollViewer {
  const rights = pollRights(viewer, poll);
  return {
    rights,
    isManager: rights.manage,
    isMine: poll.creatorId === viewer.sub && poll.creatorRole === viewer.role,
  };
}

/** Staff on the dashboard see every result; `canManage` is `dashboard.manage`. */
export function dashboardViewer(canManage: boolean): PollViewer {
  return {
    rights: { vote: false, manage: canManage, pin: canManage },
    isManager: true,
    isMine: false,
  };
}

/**
 * Shape polls for one viewer. Counts come from the vote rows; `voterId` is
 * the viewer's own id (null on the dashboard, where staff don't vote).
 */
export async function pollViews(
  rows: readonly Poll[],
  voterId: string | null,
  viewerFor: (poll: Poll) => PollViewer
): Promise<PollJson[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((poll) => poll.id);
  const db = getDb();

  const [options, counts, voters, mine] = await Promise.all([
    db
      .select()
      .from(pollOptions)
      .where(inArray(pollOptions.pollId, ids))
      .orderBy(asc(pollOptions.pollId), asc(pollOptions.position)),
    db
      .select({
        pollId: pollVotes.pollId,
        optionId: pollVotes.optionId,
        count: sql<number>`count(*)::int`,
      })
      .from(pollVotes)
      .where(inArray(pollVotes.pollId, ids))
      .groupBy(pollVotes.pollId, pollVotes.optionId),
    db
      .select({
        pollId: pollBallots.pollId,
        count: sql<number>`count(*)::int`,
      })
      .from(pollBallots)
      .where(inArray(pollBallots.pollId, ids))
      .groupBy(pollBallots.pollId),
    voterId
      ? db
          .select({ pollId: pollVotes.pollId, optionId: pollVotes.optionId })
          .from(pollVotes)
          .where(
            and(inArray(pollVotes.pollId, ids), eq(pollVotes.voterId, voterId))
          )
      : Promise.resolve([]),
  ]);

  const group = <T extends { pollId: string }>(list: T[]) => {
    const map = new Map<string, T[]>();
    for (const item of list) {
      const entry = map.get(item.pollId) ?? [];
      entry.push(item);
      map.set(item.pollId, entry);
    }
    return map;
  };
  const optionsByPoll = group(options);
  const countsByPoll = group(counts);
  const mineByPoll = group(mine);
  const voterCounts = new Map(voters.map((row) => [row.pollId, row.count]));
  const now = new Date();

  return rows.map((poll) =>
    toPollJson({
      poll,
      options: optionsByPoll.get(poll.id) ?? [],
      counts: new Map(
        (countsByPoll.get(poll.id) ?? []).map((row) => [
          row.optionId,
          row.count,
        ])
      ),
      voterCount: voterCounts.get(poll.id) ?? 0,
      myOptionIds: (mineByPoll.get(poll.id) ?? []).map((row) => row.optionId),
      viewer: viewerFor(poll),
      now,
    })
  );
}

/** Pinned first (most recently pinned on top), then newest. */
export const pollOrder = [
  sql`${polls.pinnedAt} is null`,
  sql`${polls.pinnedAt} desc`,
  sql`${polls.createdAt} desc`,
];

/** Create a poll and its options in one transaction. */
export async function createPoll(
  target: { installationId: string; channelId: string },
  creator: { id: string; name: string; role: "member" | "admin" },
  input: PollInput
): Promise<Poll> {
  return getDb().transaction(async (tx) => {
    const [poll] = await tx
      .insert(polls)
      .values({
        installationId: target.installationId,
        channelId: target.channelId,
        creatorId: creator.id,
        creatorName: creator.name,
        creatorRole: creator.role,
        question: input.question,
        multiple: input.multiple,
        maxChoices: input.maxChoices,
        anonymous: input.anonymous,
        resultsVisibility: input.resultsVisibility,
        closesAt: input.closesAt,
      })
      .returning();
    if (!poll) throw new Error("poll insert returned no row");
    await tx.insert(pollOptions).values(
      input.options.map((label, position) => ({
        pollId: poll.id,
        position,
        label,
      }))
    );
    return poll;
  });
}

export const pollPatchSchema = z
  .object({
    closed: z.boolean().optional(),
    pinned: z.boolean().optional(),
    closesAt: z.string().nullable().optional(),
  })
  .refine(
    (value) =>
      value.closed !== undefined ||
      value.pinned !== undefined ||
      value.closesAt !== undefined,
    "Nothing to change."
  );

export type PollPatch = z.infer<typeof pollPatchSchema>;

/** Which rights a patch needs: state changes manage, pinning pins. */
export function patchNeeds(patch: PollPatch): {
  manage: boolean;
  pin: boolean;
} {
  return {
    manage: patch.closed !== undefined || patch.closesAt !== undefined,
    pin: patch.pinned !== undefined,
  };
}

/**
 * Close, reopen, re-time or pin a poll. The poll row is locked FOR UPDATE, so
 * an in-flight vote (FOR SHARE) finishes first and a later one sees the new
 * state. `authorize` runs on the locked row and returns a 403 to stop.
 */
export async function updatePoll(
  scope: PollScope,
  pollId: string,
  patch: PollPatch,
  authorize: (poll: Poll) => Response | null
): Promise<{ ok: true; poll: Poll } | { ok: false; response: Response }> {
  const now = new Date();
  const closesAt = parseClosesAt(patch.closesAt, now);
  if (!closesAt.ok)
    return { ok: false, response: jsonError(400, closesAt.error) };

  return getDb().transaction(async (tx) => {
    const [poll] = await tx
      .select()
      .from(polls)
      .where(inScope(scope, pollId))
      .for("update")
      .limit(1);
    if (!poll) return { ok: false as const, response: notFound() };
    const denied = authorize(poll);
    if (denied) return { ok: false as const, response: denied };

    const set = {
      ...stateChangePatch(
        poll,
        { closed: patch.closed, closesAt: closesAt.data },
        now
      ),
      ...(patch.pinned === undefined
        ? {}
        : { pinnedAt: patch.pinned ? (poll.pinnedAt ?? now) : null }),
    };
    if (Object.keys(set).length === 0) return { ok: true as const, poll };
    const [updated] = await tx
      .update(polls)
      .set({ updatedAt: now, ...set })
      .where(eq(polls.id, poll.id))
      .returning();
    return { ok: true as const, poll: updated ?? poll };
  });
}

/** Delete a poll (cascading to options, ballots and votes) under FOR UPDATE. */
export async function deletePoll(
  scope: PollScope,
  pollId: string,
  authorize: (poll: Poll) => Response | null
): Promise<Response> {
  return getDb().transaction(async (tx) => {
    const [poll] = await tx
      .select()
      .from(polls)
      .where(inScope(scope, pollId))
      .for("update")
      .limit(1);
    if (!poll) return notFound();
    const denied = authorize(poll);
    if (denied) return denied;
    await tx.delete(polls).where(eq(polls.id, poll.id));
    return new Response(null, { status: 204 });
  });
}

export type Voter = { id: string; name: string; installationId: string };

/**
 * Replace a voter's ballot:
 * 1. lock the poll FOR SHARE (close, reopen and delete take FOR UPDATE),
 * 2. check it's open and validate the picks,
 * 3. upsert the ballot, whose row lock serializes one voter's concurrent
 *    submits,
 * 4. replace the votes.
 */
export async function castVote(
  scope: PollScope,
  pollId: string,
  voter: Voter,
  optionIds: readonly string[]
): Promise<Response | null> {
  return getDb().transaction(async (tx) => {
    const now = new Date();
    const [poll] = await tx
      .select()
      .from(polls)
      .where(inScope(scope, pollId))
      .for("share")
      .limit(1);
    if (!poll) return notFound();
    if (pollState(poll, now) === "closed") {
      return jsonError(409, "This poll is closed.");
    }

    const options = await tx
      .select({ id: pollOptions.id })
      .from(pollOptions)
      .where(eq(pollOptions.pollId, poll.id));
    const ballot = validateBallot(
      poll,
      optionIds,
      options.map((option) => option.id)
    );
    if (!ballot.ok) return jsonError(400, ballot.error);

    await tx
      .insert(pollBallots)
      .values({
        pollId: poll.id,
        voterId: voter.id,
        installationId: voter.installationId,
        voterName: voter.name,
      })
      .onConflictDoUpdate({
        target: [pollBallots.pollId, pollBallots.voterId],
        set: { voterName: voter.name, updatedAt: now },
      });
    await tx
      .delete(pollVotes)
      .where(
        and(eq(pollVotes.pollId, poll.id), eq(pollVotes.voterId, voter.id))
      );
    await tx.insert(pollVotes).values(
      ballot.optionIds.map((optionId) => ({
        pollId: poll.id,
        voterId: voter.id,
        optionId,
      }))
    );
    return null;
  });
}

/** Remove a voter's ballot (and, by cascade, their votes) from an open poll. */
export async function retractVote(
  scope: PollScope,
  pollId: string,
  voterId: string
): Promise<Response | null> {
  return getDb().transaction(async (tx) => {
    const [poll] = await tx
      .select()
      .from(polls)
      .where(inScope(scope, pollId))
      .for("share")
      .limit(1);
    if (!poll) return notFound();
    if (pollState(poll, new Date()) === "closed") {
      return jsonError(409, "This poll is closed.");
    }
    await tx
      .delete(pollBallots)
      .where(
        and(eq(pollBallots.pollId, poll.id), eq(pollBallots.voterId, voterId))
      );
    return null;
  });
}

/**
 * Names per option, up to 50 each. Callers check `canSeeVoters` first; only
 * names leave the server, never voter ids.
 */
export async function optionVoters(
  pollId: string
): Promise<OptionVotersJson[]> {
  const db = getDb();
  const ranked = db
    .select({
      optionId: pollVotes.optionId,
      name: pollBallots.voterName,
      rank: sql<number>`row_number() over (partition by ${pollVotes.optionId} order by ${pollBallots.createdAt}, ${pollBallots.voterId})`.as(
        "rank"
      ),
      total:
        sql<number>`(count(*) over (partition by ${pollVotes.optionId}))::int`.as(
          "total"
        ),
    })
    .from(pollVotes)
    .innerJoin(
      pollBallots,
      and(
        eq(pollBallots.pollId, pollVotes.pollId),
        eq(pollBallots.voterId, pollVotes.voterId)
      )
    )
    .where(eq(pollVotes.pollId, pollId))
    .as("ranked");

  const [options, rows] = await Promise.all([
    db
      .select()
      .from(pollOptions)
      .where(eq(pollOptions.pollId, pollId))
      .orderBy(asc(pollOptions.position)),
    db
      .select()
      .from(ranked)
      .where(sql`${ranked.rank} <= ${VOTERS_PER_OPTION}`)
      .orderBy(asc(ranked.optionId), asc(ranked.rank)),
  ]);

  return options.map((option) => {
    const voters = rows.filter((row) => row.optionId === option.id);
    return {
      optionId: option.id,
      label: option.label,
      count: voters[0]?.total ?? 0,
      voters: voters.map((row) => ({ name: row.name })),
    };
  });
}

/** Whether this experience viewer may see who voted on `poll`. */
export async function viewerCanSeeVoters(
  viewer: Viewer,
  poll: Poll
): Promise<boolean> {
  const [ballot] = await getDb()
    .select({ voterId: pollBallots.voterId })
    .from(pollBallots)
    .where(
      and(eq(pollBallots.pollId, poll.id), eq(pollBallots.voterId, viewer.sub))
    )
    .limit(1);
  return canSeeVoters({
    resultsVisibility: poll.resultsVisibility,
    anonymous: poll.anonymous,
    state: pollState(poll, new Date()),
    hasVoted: Boolean(ballot),
    isManager: pollRights(viewer, poll).manage,
  });
}
