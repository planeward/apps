import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { DashboardView } from "@/components/dashboard-view";
import { pageTitle } from "@/lib/title";

const searchSchema = z.object({
  // Which channel's page is open. Only picks what to show; the API checks
  // the channel belongs to the viewer's installation.
  channel: z.string().min(1).max(200).optional().catch(undefined),
});

export const Route = createFileRoute("/dashboard")({
  validateSearch: searchSchema,
  head: () => ({ meta: [pageTitle("Dashboard")] }),
  component: DashboardPage,
});

function DashboardPage() {
  const { channel } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <DashboardView
      channelId={channel ?? null}
      onSelect={(id) =>
        void navigate({ search: id ? { channel: id } : {}, replace: true })
      }
    />
  );
}
