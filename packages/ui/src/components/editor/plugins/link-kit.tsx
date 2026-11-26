"use client";

import { LinkRules } from "@platejs/link";
import { LinkPlugin } from "@platejs/link/react";

import { LinkElement } from "@repo/ui/components/editor/link-node";
import { LinkFloatingToolbar } from "@repo/ui/components/editor/link-toolbar";

export const LinkKit = [
  LinkPlugin.configure({
    options: {
      // Keep Cmd/Ctrl+K for the workspace command palette.
      triggerFloatingLinkHotkeys: "mod+shift+k",
    },
    inputRules: [
      LinkRules.markdown(),
      LinkRules.autolink({ variant: "paste" }),
      LinkRules.autolink({ variant: "space" }),
      LinkRules.autolink({ variant: "break" }),
    ],
    render: {
      node: LinkElement,
      afterEditable: () => <LinkFloatingToolbar />,
    },
  }),
];
