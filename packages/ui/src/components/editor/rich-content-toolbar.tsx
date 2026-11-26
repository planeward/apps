"use client";

import {
  BoldIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  HighlighterIcon,
  ItalicIcon,
  MinusIcon,
  StrikethroughIcon,
  UnderlineIcon,
} from "lucide-react";
import { KEYS } from "platejs";
import { useEditorRef } from "platejs/react";

import { CodeBlockToolbarButton } from "@repo/ui/components/editor/code-block-toolbar-button";
import { EmojiToolbarButton } from "@repo/ui/components/editor/emoji-toolbar-button";
import { ImageToolbarButton } from "@repo/ui/components/editor/image-upload";
import { LinkToolbarButton } from "@repo/ui/components/editor/link-toolbar-button";
import {
  BulletedListToolbarButton,
  NumberedListToolbarButton,
  TodoListToolbarButton,
} from "@repo/ui/components/editor/list-toolbar-button";
import { MarkToolbarButton } from "@repo/ui/components/editor/mark-toolbar-button";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
} from "@repo/ui/components/editor/toolbar";

export function RichContentToolbar() {
  const editor = useEditorRef();

  function toggleHeading(type: string) {
    editor.tf.focus();
    editor.tf.toggleBlock(type);
  }

  function keepEditorFocus(event: React.MouseEvent) {
    event.preventDefault();
  }

  return (
    <div className="bg-muted/30 w-full max-w-full shrink-0 self-start rounded-t-lg border-b">
      <Toolbar className="w-full max-w-full flex-wrap gap-0.5 border-0 bg-transparent px-1 py-1">
        <ToolbarGroup className="flex">
          <MarkToolbarButton nodeType={KEYS.bold} tooltip="Bold (⌘B)">
            <BoldIcon className="size-4" />
          </MarkToolbarButton>
          <MarkToolbarButton nodeType={KEYS.italic} tooltip="Italic (⌘I)">
            <ItalicIcon className="size-4" />
          </MarkToolbarButton>
          <MarkToolbarButton nodeType={KEYS.underline} tooltip="Underline (⌘U)">
            <UnderlineIcon className="size-4" />
          </MarkToolbarButton>
          <MarkToolbarButton
            nodeType={KEYS.strikethrough}
            tooltip="Strikethrough (⌘⇧X)"
          >
            <StrikethroughIcon className="size-4" />
          </MarkToolbarButton>
          <MarkToolbarButton
            nodeType={KEYS.highlight}
            tooltip="Highlight (⌘⇧H)"
          >
            <HighlighterIcon className="size-4" />
          </MarkToolbarButton>
        </ToolbarGroup>

        <ToolbarGroup className="flex">
          <ToolbarButton
            tooltip="Heading 1"
            onMouseDown={keepEditorFocus}
            onClick={() => {
              toggleHeading(KEYS.h1);
            }}
          >
            <Heading1Icon className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            tooltip="Heading 2"
            onMouseDown={keepEditorFocus}
            onClick={() => {
              toggleHeading(KEYS.h2);
            }}
          >
            <Heading2Icon className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            tooltip="Heading 3"
            onMouseDown={keepEditorFocus}
            onClick={() => {
              toggleHeading(KEYS.h3);
            }}
          >
            <Heading3Icon className="size-4" />
          </ToolbarButton>
        </ToolbarGroup>

        <ToolbarGroup className="flex">
          <BulletedListToolbarButton />
          <NumberedListToolbarButton />
          <TodoListToolbarButton tooltip="Checklist" />
        </ToolbarGroup>

        <ToolbarGroup className="flex">
          <LinkToolbarButton />
          <ImageToolbarButton />
          <CodeBlockToolbarButton />
          <ToolbarButton
            tooltip="Divider"
            onClick={() => {
              editor.tf.insertNode({ type: KEYS.hr, children: [{ text: "" }] });
            }}
          >
            <MinusIcon className="size-4" />
          </ToolbarButton>
          <EmojiToolbarButton />
        </ToolbarGroup>
      </Toolbar>
    </div>
  );
}
