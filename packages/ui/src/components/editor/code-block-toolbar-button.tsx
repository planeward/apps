"use client";

import { CodeIcon } from "lucide-react";
import { KEYS } from "platejs";
import { useEditorRef, useEditorSelector } from "platejs/react";

import { ToolbarButton } from "@repo/ui/components/editor/toolbar";

export function CodeBlockToolbarButton() {
  const editor = useEditorRef();
  const pressed = useEditorSelector(
    (editor) => editor.api.some({ match: { type: KEYS.codeBlock } }),
    []
  );

  return (
    <ToolbarButton
      pressed={pressed}
      tooltip="Code block (⌘⌥8)"
      onClick={() => {
        editor.tf.toggleBlock(KEYS.codeBlock);
      }}
    >
      <CodeIcon className="size-4" />
    </ToolbarButton>
  );
}
