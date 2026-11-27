import { createFileRoute } from "@tanstack/react-router";

import { ExperienceView } from "@/components/experience-view";
import { pageTitle } from "@/lib/title";

export const Route = createFileRoute("/experience")({
  // The completion notification's deep link: `/experience?celebrate=series`.
  // Anyone can craft this URL, so it only switches on fixed copy for a viewer
  // whose completion the API reports, and never changes data.
  validateSearch: (search): { celebrate?: "series" } =>
    search.celebrate === "series" ? { celebrate: "series" } : {},
  head: () => ({ meta: [pageTitle("Experience")] }),
  component: ExperiencePage,
});

function ExperiencePage() {
  const { celebrate } = Route.useSearch();
  return <ExperienceView celebrate={celebrate === "series"} />;
}
