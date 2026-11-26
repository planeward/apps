"use client";

import { normalizeStaticValue, type Value } from "platejs";
import { Plate, usePlateEditor } from "platejs/react";

import { Editor, EditorContainer } from "@repo/ui/components/editor/editor";
import { ImageDropZone } from "@repo/ui/components/editor/image-upload";
import { RichContentBaseKit } from "@repo/ui/components/editor/rich-content-kit";
import { RichContentToolbar } from "@repo/ui/components/editor/rich-content-toolbar";
import { cn } from "@repo/ui/lib/utils";

export type { Value } from "platejs";

export function emptyRichContentValue(): Value {
  return normalizeStaticValue([{ type: "p", children: [{ text: "" }] }]);
}

/**
 * Planeward's rich content editor (workbench
 * `apps/web/src/components/editors/rich-content-editor.tsx`). Wrap it in a
 * `MentionProvider` for `@` member mentions and an `ImageProvider` for images.
 */
export function RichContentEditor({
  value,
  onChange,
  readOnly = false,
  disabled = false,
  placeholder = "Add content…",
  className,
  showToolbar = true,
  ariaLabel = "Content",
}: {
  value: Value;
  onChange: (value: Value) => void;
  readOnly?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  showToolbar?: boolean;
  ariaLabel?: string;
}) {
  const editor = usePlateEditor({
    plugins: RichContentBaseKit,
    value: value.length > 0 ? value : emptyRichContentValue(),
  });

  return (
    <div
      className={cn(
        "border-input flex min-h-40 flex-col overflow-hidden rounded-lg border md:min-h-48",
        readOnly && "min-h-0 rounded-none border-0 md:min-h-0",
        className
      )}
    >
      <Plate
        editor={editor}
        readOnly={readOnly || disabled}
        onChange={({ value: nextValue }) => {
          onChange(nextValue);
        }}
      >
        {showToolbar && !readOnly && !disabled ? <RichContentToolbar /> : null}
        <ImageDropZone className="flex min-h-0 flex-1 flex-col">
          <EditorContainer variant="default" className="min-h-0 flex-1">
            <Editor
              variant={readOnly ? "none" : "task"}
              className={readOnly ? "text-sm leading-relaxed" : undefined}
              placeholder={placeholder}
              aria-label={ariaLabel}
              disabled={disabled}
            />
          </EditorContainer>
        </ImageDropZone>
      </Plate>
    </div>
  );
}

/** Renders stored rich content without editing chrome. */
export function RichContentReadOnly({
  value,
  className,
}: {
  value: Value;
  className?: string;
}) {
  return (
    <RichContentEditor
      value={value}
      onChange={() => {}}
      readOnly
      showToolbar={false}
      className={className}
    />
  );
}
