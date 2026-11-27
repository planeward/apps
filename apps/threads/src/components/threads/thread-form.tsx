import { useCallback, useState } from "react";

import { stripMentionInputs } from "@repo/rich-text/content";
import { IMAGE_ACCEPT } from "@repo/rich-text/images";
import { Button } from "@repo/ui/components/button";
import { ImageProvider } from "@repo/ui/components/editor/image-node";
import { MentionProvider } from "@repo/ui/components/editor/mention-node";
import {
  emptyRichContentValue,
  RichContentEditor,
  type Value,
} from "@repo/ui/components/editor/rich-content-editor";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

import { useMemberSearch, useUploadImage } from "@/lib/queries";

export type ThreadDraft = { title: string; content: Value };

/** Title plus Planeward's rich content editor, with @member mentions. */
export function ThreadForm({
  initial,
  images,
  submitLabel,
  editorClassName,
  onSubmit,
  onCancel,
}: {
  initial?: ThreadDraft;
  /** Presigned links for the initial content's images, by upload id. */
  images?: Record<string, string>;
  submitLabel: string;
  editorClassName?: string;
  onSubmit: (draft: ThreadDraft) => Promise<void>;
  onCancel: () => void;
}) {
  const search = useMemberSearch();
  const upload = useUploadImage();
  const resolveUrl = useCallback(
    (uploadId: string) => images?.[uploadId],
    [images]
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState<Value>(
    () => initial?.content ?? emptyRichContentValue()
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        content: stripMentionInputs(content),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="thread-title">Title</Label>
        <Input
          id="thread-title"
          value={title}
          maxLength={150}
          required
          autoFocus
          placeholder="What do you want to talk about?"
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <MentionProvider search={search}>
        <ImageProvider
          resolveUrl={resolveUrl}
          upload={upload}
          accept={IMAGE_ACCEPT}
        >
          <RichContentEditor
            value={content}
            onChange={setContent}
            className={editorClassName}
            placeholder="Write your post… Type @ to mention someone, or paste an image."
            ariaLabel="Thread content"
          />
        </ImageProvider>
      </MentionProvider>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" isPending={pending} disabled={!title.trim()}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
