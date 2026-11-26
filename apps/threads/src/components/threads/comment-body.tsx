import { Component, type ReactNode } from "react";

import { harden } from "rehype-harden";
import {
  defaultRehypePlugins,
  defaultRemarkPlugins,
  Streamdown,
  type Components,
  type StreamdownProps,
  type UrlTransform,
} from "streamdown";

import { MentionChip } from "@repo/ui/components/mention-chip";
import { cn } from "@repo/ui/lib/utils";

import { splitMentionTokens } from "@/lib/mentions";
import type { StoredMention } from "@/lib/types";

/*
  Comment bodies are user-generated markdown, rendered the way Planeward's
  community chat does (`channels/message-body.tsx`):
  - rehype-raw is left out, so raw HTML shows as typed, and `skipHtml` drops
    any raw node that still reaches the tree;
  - rehype-sanitize (Streamdown's default schema) still runs;
  - rehype-harden blocks every image;
  - `urlTransform` keeps only http, https and mailto links;
  - `@[id]` mention tokens become chips last, outside code and links.
*/

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const MENTION_ATTRIBUTE = "dataThreadsMention";

/** Split text nodes on `@[id]` into `<span data-threads-mention>` elements. */
function rehypeMentions() {
  function visit(node: HastNode, skip: boolean) {
    if (!node.children) return;
    const inside =
      skip ||
      node.tagName === "code" ||
      node.tagName === "pre" ||
      node.tagName === "a";
    node.children = node.children.flatMap((child): HastNode[] => {
      if (child.type !== "text" || inside || !child.value?.includes("@[")) {
        visit(child, inside);
        return [child];
      }
      return splitMentionTokens(child.value).map((part) =>
        part.kind === "text"
          ? { type: "text", value: part.text }
          : {
              type: "element",
              tagName: "span",
              properties: { [MENTION_ATTRIBUTE]: part.id },
              children: [],
            }
      );
    });
  }
  return (tree: HastNode) => visit(tree, false);
}

const rehypePlugins: StreamdownProps["rehypePlugins"] = [
  defaultRehypePlugins.sanitize!,
  defaultRehypePlugins.undoubleClobberPrefix!,
  [
    harden,
    {
      allowedImagePrefixes: [],
      allowedLinkPrefixes: ["*"],
      allowedProtocols: ["http", "https", "mailto"],
      defaultOrigin: undefined,
    },
  ],
  rehypeMentions,
];

const remarkPlugins: StreamdownProps["remarkPlugins"] =
  Object.values(defaultRemarkPlugins);

const SAFE_LINK = /^(https?:|mailto:)/i;
const urlTransform: UrlTransform = (url, key) =>
  key === "href" && SAFE_LINK.test(url.trim()) ? url : null;

/* Static mode renders the whole body at once. */
const parseMarkdownIntoBlocks = (markdown: string) => [markdown];

function makeComponents(
  mentions: readonly StoredMention[],
  selfId: string | null
): Components {
  const names = new Map(mentions.map((mention) => [mention.id, mention.name]));
  return {
    p: ({ node: _node, className, ...props }) => (
      <p className={cn("my-0", className)} {...props} />
    ),
    h1: ({ node: _node, className, ...props }) => (
      <h1
        className={cn(
          "mt-2 mb-1 text-xl leading-snug font-semibold",
          className
        )}
        {...props}
      />
    ),
    h2: ({ node: _node, className, ...props }) => (
      <h2
        className={cn(
          "mt-2 mb-1 text-lg leading-snug font-semibold",
          className
        )}
        {...props}
      />
    ),
    h3: ({ node: _node, className, ...props }) => (
      <h3
        className={cn(
          "mt-2 mb-1 text-base leading-snug font-semibold",
          className
        )}
        {...props}
      />
    ),
    blockquote: ({ node: _node, className, ...props }) => (
      <blockquote
        className={cn(
          "border-border text-muted-foreground my-1 border-l-4 pl-3",
          className
        )}
        {...props}
      />
    ),
    ul: ({ node: _node, className, ...props }) => (
      <ul className={cn("my-1 list-disc ps-5", className)} {...props} />
    ),
    ol: ({ node: _node, className, ...props }) => (
      <ol className={cn("my-1 list-decimal ps-5", className)} {...props} />
    ),
    li: ({ node: _node, className, ...props }) => (
      <li className={cn("my-0.5 [&>p]:my-0", className)} {...props} />
    ),
    hr: ({ node: _node, className, ...props }) => (
      <hr className={cn("border-border my-2", className)} {...props} />
    ),
    a: ({
      node: _node,
      className,
      href,
      target: _target,
      rel: _rel,
      children,
      ...props
    }) => {
      if (!href) return <span>{children}</span>;
      const opensTab = /^https?:/i.test(href);
      return (
        <a
          {...props}
          href={href}
          target={opensTab ? "_blank" : undefined}
          rel={opensTab ? "noopener noreferrer" : undefined}
          className={cn(
            "underline underline-offset-2 hover:opacity-80",
            className
          )}
        >
          {children}
        </a>
      );
    },
    inlineCode: ({ node: _node, className, ...props }) => (
      <code
        className={cn(
          "bg-muted rounded-md px-1 py-0.5 font-mono text-[0.85em]",
          className
        )}
        {...props}
      />
    ),
    span: ({ node, ...props }) => {
      const id = (node as HastNode | undefined)?.properties?.[
        MENTION_ATTRIBUTE
      ];
      if (typeof id !== "string") return <span {...props} />;
      return <MentionChip name={names.get(id) ?? null} self={id === selfId} />;
    },
  };
}

const bodyClassName = cn(
  "space-y-0 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_p+p]:mt-2",
  "[&_[data-streamdown=code-block]]:bg-muted [&_[data-streamdown=code-block]]:my-1 [&_[data-streamdown=code-block]]:max-w-full [&_[data-streamdown=code-block]]:rounded-md [&_[data-streamdown=code-block]]:border-0 [&_[data-streamdown=code-block]]:p-1",
  "[&_[data-streamdown=table-wrapper]]:my-1 [&_[data-streamdown=table-wrapper]]:max-w-full"
);

/** One render error falls back to plain text instead of breaking the thread. */
class PlainTextFallback extends Component<
  { text: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p className="whitespace-pre-wrap">{this.props.text}</p>
    ) : (
      this.props.children
    );
  }
}

export function CommentBody({
  body,
  mentions,
  selfId,
}: {
  body: string;
  mentions: readonly StoredMention[];
  selfId: string | null;
}) {
  return (
    <PlainTextFallback text={body}>
      <Streamdown
        mode="static"
        className={bodyClassName}
        skipHtml
        rehypePlugins={rehypePlugins}
        remarkPlugins={remarkPlugins}
        urlTransform={urlTransform}
        parseMarkdownIntoBlocksFn={parseMarkdownIntoBlocks}
        controls={{
          code: { copy: true, download: false },
          table: false,
          mermaid: false,
          image: false,
        }}
        linkSafety={{ enabled: false }}
        components={makeComponents(mentions, selfId)}
      >
        {body}
      </Streamdown>
    </PlainTextFallback>
  );
}
