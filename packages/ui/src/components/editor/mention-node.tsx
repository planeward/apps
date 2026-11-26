"use client";

import * as React from "react";

import { getMentionOnSelectItem } from "@platejs/mention";
import type { TComboboxInputElement, TMentionElement } from "platejs";
import { IS_APPLE } from "platejs";
import {
  PlateElement,
  useFocused,
  useReadOnly,
  useSelected,
  type PlateElementProps,
} from "platejs/react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/ui/components/avatar";
import {
  mentionChipClassName,
  selfMentionChipClassName,
} from "@repo/ui/components/mention-chip";
import { cn } from "@repo/ui/lib/utils";

import {
  InlineCombobox,
  InlineComboboxContent,
  InlineComboboxEmpty,
  InlineComboboxGroup,
  InlineComboboxInput,
  InlineComboboxItem,
} from "./inline-combobox";

export type MentionCandidate = {
  id: string;
  name: string;
  avatar: string | null;
};

export type MentionContextValue = {
  /** Members matching `query`. Omit it for a read-only editor. */
  search?: (query: string) => Promise<MentionCandidate[]>;
  /** The viewer's member id, to highlight their own mentions. */
  selfId?: string | null;
};

const MentionContext = React.createContext<MentionContextValue>({});

/** Supplies member search and the viewer's id to the editor's mentions. */
export function MentionProvider({
  search,
  selfId,
  children,
}: MentionContextValue & { children: React.ReactNode }) {
  const value = React.useMemo(() => ({ search, selfId }), [search, selfId]);
  return (
    <MentionContext.Provider value={value}>{children}</MentionContext.Provider>
  );
}

function useMounted() {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  return mounted;
}

/** A mention node: `key` is the member id, `value` the name at write time. */
export function MentionElement(props: PlateElementProps<TMentionElement>) {
  const { element } = props;
  const { selfId } = React.useContext(MentionContext);
  const selected = useSelected();
  const focused = useFocused();
  const mounted = useMounted();
  const readOnly = useReadOnly();
  const label = `@${element.value}`;

  return (
    <PlateElement
      {...props}
      as="span"
      className={cn(
        selfId && element.key === selfId
          ? selfMentionChipClassName
          : mentionChipClassName,
        !readOnly && "cursor-pointer",
        selected && focused && "ring-ring ring-2"
      )}
      attributes={{
        ...props.attributes,
        contentEditable: false,
        "data-slate-value": element.value,
      }}
    >
      {mounted && IS_APPLE ? (
        // Mac OS IME https://github.com/ianstormtaylor/slate/issues/3490
        <>
          {props.children}
          {label}
        </>
      ) : (
        // Others like Android https://github.com/ianstormtaylor/slate/pull/5360
        <>
          {label}
          {props.children}
        </>
      )}
    </PlateElement>
  );
}

const onSelectItem = getMentionOnSelectItem();

/** Debounces `search` by 120 ms, like Planeward's composer. */
function useMentionResults(query: string) {
  const { search } = React.useContext(MentionContext);
  const [results, setResults] = React.useState<MentionCandidate[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!search) return;
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      search(query)
        .then((items) => {
          if (!cancelled) setResults(items);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, search]);

  return { results, loading };
}

export function MentionInputElement(
  props: PlateElementProps<TComboboxInputElement>
) {
  const { editor, element } = props;
  const [query, setQuery] = React.useState("");
  const { results, loading } = useMentionResults(query);

  return (
    <PlateElement {...props} as="span">
      <InlineCombobox
        value={query}
        element={element}
        setValue={setQuery}
        showTrigger={false}
        trigger="@"
        // The server already matched the query.
        filter={false}
      >
        <span className="bg-muted ring-ring inline-block rounded-sm px-0.5 align-baseline text-sm focus-within:ring-2">
          @<InlineComboboxInput />
        </span>

        <InlineComboboxContent className="my-1.5 min-w-56">
          <p className="text-muted-foreground px-2 pt-1.5 pb-1 text-[0.6875rem] font-semibold tracking-wide uppercase">
            Members
          </p>
          <InlineComboboxEmpty>
            {loading ? "Searching…" : "No members found"}
          </InlineComboboxEmpty>

          <InlineComboboxGroup>
            {results.map((member) => (
              <InlineComboboxItem
                key={member.id}
                value={member.id}
                onClick={() =>
                  onSelectItem(
                    editor,
                    { key: member.id, text: member.name },
                    query
                  )
                }
                className="gap-2"
              >
                <Avatar className="size-5">
                  {member.avatar ? <AvatarImage src={member.avatar} /> : null}
                  <AvatarFallback className="text-[0.625rem] font-bold">
                    {member.name.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">{member.name}</span>
              </InlineComboboxItem>
            ))}
          </InlineComboboxGroup>
        </InlineComboboxContent>
      </InlineCombobox>

      {props.children}
    </PlateElement>
  );
}
