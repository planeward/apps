import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  announcementBody,
  escapeMessageText,
  MESSAGE_MAX,
  type AnnouncedPoll,
} from "./announce";

const NOW = new Date("2026-11-27T12:00:00.000Z");

const poll: AnnouncedPoll = {
  question: "Where should we meet?",
  options: ["Online", "In person"],
  multiple: false,
  maxChoices: null,
  closesAt: null,
  channelName: "polls",
};

describe("escapeMessageText", () => {
  it("escapes mentions, channel links and @everyone", () => {
    assert.equal(escapeMessageText("hi @[cm_1]"), "hi \\@[cm_1]");
    assert.equal(escapeMessageText("see #[chan_2]"), "see \\#[chan_2]");
    assert.equal(escapeMessageText("@everyone look"), "\\@everyone look");
    assert.equal(escapeMessageText("@EVERYONE"), "\\@EVERYONE");
  });

  it("doubles backslashes so a user's own can't undo the escape", () => {
    assert.equal(escapeMessageText("\\#[chan_2]"), "\\\\\\#[chan_2]");
  });

  it("leaves plain text alone", () => {
    assert.equal(escapeMessageText("Pizza @ noon #1"), "Pizza @ noon #1");
  });
});

describe("announcementBody", () => {
  it("lists the question and options and names the channel", () => {
    assert.equal(
      announcementBody(poll, { now: NOW }),
      [
        "**Poll: Where should we meet?**",
        "",
        "- Online",
        "- In person",
        "",
        "Pick one in the #polls channel.",
      ].join("\n")
    );
  });

  it("starts with the intro and states the pick rule", () => {
    const body = announcementBody(
      { ...poll, multiple: true, maxChoices: 2, channelName: null },
      { intro: " Help us plan! ", now: NOW }
    );
    assert.ok(body.startsWith("Help us plan!\n\n**Poll:"));
    assert.ok(body.endsWith("Pick up to 2 in the Polls channel."));
    assert.ok(
      announcementBody({ ...poll, multiple: true }, { now: NOW }).includes(
        "Pick any in"
      )
    );
  });

  it("mentions a future closing time only", () => {
    const body = announcementBody(
      { ...poll, closesAt: new Date("2026-11-28T09:30:00.000Z") },
      { now: NOW }
    );
    assert.match(body, /before Sat, 28 Nov 2026 09:30 UTC\.$/);
    const past = announcementBody(
      { ...poll, closesAt: new Date("2026-11-26T09:30:00.000Z") },
      { now: NOW }
    );
    assert.doesNotMatch(past, /before/);
  });

  it("escapes every piece of user text", () => {
    const body = announcementBody(
      {
        ...poll,
        question: "@everyone vote",
        options: ["@[cm_1]", "#[chan_9]"],
        channelName: "#[chan_8]",
      },
      { intro: "@[cm_2]", now: NOW }
    );
    assert.equal(/(^|[^\\])@everyone/.test(body), false);
    assert.equal(/(^|[^\\])@\[/.test(body), false);
    assert.equal(/(^|[^\\])#\[/.test(body), false);
  });

  it("never exceeds the message limit", () => {
    const body = announcementBody(
      {
        ...poll,
        question: "q".repeat(3000),
        options: Array.from({ length: 10 }, () => "@[".repeat(200)),
      },
      { intro: "x".repeat(500), now: NOW }
    );
    assert.ok(body.length <= MESSAGE_MAX);
  });
});
