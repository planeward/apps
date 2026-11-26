/** Shared by the composer, the editor and the API. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_COMMENT_IMAGES = 4;
export const MAX_THREAD_IMAGES = 20;

export const IMAGE_ACCEPT = "image/png,image/jpeg,image/gif,image/webp";

export type ImageType = { contentType: string; extension: string };

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

/**
 * The image type from the file's first bytes, never from the client's
 * Content-Type or file name. Null for anything but PNG, JPEG, GIF or WebP.
 */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { contentType: "image/png", extension: "png" };
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }
  if (
    startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
    startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
  ) {
    return { contentType: "image/gif", extension: "gif" };
  }
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return { contentType: "image/webp", extension: "webp" };
  }
  return null;
}
