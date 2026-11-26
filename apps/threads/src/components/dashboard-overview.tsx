import { useQuery } from "@tanstack/react-query";
import {
  ActivityIcon,
  MessageSquareIcon,
  MessagesSquareIcon,
  UsersIcon,
} from "lucide-react";

import { Skeleton } from "@repo/ui/components/skeleton";
import { StatsCard } from "@repo/ui/components/stats-card";

import { queryKeys, useApi } from "@/lib/queries";
import type {
  DashboardStats,
  InstallationJson,
  WebhookDeliveryJson,
} from "@/lib/types";

import { DeliveriesCard } from "./deliveries-card";
import { InstallationCard } from "./installation-card";

type DashboardResponse = {
  data: {
    installation: InstallationJson | null;
    deliveries: WebhookDeliveryJson[];
    stats: DashboardStats;
  };
};

function useDashboard() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: () => api<DashboardResponse>("/api/dashboard").then((r) => r.data),
  });
}

export function DashboardStatsGrid() {
  const query = useDashboard();
  if (query.isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {query.error.message}
      </p>
    );
  }
  const { stats } = query.data;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatsCard
        title="Threads"
        value={stats.threads}
        description="All channels"
        icon={MessagesSquareIcon}
      />
      <StatsCard
        title="Comments"
        value={stats.comments}
        description="All channels"
        icon={MessageSquareIcon}
      />
      <StatsCard
        title="Active members"
        value={stats.activeMembers}
        description="Posted in the last 30 days"
        icon={UsersIcon}
      />
      <StatsCard
        title="New threads"
        value={stats.threadsThisWeek}
        description="In the last 7 days"
        icon={ActivityIcon}
      />
    </div>
  );
}

export function DashboardSetupCards() {
  const query = useDashboard();
  if (!query.data) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <InstallationCard installation={query.data.installation} />
      <DeliveriesCard deliveries={query.data.deliveries} />
    </div>
  );
}
