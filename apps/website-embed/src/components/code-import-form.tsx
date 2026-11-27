import { useId, useMemo, useState } from "react";

import { UploadIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";

import { MAX_IMPORT_CODES, parseCodes } from "@/lib/code-import";
import { useImportCodes } from "@/lib/queries";

const MAX_FILE_BYTES = 2_000_000;

function plural(count: number, word: string): string {
  return `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
}

/** Paste codes or load a CSV, preview what's valid, then import. */
export function CodeImportForm({ channelId }: { channelId: string }) {
  const id = useId();
  const [text, setText] = useState("");
  const importCodes = useImportCodes(channelId);
  const preview = useMemo(
    () => (text.trim() ? parseCodes(text) : null),
    [text]
  );

  async function loadFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.error("That file is over 2 MB. Split it up.");
      return;
    }
    setText(await file.text());
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    importCodes.mutate(text, {
      onSuccess: (result) => {
        const skipped = result.duplicates + result.existing;
        toast.success(
          `Added ${plural(result.added, "code")}.${skipped > 0 ? ` Skipped ${plural(skipped, "duplicate")}.` : ""}`
        );
        setText("");
      },
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <Label htmlFor={`${id}-codes`}>Import codes</Label>
      <Textarea
        id={`${id}-codes`}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={4}
        placeholder={
          "One code per line, or a CSV with a “code” column\nABCD-1234\nEFGH-5678"
        }
        className="font-mono text-sm"
        aria-describedby={`${id}-preview`}
      />
      <p id={`${id}-preview`} className="text-muted-foreground text-sm">
        {preview
          ? (preview.error ??
            [
              plural(preview.codes.length, "code"),
              preview.duplicates > 0
                ? `${plural(preview.duplicates, "duplicate")} skipped`
                : null,
              preview.invalid.length > 0
                ? `${plural(preview.invalid.length, "invalid line")} (first: line ${preview.invalid[0]!.line}, ${preview.invalid[0]!.reason.toLowerCase()})`
                : null,
            ]
              .filter(Boolean)
              .join(" · "))
          : `Up to ${MAX_IMPORT_CODES.toLocaleString()} codes at a time. Use a separate batch from the one your tool already hands out.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          isPending={importCodes.isPending}
          disabled={!preview || preview.codes.length === 0 || !!preview.error}
        >
          Import
        </Button>
        <Button
          type="button"
          variant="outline"
          render={<label htmlFor={`${id}-file`} />}
          nativeButton={false}
        >
          <UploadIcon />
          Load CSV
        </Button>
        <input
          id={`${id}-file`}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          className="sr-only"
          onChange={(event) => {
            void loadFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
    </form>
  );
}
