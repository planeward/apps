"use client";

import * as React from "react";

import { ImageOffIcon } from "lucide-react";
import type { TElement } from "platejs";
import {
  PlateElement,
  useFocused,
  useSelected,
  type PlateElementProps,
} from "platejs/react";

import { cn } from "@repo/ui/lib/utils";

export type UploadedImage = { id: string; url: string | null };

/** An image node: `uploadId` is stored, `url` only lives in the editor. */
export type ImageNode = TElement & {
  type: "img";
  uploadId: string;
  url?: string | null;
};

export type ImageContextValue = {
  /** A fresh URL for a stored upload id. */
  resolveUrl?: (uploadId: string) => string | null | undefined;
  /** Upload a file; omit it for a read-only editor. */
  upload?: (file: File) => Promise<UploadedImage>;
  /** Types the file picker offers, e.g. "image/png,image/jpeg". */
  accept?: string;
};

const ImageContext = React.createContext<ImageContextValue>({});

export function ImageProvider({
  resolveUrl,
  upload,
  accept,
  children,
}: ImageContextValue & { children: React.ReactNode }) {
  const value = React.useMemo(
    () => ({ resolveUrl, upload, accept }),
    [resolveUrl, upload, accept]
  );
  return (
    <ImageContext.Provider value={value}>{children}</ImageContext.Provider>
  );
}

export function useImageContext() {
  return React.useContext(ImageContext);
}

/** Planeward's media image block (workbench `ui/media-node.tsx`). */
export function ImageElement(props: PlateElementProps<ImageNode>) {
  const { resolveUrl } = useImageContext();
  const selected = useSelected();
  const focused = useFocused();
  const [failed, setFailed] = React.useState(false);
  const url = resolveUrl?.(props.element.uploadId) ?? props.element.url ?? null;

  return (
    <PlateElement {...props} className="py-2">
      <figure className="relative m-0" contentEditable={false}>
        {url && !failed ? (
          <img
            className={cn(
              "block max-h-[32rem] max-w-full cursor-default rounded-lg object-contain",
              selected && focused && "ring-ring ring-2 ring-offset-2"
            )}
            alt=""
            draggable={false}
            src={url}
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="bg-muted text-muted-foreground flex min-h-24 items-center justify-center gap-2 rounded-lg text-sm">
            <ImageOffIcon className="size-4" />
            Image unavailable
          </div>
        )}
      </figure>
      {props.children}
    </PlateElement>
  );
}
