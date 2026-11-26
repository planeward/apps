"use client";

import * as React from "react";

import { ImageIcon } from "lucide-react";
import type { TRange } from "platejs";
import { useEditorRef } from "platejs/react";
import { toast } from "sonner";

import { ToolbarButton } from "@repo/ui/components/editor/toolbar";

import { useImageContext } from "./image-node";
import { insertImage } from "./insert-image";

/** Upload files one by one and insert each as an image block. */
function useInsertImages() {
  const editor = useEditorRef();
  const { upload } = useImageContext();

  return React.useCallback(
    async (files: File[], selection: TRange | null) => {
      if (!upload) return;
      let at = selection;
      for (const file of files) {
        const toastId = toast.loading(`Uploading ${file.name || "image"}…`);
        try {
          const image = await upload(file);
          insertImage(editor, image, at);
          at = editor.selection;
          toast.dismiss(toastId);
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : "Upload failed.",
            { id: toastId }
          );
        }
      }
    },
    [editor, upload]
  );
}

function imageFiles(list: FileList | null | undefined): File[] {
  return [...(list ?? [])].filter((file) => file.type.startsWith("image/"));
}

/** Wraps the editor surface: pasted or dropped images are uploaded. */
export function ImageDropZone({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const editor = useEditorRef();
  const { upload } = useImageContext();
  const insertImages = useInsertImages();

  if (!upload) return <div className={className}>{children}</div>;

  return (
    <div
      className={className}
      onPasteCapture={(event) => {
        const files = imageFiles(event.clipboardData?.files);
        if (files.length === 0) return;
        event.preventDefault();
        event.stopPropagation();
        void insertImages(files, editor.selection);
      }}
      onDropCapture={(event) => {
        const files = imageFiles(event.dataTransfer?.files);
        if (files.length === 0) return;
        event.preventDefault();
        event.stopPropagation();
        void insertImages(files, editor.selection);
      }}
    >
      {children}
    </div>
  );
}

/** Toolbar button: pick image files to upload. */
export function ImageToolbarButton() {
  const editor = useEditorRef();
  const { upload, accept } = useImageContext();
  const insertImages = useInsertImages();
  const inputRef = React.useRef<HTMLInputElement>(null);
  // The picker steals focus; remember where the caret was.
  const selectionRef = React.useRef<TRange | null>(null);

  if (!upload) return null;

  return (
    <>
      <ToolbarButton
        tooltip="Image"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          selectionRef.current = editor.selection;
          inputRef.current?.click();
        }}
      >
        <ImageIcon className="size-4" />
      </ToolbarButton>
      <input
        ref={inputRef}
        type="file"
        accept={accept ?? "image/*"}
        multiple
        hidden
        onChange={(event) => {
          const files = imageFiles(event.target.files);
          event.target.value = "";
          void insertImages(files, selectionRef.current);
        }}
      />
    </>
  );
}
