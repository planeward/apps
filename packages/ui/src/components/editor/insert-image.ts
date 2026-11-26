import type { Path, TElement, TRange } from "platejs";
import { KEYS, PathApi } from "platejs";
import type { PlateEditor } from "platejs/react";

import type { ImageNode, UploadedImage } from "./image-node";

function isEmptyParagraph(node: TElement) {
  const [child] = node.children;
  return (
    node.type === KEYS.p &&
    node.children.length === 1 &&
    child !== undefined &&
    "text" in child &&
    child.text === ""
  );
}

/**
 * Insert an image block after the current block (or in place of an empty
 * paragraph), with an empty paragraph after it to keep typing. Adapted from
 * workbench `editor/insert-task-media-block.ts`.
 */
export function insertImage(
  editor: PlateEditor,
  image: UploadedImage,
  selection: TRange | null
): void {
  const node: ImageNode = {
    type: "img",
    uploadId: image.id,
    url: image.url,
    children: [{ text: "" }],
  };

  editor.tf.withoutNormalizing(() => {
    let at: Path = [editor.children.length];
    if (selection) {
      try {
        const entry = editor.api.block({ at: selection });
        if (entry) {
          const [block, path] = entry;
          at = isEmptyParagraph(block as TElement) ? path : PathApi.next(path);
        }
      } catch {
        // A stale selection after an async upload: append instead.
      }
    }
    editor.tf.insertNodes(node, { at, select: false });

    const after = PathApi.next(at);
    const next = editor.api.node(after)?.[0] as TElement | undefined;
    if (!next || next.type !== KEYS.p) {
      editor.tf.insertNodes(
        { type: KEYS.p, children: [{ text: "" }] },
        { at: after, select: false }
      );
    }
    editor.tf.select({
      anchor: { path: [...after, 0], offset: 0 },
      focus: { path: [...after, 0], offset: 0 },
    });
    editor.tf.focus();
  });
}
