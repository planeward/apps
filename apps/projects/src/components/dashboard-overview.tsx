import {
  FolderKanbanIcon,
  ListTodoIcon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react";

import { Skeleton } from "@repo/ui/components/skeleton";
import { StatsCard } from "@repo/ui/components/stats-card";

import { useDashboard } from "@/lib/queries";

import { ErrorText } from "./bits";
import { DeliveriesCard } from "./deliveries-card";
import { InstallationCard } from "./installation-card";

/** Counts across the installation, then the setup cards. */
export function DashboardStats() {
  const result = useDashboard();
  if (result.isPending) return <Skeleton className="h-28 w-full" />;
  if (result.isError) return <ErrorText error={result.error} />;
  const { stats } = result.data;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatsCard
        title="Active projects"
        value={stats.activeProjects}
        icon={FolderKanbanIcon}
      />
      <StatsCard
        title="People with boards"
        value={stats.owners}
        icon={UsersIcon}
      />
      <StatsCard
        title="Shared with coaches"
        value={stats.sharedProjects}
        icon={UserCheckIcon}
      />
      <StatsCard
        title="Open tasks"
        value={stats.openTasks}
        icon={ListTodoIcon}
      />
    </div>
  );
}

export function SetupCards() {
  const result = useDashboard();
  if (result.isPending) return <Skeleton className="h-48 w-full" />;
  if (result.isError) return null;
  return (
    <>
      <InstallationCard installation={result.data.installation} />
      <DeliveriesCard deliveries={result.data.deliveries} />
    </>
  );
}
