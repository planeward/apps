import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";

import { useChannelConfig } from "@/lib/queries";

import { EmbedConfigForm } from "./embed-config-form";

/** The selected channel's site settings (`embeds.manage`). */
export function ConfigCard({ channelId }: { channelId: string }) {
  const query = useChannelConfig(channelId, true);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Site</CardTitle>
        <CardDescription>
          What members see in this channel: the site inside the channel, or a
          launch card that opens it in a new tab.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : query.isError ? (
          <p role="alert" className="text-destructive text-sm">
            {query.error.message}
          </p>
        ) : (
          <EmbedConfigForm
            // Reset the form when the channel or its saved config changes.
            key={`${channelId}:${query.data.config?.updatedAt ?? "new"}`}
            target={{ kind: "dashboard", channelId }}
            initial={query.data.config}
          />
        )}
      </CardContent>
    </Card>
  );
}
