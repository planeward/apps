"use client";

import * as React from "react";

import {
  flip,
  offset,
  type UseVirtualFloatingOptions,
} from "@platejs/floating";
import { getLinkAttributes } from "@platejs/link";
import {
  FloatingLinkUrlInput,
  useFloatingLinkEdit,
  useFloatingLinkEditState,
  useFloatingLinkInsert,
  useFloatingLinkInsertState,
  type LinkFloatingToolbarState,
} from "@platejs/link/react";
import { ExternalLinkIcon, LinkIcon, UnlinkIcon } from "lucide-react";
import { KEYS, type TLinkElement } from "platejs";
import {
  useEditorRef,
  useEditorSelection,
  useFormInputProps,
} from "platejs/react";

import { buttonVariants } from "@repo/ui/components/button";
import { Separator } from "@repo/ui/components/separator";
import { cn } from "@repo/ui/lib/utils";

const popoverVariants = cn(
  "bg-popover text-popover-foreground z-50 w-auto rounded-md border p-1 shadow-md outline-hidden"
);

const inputVariants = cn(
  "placeholder:text-muted-foreground flex h-7 w-full rounded-md border-none bg-transparent px-1.5 py-1 text-base focus-visible:ring-transparent md:text-sm"
);

export function LinkFloatingToolbar({
  state,
}: {
  state?: LinkFloatingToolbarState;
}) {
  const floatingOptions: UseVirtualFloatingOptions = React.useMemo(
    () => ({
      middleware: [
        offset(8),
        flip({
          fallbackPlacements: ["bottom-end", "top-start", "top-end"],
          padding: 12,
        }),
      ],
      placement: "bottom-start",
    }),
    []
  );

  const insertState = useFloatingLinkInsertState({
    ...state,
    floatingOptions: {
      ...floatingOptions,
      ...state?.floatingOptions,
    },
  });
  const {
    hidden,
    props: insertProps,
    ref: insertRef,
    textInputProps,
  } = useFloatingLinkInsert(insertState);

  const editState = useFloatingLinkEditState({
    ...state,
    floatingOptions: {
      ...floatingOptions,
      ...state?.floatingOptions,
    },
  });
  const {
    editButtonProps,
    props: editProps,
    ref: editRef,
    unlinkButtonProps,
  } = useFloatingLinkEdit(editState);

  useFormInputProps({
    preventDefaultOnEnterKeydown: true,
  });

  if (hidden) {
    return null;
  }

  const input = (
    <div className="flex w-82.5 flex-col">
      <div className="flex items-center">
        <div className="text-muted-foreground pl-2">
          <LinkIcon className="size-4" />
        </div>

        <FloatingLinkUrlInput
          className={inputVariants}
          placeholder="Paste link"
          data-plate-focus
        />
      </div>

      <Separator className="my-1" />

      <div className="flex items-center">
        <div className="text-muted-foreground pl-2">
          <LinkIcon className="size-4" />
        </div>

        <input
          className={inputVariants}
          placeholder="Text to display"
          data-plate-focus
          {...textInputProps}
        />
      </div>
    </div>
  );

  const editContent = editState.isEditing ? (
    input
  ) : (
    <div className="box-content flex max-w-[calc(100vw-2rem)] items-center overflow-x-auto">
      <button
        className={buttonVariants({ size: "sm", variant: "ghost" })}
        type="button"
        {...editButtonProps}
      >
        Edit link
      </button>

      <Separator orientation="vertical" className="mx-1 h-6" />

      <LinkOpenButton />

      <Separator orientation="vertical" className="mx-1 h-6" />

      <button
        className={buttonVariants({ size: "sm", variant: "ghost" })}
        type="button"
        {...unlinkButtonProps}
      >
        <UnlinkIcon className="size-4" />
      </button>
    </div>
  );

  return (
    <>
      <div ref={insertRef} className={popoverVariants} {...insertProps}>
        {input}
      </div>

      <div ref={editRef} className={popoverVariants} {...editProps}>
        {editContent}
      </div>
    </>
  );
}

function LinkOpenButton() {
  const editor = useEditorRef();
  const selection = useEditorSelection();

  const attributes = React.useMemo(() => {
    const entry = editor.api.node<TLinkElement>({
      match: { type: editor.getType(KEYS.link) },
    });

    if (!entry) {
      return {};
    }

    const [element] = entry;
    return getLinkAttributes(editor, element);
  }, [editor, selection]);

  return (
    <a
      {...attributes}
      className={buttonVariants({
        size: "sm",
        variant: "ghost",
      })}
      onMouseOver={(event) => {
        event.stopPropagation();
      }}
      aria-label="Open link in a new tab"
      target="_blank"
      rel="noreferrer"
    >
      <ExternalLinkIcon className="size-4" />
    </a>
  );
}
