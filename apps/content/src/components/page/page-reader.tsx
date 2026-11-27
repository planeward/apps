import { useCallback, useMemo, useRef, type ReactNode } from "react";

import { ListIcon } from "lucide-react";

import {
  richContentOutline,
  type OutlineEntry,
  type RichContent,
} from "@repo/rich-text/content";
import { ImageProvider } from "@repo/ui/components/editor/image-node";
import {
  RichContentReadOnly,
  type Value,
} from "@repo/ui/components/editor/rich-content-editor";
import { cn } from "@repo/ui/lib/utils";

import { CommunityAvatar } from "@/components/community-avatar";
import { formatDateTime, formatRelativeTime } from "@/lib/time";
import type { PageImages } from "@/lib/types";

function TableOfContents({
  outline,
  onSelect,
}: {
  outline: OutlineEntry[];
  onSelect: (index: number) => void;
}) {
  return (
    <ol className="flex flex-col gap-1 text-sm">
      {outline.map((entry) => (
        <li
          key={entry.index}
          className={cn(
            entry.level === 2 && "pl-3",
            entry.level === 3 && "pl-6"
          )}
        >
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground w-full truncate text-left"
            title={entry.text}
            onClick={() => onSelect(entry.index)}
          >
            {entry.text}
          </button>
        </li>
      ))}
    </ol>
  );
}

/**
 * A page as members see it: title, who updated it, the content, and a table
 * of contents when it has two or more headings.
 */
export function PageReader({
  title,
  content,
  images,
  updatedAt,
  updatedByName,
  actions,
}: {
  title: string;
  content: RichContent;
  images: PageImages;
  updatedAt: string | null;
  updatedByName: string | null;
  /** Shown next to the title, e.g. the editor's buttons. */
  actions?: ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const outline = useMemo(() => richContentOutline(content), [content]);
  const resolveUrl = useCallback((id: string) => images[id], [images]);
  const showToc = outline.length >= 2;

  // `index` counts the content's h1–h3 blocks, which render in order.
  const scrollTo = useCallback((index: number) => {
    const headings =
      contentRef.current?.querySelectorAll<HTMLElement>("h1, h2, h3");
    headings?.[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <article
      className={cn(
        "grid gap-6",
        showToc && "lg:grid-cols-[minmax(0,1fr)_14rem]"
      )}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words sm:text-3xl">
              {title || "Untitled"}
            </h1>
            {actions ? (
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {actions}
              </div>
            ) : null}
          </div>
          {updatedAt ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              {updatedByName ? (
                <CommunityAvatar name={updatedByName} size={20} />
              ) : null}
              <span>
                Updated{" "}
                <time dateTime={updatedAt} title={formatDateTime(updatedAt)}>
                  {formatRelativeTime(updatedAt)}
                </time>
                {updatedByName ? ` by ${updatedByName}` : null}
              </span>
            </p>
          ) : null}
        </header>

        {showToc ? (
          <details className="bg-muted/40 rounded-lg border px-4 py-3 lg:hidden">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <ListIcon className="size-4" />
              On this page
            </summary>
            <div className="mt-3">
              <TableOfContents outline={outline} onSelect={scrollTo} />
            </div>
          </details>
        ) : null}

        <div ref={contentRef} className="[&_h1,&_h2,&_h3]:scroll-mt-4">
          <ImageProvider resolveUrl={resolveUrl}>
            <RichContentReadOnly
              value={content as Value}
              kit="document"
              contentClassName="text-base leading-7"
            />
          </ImageProvider>
        </div>
      </div>

      {showToc ? (
        <nav
          aria-label="On this page"
          className="hidden lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-3 lg:self-start"
        >
          <p className="text-sm font-medium">On this page</p>
          <TableOfContents outline={outline} onSelect={scrollTo} />
        </nav>
      ) : null}
    </article>
  );
}
