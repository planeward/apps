import { useState } from "react";

import { PencilIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Textarea } from "@repo/ui/components/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/tooltip";

import {
  CHANNEL_DESCRIPTION_MAX,
  CHANNEL_TITLE_MAX,
  DEFAULT_CHANNEL_PAGE,
} from "@/lib/channel-page";
import { useChannelPage, useSaveChannelPage } from "@/lib/queries";

/**
 * The channel's forum heading. Moderators (`threads.moderate`) edit it in
 * place; each channel keeps its own.
 */
export function ChannelHeading({ canEdit }: { canEdit: boolean }) {
  const query = useChannelPage();
  const save = useSaveChannelPage();
  const page = query.data ?? DEFAULT_CHANNEL_PAGE;
  const [draft, setDraft] = useState<{
    title: string;
    description: string;
  } | null>(null);

  if (draft) {
    return (
      <form
        className="flex min-w-0 flex-1 flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(draft, {
            onSuccess: () => setDraft(null),
            onError: (error) => toast.error(error.message),
          });
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setDraft(null);
        }}
      >
        <Input
          aria-label="Page title"
          value={draft.title}
          maxLength={CHANNEL_TITLE_MAX}
          required
          autoFocus
          className="h-10 text-xl font-semibold tracking-tight md:text-xl"
          onChange={(event) =>
            setDraft({ ...draft, title: event.target.value })
          }
        />
        <Textarea
          aria-label="Page description"
          value={draft.description}
          maxLength={CHANNEL_DESCRIPTION_MAX}
          rows={2}
          placeholder="What is this channel's forum for?"
          className="text-sm"
          onChange={(event) =>
            setDraft({ ...draft, description: event.target.value })
          }
        />
        <div className="flex items-center gap-2">
          <Button
            type="submit"
            size="sm"
            isPending={save.isPending}
            disabled={!draft.title.trim()}
          >
            Save
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setDraft(null)}
          >
            Cancel
          </Button>
          {page.custom ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-muted-foreground ml-auto"
              onClick={() =>
                setDraft({
                  title: DEFAULT_CHANNEL_PAGE.title,
                  description: DEFAULT_CHANNEL_PAGE.description,
                })
              }
            >
              Use defaults
            </Button>
          ) : null}
        </div>
      </form>
    );
  }

  return (
    <div className="group/heading flex min-w-0 flex-1 items-start gap-1">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">
          {page.title}
        </h1>
        {page.description ? (
          <p className="text-muted-foreground text-sm break-words whitespace-pre-line">
            {page.description}
          </p>
        ) : null}
      </div>
      {canEdit && query.isSuccess ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Edit page heading"
                className="text-muted-foreground shrink-0"
                onClick={() =>
                  setDraft({
                    title: page.title,
                    description: page.description,
                  })
                }
              >
                <PencilIcon />
              </Button>
            }
          />
          <TooltipContent>Edit heading</TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}
