"use client";

import {
  BoldRules,
  HeadingRules,
  HighlightRules,
  HorizontalRuleRules,
  ItalicRules,
  StrikethroughRules,
  UnderlineRules,
} from "@platejs/basic-nodes";
import {
  BoldPlugin,
  H1Plugin,
  H2Plugin,
  H3Plugin,
  HighlightPlugin,
  HorizontalRulePlugin,
  ItalicPlugin,
  StrikethroughPlugin,
  UnderlinePlugin,
} from "@platejs/basic-nodes/react";
import { ParagraphPlugin } from "platejs/react";

import {
  H1Element,
  H2Element,
  H3Element,
} from "@repo/ui/components/editor/heading-node";
import { HighlightLeaf } from "@repo/ui/components/editor/highlight-node";
import { HrElement } from "@repo/ui/components/editor/hr-node";
import { ParagraphElement } from "@repo/ui/components/editor/paragraph-node";
import { CodeBlockKit } from "@repo/ui/components/editor/plugins/code-block-kit";
import { EmojiKit } from "@repo/ui/components/editor/plugins/emoji-kit";
import { ImageKit } from "@repo/ui/components/editor/plugins/image-kit";
import { LinkKit } from "@repo/ui/components/editor/plugins/link-kit";
import { ListKit } from "@repo/ui/components/editor/plugins/list-kit";
import { MentionKit } from "@repo/ui/components/editor/plugins/mention-kit";

const RichContentCoreKit = [
  ParagraphPlugin.withComponent(ParagraphElement),
  H1Plugin.configure({
    inputRules: [HeadingRules.markdown()],
    node: { component: H1Element },
    rules: { break: { empty: "reset" } },
    shortcuts: { toggle: { keys: "mod+alt+1" } },
  }),
  H2Plugin.configure({
    inputRules: [HeadingRules.markdown()],
    node: { component: H2Element },
    rules: { break: { empty: "reset" } },
    shortcuts: { toggle: { keys: "mod+alt+2" } },
  }),
  H3Plugin.configure({
    inputRules: [HeadingRules.markdown()],
    node: { component: H3Element },
    rules: { break: { empty: "reset" } },
    shortcuts: { toggle: { keys: "mod+alt+3" } },
  }),
  HorizontalRulePlugin.configure({
    inputRules: [
      HorizontalRuleRules.markdown({ variant: "-" }),
      HorizontalRuleRules.markdown({ variant: "_" }),
    ],
    node: { component: HrElement },
  }),
  BoldPlugin.configure({
    inputRules: [
      BoldRules.markdown({ variant: "*" }),
      BoldRules.markdown({ variant: "_" }),
    ],
  }),
  ItalicPlugin.configure({
    inputRules: [
      ItalicRules.markdown({ variant: "*" }),
      ItalicRules.markdown({ variant: "_" }),
    ],
  }),
  UnderlinePlugin.configure({
    inputRules: [UnderlineRules.markdown()],
  }),
  StrikethroughPlugin.configure({
    inputRules: [StrikethroughRules.markdown()],
    shortcuts: { toggle: { keys: "mod+shift+x" } },
  }),
  HighlightPlugin.configure({
    inputRules: [
      HighlightRules.markdown({ variant: "==" }),
      HighlightRules.markdown({ variant: "≡" }),
    ],
    node: { component: HighlightLeaf },
    shortcuts: { toggle: { keys: "mod+shift+h" } },
  }),
  ...ListKit,
  ...LinkKit,
  ...EmojiKit,
  ...CodeBlockKit,
];

/**
 * Planeward's rich content kit (workbench )
 * without video, files, tables and link previews, plus member mentions and
 * uploaded images.
 */
export const RichContentBaseKit = [
  ...RichContentCoreKit,
  ...MentionKit,
  ...ImageKit,
];

/** `RichContentBaseKit` without member mentions, for documents. */
export const RichContentDocumentKit = [...RichContentCoreKit, ...ImageKit];
