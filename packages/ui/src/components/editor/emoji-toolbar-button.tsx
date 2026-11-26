"use client";

import * as React from "react";

import type { Emoji } from "@emoji-mart/data";
import { useEmojiDropdownMenuState } from "@platejs/emoji/react";
import { SearchIcon, SmileIcon, XIcon } from "lucide-react";

import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/popover";
import { cn } from "@repo/ui/lib/utils";

import { ToolbarButton } from "./toolbar";

export function EmojiToolbarButton() {
  const { emojiPickerState, isOpen, setIsOpen } = useEmojiDropdownMenuState();
  const {
    clearSearch,
    emojiLibrary,
    hasFound,
    i18n,
    isSearching,
    onSelectEmoji,
    searchResult,
    searchValue,
    setSearch,
  } = emojiPickerState;

  const emojis = React.useMemo(() => {
    if (isSearching) {
      return searchResult;
    }

    const section = emojiLibrary.getGrid().section("people");
    return section
      .getRows()
      .flatMap((row) =>
        row.elements.map((emojiId) => emojiLibrary.getEmoji(emojiId))
      )
      .slice(0, 64);
  }, [emojiLibrary, isSearching, searchResult]);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={
          <ToolbarButton pressed={isOpen} tooltip="Emoji">
            <SmileIcon className="size-4" />
          </ToolbarButton>
        }
      />

      <PopoverContent align="start" className="w-80 gap-2 p-2">
        <div className="relative">
          <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            value={searchValue}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={i18n.search}
            aria-label="Search emoji"
            autoComplete="off"
            className="h-9 pl-8"
          />
          {searchValue ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="absolute top-1/2 right-0.5 size-8 -translate-y-1/2"
              onClick={clearSearch}
              aria-label={i18n.clear}
            >
              <XIcon className="size-4" />
            </Button>
          ) : null}
        </div>

        {isSearching && !hasFound ? (
          <p className="text-muted-foreground px-1 py-6 text-center text-sm">
            {i18n.searchNoResultsTitle}
          </p>
        ) : (
          <div className="grid max-h-52 grid-cols-8 gap-0.5 overflow-y-auto">
            {emojis.map((emoji: Emoji) => (
              <button
                key={emoji.id}
                type="button"
                className={cn(
                  "hover:bg-muted flex size-9 cursor-pointer items-center justify-center rounded-md border-none bg-transparent text-xl"
                )}
                aria-label={emoji.name}
                onClick={() => onSelectEmoji(emoji)}
              >
                {emoji.skins[0].native}
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
