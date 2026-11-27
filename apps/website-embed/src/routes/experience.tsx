import { createFileRoute } from "@tanstack/react-router";

import { ExperienceView } from "@/components/experience-view";
import { pageTitle } from "@/lib/title";

export const Route = createFileRoute("/experience")({
  head: () => ({ meta: [pageTitle("Experience")] }),
  component: ExperienceView,
});
