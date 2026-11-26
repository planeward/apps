import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { sniffImageType } from "./images";

const bytes = (...values: number[]) => new Uint8Array(values);

describe("sniffImageType", () => {
  it("recognises PNG, JPEG, GIF and WebP by their bytes", () => {
    assert.equal(
      sniffImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
        ?.contentType,
      "image/png"
    );
    assert.equal(
      sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0))?.extension,
      "jpg"
    );
    assert.equal(
      sniffImageType(new TextEncoder().encode("GIF89a"))?.contentType,
      "image/gif"
    );
    assert.equal(
      sniffImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))
        ?.contentType,
      "image/webp"
    );
  });

  it("rejects everything else, SVG included", () => {
    assert.equal(sniffImageType(new TextEncoder().encode("<svg ")), null);
    assert.equal(sniffImageType(new TextEncoder().encode("%PDF-1.7")), null);
    assert.equal(sniffImageType(bytes()), null);
  });
});
