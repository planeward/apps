"use client";

import * as React from "react";

import { ListStyleType, someList, toggleList } from "@platejs/list";
import {
  useIndentTodoToolBarButton,
  useIndentTodoToolBarButtonState,
} from "@platejs/list/react";
import {
  ChevronDownIcon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
} from "lucide-react";
import { useEditorRef, useEditorSelector } from "platejs/react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { ToolbarButton } from "@repo/ui/components/editor/toolbar";
import { cn } from "@repo/ui/lib/utils";

function ListToolbarMenuTrigger({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "hover:bg-muted hover:text-muted-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground inline-flex h-8 w-4 shrink-0 cursor-pointer items-center justify-center rounded-r-md text-sm transition-colors",
        className
      )}
      {...props}
    >
      <ChevronDownIcon className="text-muted-foreground size-3.5" />
    </span>
  );
}

function ListToolbarSplitButton({
  pressed,
  open,
  onOpenChange,
  primaryAction,
  primaryLabel,
  icon,
  menuContent,
}: {
  pressed: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  primaryAction: () => void;
  primaryLabel: string;
  icon: React.ReactNode;
  menuContent: React.ReactNode;
}) {
  return (
    <div className="inline-flex items-center">
      <ToolbarButton
        pressed={pressed}
        aria-label={primaryLabel}
        className="rounded-r-none"
        onClick={primaryAction}
      >
        {icon}
      </ToolbarButton>
      <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
        <DropdownMenuTrigger
          nativeButton={false}
          aria-label={`${primaryLabel} style options`}
          render={<ListToolbarMenuTrigger />}
        />
        <DropdownMenuContent align="start" alignOffset={-32}>
          {menuContent}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function BulletedListToolbarButton() {
  const editor = useEditorRef();
  const [open, setOpen] = React.useState(false);

  const pressed = useEditorSelector(
    (editor) =>
      someList(editor, [
        ListStyleType.Disc,
        ListStyleType.Circle,
        ListStyleType.Square,
      ]),
    []
  );

  return (
    <ListToolbarSplitButton
      pressed={pressed}
      open={open}
      onOpenChange={setOpen}
      primaryLabel="Bulleted list"
      primaryAction={() => {
        toggleList(editor, {
          listStyleType: ListStyleType.Disc,
        });
      }}
      icon={<ListIcon className="size-4" />}
      menuContent={
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() =>
              toggleList(editor, {
                listStyleType: ListStyleType.Disc,
              })
            }
          >
            <div className="flex items-center gap-2">
              <div className="size-2 rounded-full border border-current bg-current" />
              Default
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              toggleList(editor, {
                listStyleType: ListStyleType.Circle,
              })
            }
          >
            <div className="flex items-center gap-2">
              <div className="size-2 rounded-full border border-current" />
              Circle
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              toggleList(editor, {
                listStyleType: ListStyleType.Square,
              })
            }
          >
            <div className="flex items-center gap-2">
              <div className="size-2 border border-current bg-current" />
              Square
            </div>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      }
    />
  );
}

export function NumberedListToolbarButton() {
  const editor = useEditorRef();
  const [open, setOpen] = React.useState(false);

  const pressed = useEditorSelector(
    (editor) =>
      someList(editor, [
        ListStyleType.Decimal,
        ListStyleType.LowerAlpha,
        ListStyleType.UpperAlpha,
        ListStyleType.LowerRoman,
        ListStyleType.UpperRoman,
      ]),
    []
  );

  return (
    <ListToolbarSplitButton
      pressed={pressed}
      open={open}
      onOpenChange={setOpen}
      primaryLabel="Numbered list"
      primaryAction={() => {
        toggleList(editor, {
          listStyleType: ListStyleType.Decimal,
        });
      }}
      icon={<ListOrderedIcon className="size-4" />}
      menuContent={
        <DropdownMenuGroup>
          <DropdownMenuItem
            onSelect={() =>
              toggleList(editor, {
                listStyleType: ListStyleType.Decimal,
              })
            }
          >
            Decimal (1, 2, 3)
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              toggleList(editor, {
                listStyleType: ListStyleType.LowerAlpha,
              })
            }
          >
            Lower Alpha (a, b, c)
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              toggleList(editor, {
                listStyleType: ListStyleType.UpperAlpha,
              })
            }
          >
            Upper Alpha (A, B, C)
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              toggleList(editor, {
                listStyleType: ListStyleType.LowerRoman,
              })
            }
          >
            Lower Roman (i, ii, iii)
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              toggleList(editor, {
                listStyleType: ListStyleType.UpperRoman,
              })
            }
          >
            Upper Roman (I, II, III)
          </DropdownMenuItem>
        </DropdownMenuGroup>
      }
    />
  );
}

export function TodoListToolbarButton(
  props: React.ComponentProps<typeof ToolbarButton>
) {
  const state = useIndentTodoToolBarButtonState({ nodeType: "todo" });
  const { props: buttonProps } = useIndentTodoToolBarButton(state);

  return (
    <ToolbarButton {...props} {...buttonProps} tooltip="Todo">
      <ListTodoIcon />
    </ToolbarButton>
  );
}
