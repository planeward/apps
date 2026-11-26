"use client";

import * as React from "react";

import {
  useLinkToolbarButton,
  useLinkToolbarButtonState,
} from "@platejs/link/react";
import { LinkIcon } from "lucide-react";

import { ToolbarButton } from "@repo/ui/components/editor/toolbar";

export function LinkToolbarButton(
  props: React.ComponentProps<typeof ToolbarButton>
) {
  const state = useLinkToolbarButtonState();
  const { props: buttonProps } = useLinkToolbarButton(state);

  return (
    <ToolbarButton tooltip="Link (⌘⇧K)" {...props} {...buttonProps}>
      <LinkIcon className="size-4" />
    </ToolbarButton>
  );
}
