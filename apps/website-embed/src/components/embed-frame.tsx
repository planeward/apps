import { cn } from "@repo/ui/lib/utils";

import { EMBED_ALLOW, EMBED_SANDBOX } from "@/lib/embed-config";

/**
 * The staff-configured site in a sandboxed iframe. No `allow-top-navigation`,
 * so it can never navigate the Planeward page; popups open new tabs.
 */
export function EmbedFrame({
  url,
  title,
  className,
}: {
  url: string;
  title: string;
  className?: string;
}) {
  return (
    <iframe
      src={url}
      title={title}
      sandbox={EMBED_SANDBOX}
      allow={EMBED_ALLOW}
      referrerPolicy="strict-origin-when-cross-origin"
      className={cn("bg-background w-full rounded-lg border", className)}
    />
  );
}
