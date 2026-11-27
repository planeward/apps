import { can } from "@repo/planeward/client";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";

import { useViewerClaims } from "@/lib/use-viewer-claims";

import { FrameGate } from "./frame-gate";
import { MyTasks } from "./my-tasks";
import { ProjectPage } from "./project-page";
import { ProjectsGrid } from "./projects-grid";

export type ExperienceTab = "projects" | "my-tasks";

export type ExperienceNav = {
  projectId: string | null;
  tab: ExperienceTab;
  onOpenProject: (id: string) => void;
  onTab: (tab: ExperienceTab) => void;
  onBack: () => void;
};

function ExperienceContent(nav: ExperienceNav) {
  // `boards.use` decides what to show; every write route enforces it.
  const canUse = can(useViewerClaims(), "boards.use");

  if (nav.projectId) {
    return (
      <ProjectPage
        key={nav.projectId}
        projectId={nav.projectId}
        canUse={canUse}
        onBack={nav.onBack}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Your projects</h1>
        <p className="text-muted-foreground text-sm">
          Private boards for your goals, launches and client work. Share one
          with coaches when you want feedback.
        </p>
      </header>
      <Tabs
        value={nav.tab}
        onValueChange={(value) => nav.onTab(value as ExperienceTab)}
      >
        <TabsList>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="my-tasks">My tasks</TabsTrigger>
        </TabsList>
      </Tabs>
      {nav.tab === "my-tasks" ? (
        <MyTasks canUse={canUse} onOpenProject={nav.onOpenProject} />
      ) : (
        <ProjectsGrid canUse={canUse} onOpen={nav.onOpenProject} />
      )}
    </div>
  );
}

export function ExperienceView(nav: ExperienceNav) {
  return (
    <main className="flex flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <ExperienceContent {...nav} />
      </FrameGate>
    </main>
  );
}
