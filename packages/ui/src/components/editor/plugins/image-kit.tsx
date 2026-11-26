"use client";

import { ImagePlugin } from "@platejs/media/react";

import { ImageElement } from "@repo/ui/components/editor/image-node";

export const ImageKit = [
  ImagePlugin.configure({
    options: {
      // Uploads go through `ImageDropZone` and the toolbar button, so the
      // stored node is an upload id, never a data: URL or a remote link.
      disableUploadInsert: true,
      disableEmbedInsert: true,
    },
  }).withComponent(ImageElement),
];
