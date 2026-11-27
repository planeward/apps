import { createFileRoute } from "@tanstack/react-router";

import { ExperienceView } from "@/components/experience-view";
import { pageTitle } from "@/lib/title";

export const Route = createFileRoute("/experience")({
  // The level-up notification's deep link: `/experience?celebrate=level`.
  // Anyone can craft this URL, so it only shows a banner about the viewer's
  // own (server-reported) level and never changes data.
  validateSearch: (search): { celebrate?: "level" } =>
    search.celebrate === "level" ? { celebrate: "level" } : {},
  head: () => ({ meta: [pageTitle("Levels")] }),
  component: ExperiencePage,
});

function ExperiencePage() {
  const { celebrate } = Route.useSearch();
  return <ExperienceView celebrate={celebrate === "level"} />;
}
