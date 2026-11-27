import { useEffect, useId, useRef, useState } from "react";

import { ArrowUpIcon, ImagePlusIcon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { IMAGE_ACCEPT } from "@repo/rich-text/images";
import { Button } from "@repo/ui/components/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@repo/ui/components/input-group";
import { Popover, PopoverContent } from "@repo/ui/components/popover";
import { cn } from "@repo/ui/lib/utils";

import { CommunityAvatar } from "@/components/community-avatar";
import {
  activeMentionQuery,
  decodeCommentMentions,
  encodeCommentMentions,
} from "@/lib/comment-mentions";
import { MAX_COMMENT_IMAGES } from "@/lib/images";
import { useMemberSearch, useUploadImage } from "@/lib/queries";
import type {
  ImageJson,
  MentionCandidateJson,
  StoredMention,
} from "@/lib/types";

export type CommentDraft = { body: string; imageIds: string[] };

type Attachment = { id: string; url: string | null };

const MAX_LENGTH = 5000;

/** Members matching the `@query` at the caret, debounced by 120 ms. */
function useSuggestions(query: string | null) {
  const search = useMemberSearch();
  const [items, setItems] = useState<MentionCandidateJson[]>([]);

  useEffect(() => {
    if (query === null) {
      setItems([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      search(query)
        .then((found) => {
          if (!cancelled) setItems(found);
        })
        .catch(() => {
          if (!cancelled) setItems([]);
        });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, search]);

  return items;
}

/**
 * The markdown comment box, styled like Planeward's channel composer. Typing
 * `@` suggests members; picked members show as `@Name` and are sent as
 * `@[id]` tokens. Up to four images can be attached under the text.
 */
export function CommentComposer({
  initialBody = "",
  initialMentions = [],
  initialImages = [],
  placeholder = "Write a comment…",
  submitLabel = "Comment",
  disabled = false,
  autoFocus = false,
  onSubmit,
  onCancel,
}: {
  initialBody?: string;
  initialMentions?: StoredMention[];
  initialImages?: ImageJson[];
  placeholder?: string;
  submitLabel?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Resolves when saved; the composer clears unless `onCancel` is set (edit mode). */
  onSubmit: (draft: CommentDraft) => Promise<void>;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(() =>
    decodeCommentMentions(initialBody, initialMentions)
  );
  const [picked, setPicked] = useState<StoredMention[]>(initialMentions);
  const [mention, setMention] = useState<{
    query: string;
    start: number;
  } | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pending, setPending] = useState(false);
  const [images, setImages] = useState<Attachment[]>(initialImages);
  const [uploading, setUploading] = useState(0);
  const upload = useUploadImage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const suggestions = useSuggestions(mention?.query ?? null);
  const open = mention !== null && suggestions.length > 0;

  useEffect(() => setActiveIndex(0), [mention?.query]);

  function readMention(textarea: HTMLTextAreaElement) {
    setMention(
      activeMentionQuery(textarea.value, textarea.selectionStart ?? 0)
    );
  }

  function pick(member: MentionCandidateJson) {
    const textarea = textareaRef.current;
    if (!textarea || !mention) return;
    const caret = textarea.selectionStart ?? text.length;
    const insert = `@${member.name} `;
    const next = text.slice(0, mention.start) + insert + text.slice(caret);
    setText(next);
    setPicked((current) =>
      current.some((item) => item.id === member.id)
        ? current
        : [...current, { id: member.id, name: member.name }]
    );
    setMention(null);
    const position = mention.start + insert.length;
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(position, position);
    });
  }

  async function addImages(files: File[]) {
    const room = MAX_COMMENT_IMAGES - images.length - uploading;
    if (files.length > room) {
      toast.error(`Add up to ${MAX_COMMENT_IMAGES} images.`);
    }
    for (const file of files.slice(0, Math.max(room, 0))) {
      setUploading((count) => count + 1);
      try {
        const image = await upload(file);
        setImages((current) => [...current, image]);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Upload failed.");
      } finally {
        setUploading((count) => count - 1);
      }
    }
  }

  async function submit() {
    const body = encodeCommentMentions(text.trim(), picked);
    if ((!body && images.length === 0) || pending || uploading > 0) return;
    setPending(true);
    try {
      await onSubmit({ body, imageIds: images.map((image) => image.id) });
      if (!onCancel) {
        setText("");
        setPicked([]);
        setImages([]);
      }
    } finally {
      setPending(false);
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActiveIndex(
          (index) => (index + step + suggestions.length) % suggestions.length
        );
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pick(suggestions[activeIndex]!);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setMention(null);
        return;
      }
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void submit();
    } else if (event.key === "Escape" && onCancel) {
      onCancel();
    }
  }

  const empty = !text.trim() && images.length === 0;
  const busy = disabled || pending || uploading > 0;
  const optionId = (index: number) => `${listboxId}-${index}`;

  return (
    <div ref={anchorRef} className="flex flex-col gap-2">
      <InputGroup className="bg-muted/50 border-transparent">
        <InputGroupTextarea
          ref={textareaRef}
          value={text}
          maxLength={MAX_LENGTH}
          placeholder={placeholder}
          disabled={disabled || pending}
          autoFocus={autoFocus}
          aria-label={placeholder}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-activedescendant={open ? optionId(activeIndex) : undefined}
          aria-autocomplete="list"
          className="field-sizing-content max-h-40 min-h-10 text-sm"
          onChange={(event) => {
            setText(event.target.value);
            readMention(event.target);
          }}
          onSelect={(event) => readMention(event.currentTarget)}
          onKeyDown={onKeyDown}
          onBlur={() => setMention(null)}
          onPaste={(event) => {
            const files = [...event.clipboardData.files].filter((file) =>
              file.type.startsWith("image/")
            );
            if (files.length === 0) return;
            event.preventDefault();
            void addImages(files);
          }}
        />
        {images.length > 0 || uploading > 0 ? (
          <InputGroupAddon
            align="block-end"
            className="flex flex-wrap justify-start gap-2"
          >
            {images.map((image) => (
              <span key={image.id} className="relative">
                {image.url ? (
                  <img
                    src={image.url}
                    alt=""
                    className="size-16 rounded-md border object-cover"
                  />
                ) : (
                  <span className="bg-muted block size-16 rounded-md border" />
                )}
                <button
                  type="button"
                  aria-label="Remove image"
                  className="bg-background text-foreground absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border shadow-sm"
                  onClick={() =>
                    setImages((current) =>
                      current.filter((item) => item.id !== image.id)
                    )
                  }
                >
                  <XIcon className="size-3" />
                </button>
              </span>
            ))}
            {Array.from({ length: uploading }, (_, index) => (
              <span
                key={`uploading-${index}`}
                aria-label="Uploading image"
                className="bg-muted block size-16 animate-pulse rounded-md border"
              />
            ))}
          </InputGroupAddon>
        ) : null}
        <InputGroupAddon align="block-end" className="justify-between">
          <InputGroupButton
            size="icon-xs"
            variant="ghost"
            aria-label="Attach images"
            disabled={busy || images.length + uploading >= MAX_COMMENT_IMAGES}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlusIcon />
          </InputGroupButton>
          {onCancel ? null : (
            <InputGroupButton
              size="icon-xs"
              variant="default"
              className="rounded-full"
              aria-label={submitLabel}
              disabled={busy || empty}
              onClick={() => void submit()}
            >
              <ArrowUpIcon />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          void addImages(files);
        }}
      />

      {onCancel ? (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            isPending={pending}
            disabled={busy || empty}
            onClick={() => void submit()}
          >
            {submitLabel}
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <span className="text-muted-foreground text-xs">
            Esc to cancel · ⌘↵ to save
          </span>
        </div>
      ) : null}

      <Popover open={open} onOpenChange={(next) => !next && setMention(null)}>
        <PopoverContent
          anchor={anchorRef}
          side="top"
          align="start"
          initialFocus={false}
          finalFocus={false}
          className="w-64 gap-0 p-1"
        >
          <p className="text-muted-foreground px-2 pt-1 pb-1.5 text-[0.6875rem] font-semibold tracking-wide uppercase">
            Members
          </p>
          <ul id={listboxId} role="listbox" aria-label="Members">
            {suggestions.map((member, index) => (
              <li
                key={member.id}
                id={optionId(index)}
                role="option"
                aria-selected={index === activeIndex}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm",
                  index === activeIndex && "bg-muted"
                )}
                // Keep focus (and the mobile keyboard) in the textarea.
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => pick(member)}
                onPointerEnter={() => setActiveIndex(index)}
              >
                <CommunityAvatar
                  name={member.name}
                  src={member.avatar}
                  size={20}
                />
                <span className="truncate">{member.name}</span>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
    </div>
  );
}
