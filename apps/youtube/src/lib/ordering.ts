/**
 * Series order. Videos without a section come first, then each section in
 * `sortOrder`, each with its videos in `sortOrder`. The editor shows the
 * same thing as one flat list in which a section heading holds the videos
 * below it, up to the next heading.
 */

export type OrderedSection = { id: string; sortOrder: number };
export type OrderedVideo = {
  id: string;
  sectionId: string | null;
  sortOrder: number;
};

export type LayoutGroup<S, V> = { section: S | null; videos: V[] };

const bySortOrder = (a: { sortOrder: number }, b: { sortOrder: number }) =>
  a.sortOrder - b.sortOrder;

/**
 * Videos grouped for display: the unsectioned group (only when it has
 * videos), then every section, empty ones included. A video whose section is
 * gone counts as unsectioned.
 */
export function groupVideos<S extends OrderedSection, V extends OrderedVideo>(
  sections: readonly S[],
  videos: readonly V[]
): LayoutGroup<S, V>[] {
  const ordered = [...sections].sort(bySortOrder);
  const known = new Set(ordered.map((section) => section.id));
  const sortedVideos = [...videos].sort(bySortOrder);
  const loose = sortedVideos.filter(
    (video) => !video.sectionId || !known.has(video.sectionId)
  );
  const groups: LayoutGroup<S, V>[] = [];
  if (loose.length > 0) groups.push({ section: null, videos: loose });
  for (const section of ordered) {
    groups.push({
      section,
      videos: sortedVideos.filter((video) => video.sectionId === section.id),
    });
  }
  return groups;
}

/** Every video in playback order. */
export function playbackOrder<V extends OrderedVideo>(
  sections: readonly OrderedSection[],
  videos: readonly V[]
): V[] {
  return groupVideos(sections, videos).flatMap((group) => group.videos);
}

/**
 * Where newly added videos go so they play last: into the last section when
 * there are sections, after every existing video.
 */
export function appendPosition(
  sections: readonly OrderedSection[],
  videos: readonly OrderedVideo[]
): { sectionId: string | null; sortOrder: number } {
  const last = [...sections].sort(bySortOrder).at(-1);
  const max = videos.reduce((top, video) => Math.max(top, video.sortOrder), -1);
  return { sectionId: last?.id ?? null, sortOrder: max + 1 };
}

export type FlatItem =
  { kind: "section"; id: string } | { kind: "video"; id: string };

/** The editor's flat list: headings followed by their videos. */
export function toFlatList(
  sections: readonly OrderedSection[],
  videos: readonly OrderedVideo[]
): FlatItem[] {
  return groupVideos(sections, videos).flatMap((group): FlatItem[] => [
    ...(group.section
      ? [{ kind: "section" as const, id: group.section.id }]
      : []),
    ...group.videos.map((video) => ({ kind: "video" as const, id: video.id })),
  ]);
}

/** One entry of a reorder request: a heading (new when `id` is missing) or a video. */
export type ReorderItem =
  | { kind: "section"; id?: string; title: string }
  | { kind: "video"; id: string };

export type ReorderPlan = {
  /** Sections to keep or create, in order. `id` is missing for new ones. */
  sections: { id?: string; title: string; sortOrder: number }[];
  /** Each video's section (an index into `sections`, or null) and order. */
  videos: { id: string; section: number | null; sortOrder: number }[];
  /** Existing sections the request left out. */
  deleteSectionIds: string[];
};

/**
 * Check a reorder request against the series and turn it into writes. Every
 * existing video must appear exactly once; headings may be new or existing,
 * and existing ones left out are deleted.
 */
export function planReorder(
  items: readonly ReorderItem[],
  existing: { videoIds: readonly string[]; sectionIds: readonly string[] }
): { ok: true; plan: ReorderPlan } | { ok: false; error: string } {
  const videoIds = new Set(existing.videoIds);
  const sectionIds = new Set(existing.sectionIds);
  const seenVideos = new Set<string>();
  const seenSections = new Set<string>();
  const plan: ReorderPlan = { sections: [], videos: [], deleteSectionIds: [] };

  for (const item of items) {
    if (item.kind === "section") {
      if (item.id !== undefined) {
        if (!sectionIds.has(item.id) || seenSections.has(item.id)) {
          return { ok: false, error: "Unknown or repeated section." };
        }
        seenSections.add(item.id);
      }
      plan.sections.push({
        ...(item.id === undefined ? {} : { id: item.id }),
        title: item.title,
        sortOrder: plan.sections.length,
      });
    } else {
      if (!videoIds.has(item.id) || seenVideos.has(item.id)) {
        return { ok: false, error: "Unknown or repeated video." };
      }
      seenVideos.add(item.id);
      plan.videos.push({
        id: item.id,
        section: plan.sections.length > 0 ? plan.sections.length - 1 : null,
        sortOrder: plan.videos.length,
      });
    }
  }

  if (seenVideos.size !== videoIds.size) {
    return {
      ok: false,
      error: "The series changed. Reload and try again.",
    };
  }
  plan.deleteSectionIds = existing.sectionIds.filter(
    (id) => !seenSections.has(id)
  );
  return { ok: true, plan };
}
