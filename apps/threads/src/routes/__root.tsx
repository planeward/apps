import { useState } from "react";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";

import { PlanewardProvider, PlanewardThemeSync } from "@repo/planeward/client";
import { Toaster } from "@repo/ui/components/sonner";
import { TooltipProvider } from "@repo/ui/components/tooltip";

import { APP_NAME } from "@/lib/title";
import appCss from "@/styles/app.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      {
        name: "description",
        content:
          "Forum threads for a Planeward community: rich-text threads, markdown comments, reactions and mentions.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/logo.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  // One client per document: per-viewer data never outlives the page.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
      })
  );
  return (
    // PlanewardThemeSync sets data-theme and the host's colours, radius and font on <html> after hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="bg-background text-foreground min-h-dvh antialiased">
        <PlanewardProvider>
          <PlanewardThemeSync />
          <QueryClientProvider client={queryClient}>
            <TooltipProvider>{children}</TooltipProvider>
          </QueryClientProvider>
          <Toaster position="bottom-center" />
        </PlanewardProvider>
        <Scripts />
      </body>
    </html>
  );
}
