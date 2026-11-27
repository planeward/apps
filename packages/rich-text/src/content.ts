import { z } from "zod";

/*
  Rich content is a Plate value from `@repo/ui/components/editor/rich-content-editor`.
  The server accepts only the nodes that editor's kit produces, drops unknown
  attributes, and allows only http(s) and mailto links. Plate never renders raw
  HTML, so a value that passes is safe to render read-only.
*/

/**
 * Default limit on one value's serialized size, measured as the length of
 * its JSON (as Threads has always measured it).
 */
export const MAX_CONTENT_BYTES = 64 * 1024;
/** Default limit on top-level blocks. */
export const MAX_BLOCKS = 500;
const MAX_TEXT = 10_000;

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

const text = z.object({
  text: z.string().max(MAX_TEXT),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  strikethrough: z.boolean().optional(),
  code: z.boolean().optional(),
  highlight: z.boolean().optional(),
});

const link = z.object({
  type: z.literal("a"),
  url: z
    .string()
    .trim()
    .max(2048)
    .refine(
      (url) => SAFE_LINK.test(url),
      "Links must be http, https or mailto."
    ),
  children: z.array(text).min(1),
});

const mention = z.object({
  type: z.literal("mention"),
  /** Member id. */
  key: z.string().min(1).max(64),
  /** Member name at write time; the server replaces it with Planeward's. */
  value: z.string().max(200),
  children: z.array(text).min(1),
});

const inline = z.union([text, link, mention]);

/** Indent-list attributes Plate's list plugin puts on blocks. */
const listAttributes = {
  indent: z.number().int().min(1).max(10).optional(),
  listStyleType: z.enum(["disc", "decimal", "todo"]).optional(),
  listStart: z.number().int().min(1).max(10_000).optional(),
  listRestart: z.number().int().min(1).max(10_000).optional(),
  listRestartPolite: z.number().int().min(1).max(10_000).optional(),
  checked: z.boolean().optional(),
};

const textBlock = z.object({
  type: z.enum(["p", "h1", "h2", "h3"]),
  children: z.array(inline).min(1),
  ...listAttributes,
});

const hr = z.object({
  type: z.literal("hr"),
  children: z.array(text).min(1),
});

const codeBlock = z.object({
  type: z.literal("code_block"),
  lang: z.string().max(40).optional(),
  children: z
    .array(z.object({ type: z.literal("code_line"), children: z.array(text) }))
    .min(1),
  ...listAttributes,
});

/**
 * An uploaded image. Only the upload id is stored: the client's `url` is
 * dropped, and the API adds fresh presigned links when it serves the content.
 */
const image = z.object({
  type: z.literal("img"),
  uploadId: z.uuid(),
  children: z.array(text).min(1),
});

const block = z.discriminatedUnion("type", [textBlock, hr, codeBlock, image]);

/** A schema for a value of 1 to `maxBlocks` top-level blocks. */
export function createRichContentSchema({
  maxBlocks = MAX_BLOCKS,
}: { maxBlocks?: number } = {}) {
  return z.array(block).min(1).max(maxBlocks);
}

export const richContentSchema = createRichContentSchema();

export type RichContent = z.infer<typeof richContentSchema>;
type Block = RichContent[number];
type Inline = z.infer<typeof inline>;
type TextBlock = z.infer<typeof textBlock>;

function isTextBlock(node: Block): node is TextBlock {
  return (
    node.type !== "hr" && node.type !== "code_block" && node.type !== "img"
  );
}

export type ParsedRichContent =
  | {
      ok: true;
      content: RichContent;
      text: string;
      mentionIds: string[];
      imageIds: string[];
    }
  | { ok: false; error: string };

export type ParseRichContentOptions = {
  /** Serialized JSON length limit. Defaults to `MAX_CONTENT_BYTES`. */
  maxBytes?: number;
  /** Top-level block limit. Defaults to `MAX_BLOCKS`. */
  maxBlocks?: number;
  /** The word used in error messages. Defaults to "post". */
  subject?: "post" | "page";
  /** Accept a value with no text and no images (e.g. a draft). */
  allowEmpty?: boolean;
};

const schemas = new Map<number, ReturnType<typeof createRichContentSchema>>([
  [MAX_BLOCKS, richContentSchema],
]);

function schemaFor(maxBlocks: number) {
  let schema = schemas.get(maxBlocks);
  if (!schema) {
    schema = createRichContentSchema({ maxBlocks });
    schemas.set(maxBlocks, schema);
  }
  return schema;
}

/** Validate an untrusted Plate value and extract its text and mentions. */
export function parseRichContent(
  input: unknown,
  {
    maxBytes = MAX_CONTENT_BYTES,
    maxBlocks = MAX_BLOCKS,
    subject = "post",
    allowEmpty = false,
  }: ParseRichContentOptions = {}
): ParsedRichContent {
  if (JSON.stringify(input ?? null).length > maxBytes) {
    return { ok: false, error: `The ${subject} is too long.` };
  }
  const parsed = schemaFor(maxBlocks).safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error:
        issue?.message && issue.message.startsWith("Links")
          ? issue.message
          : `The ${subject} contains content that isn't supported.`,
    };
  }
  const content = parsed.data;
  const text = richContentText(content);
  const imageIds = richContentImageIds(content);
  if (!allowEmpty && !text.trim() && imageIds.length === 0) {
    return { ok: false, error: "Write something first." };
  }
  return {
    ok: true,
    content,
    text,
    mentionIds: richContentMentionIds(content),
    imageIds,
  };
}

function inlineText(node: Inline): string {
  if ("text" in node) return node.text;
  if (node.type === "mention") return `@${node.value}`;
  return node.children.map((child) => child.text).join("");
}

function blockText(node: Block): string {
  if (node.type === "hr" || node.type === "img") return "";
  if (node.type === "code_block") {
    return node.children
      .map((line) => line.children.map((child) => child.text).join(""))
      .join("\n");
  }
  return node.children.map(inlineText).join("");
}

/** Plain text, one line per block, for previews. */
export function richContentText(content: RichContent): string {
  return content
    .map(blockText)
    .filter((line) => line.length > 0)
    .join("\n");
}

export type OutlineEntry = {
  level: 1 | 2 | 3;
  text: string;
  /**
   * Position among the content's h1–h3 blocks (empty ones included), so the
   * nth rendered `h1, h2, h3` element is this heading.
   */
  index: number;
};

/** The headings with text, for a table of contents. */
export function richContentOutline(content: RichContent): OutlineEntry[] {
  const outline: OutlineEntry[] = [];
  let index = 0;
  for (const node of content) {
    if (node.type !== "h1" && node.type !== "h2" && node.type !== "h3") {
      continue;
    }
    const heading = blockText(node).trim();
    if (heading) {
      outline.push({
        level: Number(node.type.slice(1)) as 1 | 2 | 3,
        text: heading,
        index,
      });
    }
    index += 1;
  }
  return outline;
}

/** Distinct uploaded image ids, in order of appearance. */
export function richContentImageIds(content: RichContent): string[] {
  return [
    ...new Set(
      content.flatMap((node) => (node.type === "img" ? [node.uploadId] : []))
    ),
  ];
}

/** Distinct mentioned member ids, in order of appearance. */
export function richContentMentionIds(content: RichContent): string[] {
  const ids = new Set<string>();
  for (const node of content) {
    if (!isTextBlock(node)) continue;
    for (const child of node.children) {
      if ("type" in child && child.type === "mention") ids.add(child.key);
    }
  }
  return [...ids];
}

/**
 * Give each mention the name Planeward reported, and turn mentions of
 * unknown members into plain text. An empty map turns every mention into text.
 */
export function applyMentionNames(
  content: RichContent,
  names: ReadonlyMap<string, string>
): RichContent {
  return content.map((node) => {
    if (!isTextBlock(node)) return node;
    return {
      ...node,
      children: node.children.map((child): Inline => {
        if (!("type" in child) || child.type !== "mention") return child;
        const name = names.get(child.key);
        return name === undefined
          ? { text: `@${child.value}` }
          : { ...child, value: name };
      }),
    };
  });
}

type LooseNode = { type?: unknown; text?: unknown; children?: unknown };

/**
 * Turn unfinished `@` mention inputs (the combobox still open on submit) into
 * plain text, so a half-typed mention doesn't fail validation.
 */
export function stripMentionInputs<T>(value: T): T {
  function walk(node: unknown): unknown {
    if (!node || typeof node !== "object") return node;
    const loose = node as LooseNode;
    if (loose.type === "mention_input") {
      const children = Array.isArray(loose.children) ? loose.children : [];
      const typed = children
        .map((child) =>
          typeof (child as LooseNode).text === "string"
            ? (child as LooseNode).text
            : ""
        )
        .join("");
      return { text: `@${typed}` };
    }
    if (Array.isArray(loose.children)) {
      return { ...loose, children: loose.children.map(walk) };
    }
    return node;
  }
  return (Array.isArray(value) ? value.map(walk) : value) as T;
}
