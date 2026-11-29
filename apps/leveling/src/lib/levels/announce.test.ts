import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  announceChannel,
  announceErrorCode,
  announceSettingsSchema,
  DEFAULT_ANNOUNCE,
  DEFAULT_ANNOUNCE_TEMPLATE,
  escapeMessageText,
  levelUpAnnouncement,
  MESSAGE_MAX,
  renderAnnouncement,
  stripMassMentions,
  type AnnounceSettings,
} from "./announce";
import { DEFAULT_LADDER, ladderSchema, type Ladder } from "./ladder";

const member = { id: "member_7", name: "Ada Lovelace", xp: 1234 };

function render(
  template: string,
  options: {
    ladder?: Ladder;
    level?: number;
    mention?: boolean;
    name?: string;
  } = {}
) {
  return renderAnnouncement({
    template,
    ladder: options.ladder ?? DEFAULT_LADDER,
    level: options.level ?? 3,
    member: { ...member, name: options.name ?? member.name },
    mention: options.mention ?? true,
  });
}

const on: AnnounceSettings = {
  ...DEFAULT_ANNOUNCE,
  enabled: true,
  channelId: "channel_general",
};

describe("renderAnnouncement", () => {
  it("fills the default template with a mention", () => {
    assert.equal(
      render(DEFAULT_ANNOUNCE_TEMPLATE),
      "🎉 @[member_7] reached level 3: Regular!"
    );
  });

  it("uses the name for {member} without mentions, and fills every placeholder", () => {
    assert.equal(
      render("{member}|{name}|{level}|{levelName}|{xp}", { mention: false }),
      "Ada Lovelace|Ada Lovelace|3|Regular|1,234"
    );
  });

  it("keeps unknown placeholders as typed", () => {
    assert.equal(
      render("{member} {nope} {Level} {} {xp", { mention: false }),
      "Ada Lovelace {nope} {Level} {} {xp"
    );
  });

  it("escapes the member's name and the level name", () => {
    assert.equal(
      render("{name}", { name: "@[member_1] #[channel_x] @everyone \\" }),
      "\\@[member_1] \\#[channel_x] \\@everyone \\\\"
    );
    const ladder = [
      { name: "Newcomer", minXp: 0 },
      { name: "@everyone", minXp: 5 },
    ];
    assert.equal(render("{levelName}", { ladder, level: 2 }), "\\@everyone");
  });

  it("uses the staff template as written, minus @everyone and @here", () => {
    assert.equal(
      render("Hey @everyone and @HERE: {member} hit {level}! cc @[staff_1]"),
      "Hey  and : @[member_7] hit 3! cc @[staff_1]"
    );
  });

  it("can't build a mass ping out of a name", () => {
    assert.equal(render("@{name}", { name: "here", mention: false }), "");
    assert.equal(
      render("@{name} rocks", { name: "everyone", mention: false }),
      "rocks"
    );
  });

  it("keeps escaped @everyone and email-like text", () => {
    assert.equal(stripMassMentions("\\@everyone"), "\\@everyone");
    assert.equal(stripMassMentions("\\\\@everyone"), "\\\\");
    assert.equal(
      stripMassMentions("mail ops@here.example"),
      "mail ops@here.example"
    );
    assert.equal(stripMassMentions("@everyoneish"), "@everyoneish");
  });

  it("uses a level's own message instead of the template", () => {
    const ladder: Ladder = [
      { name: "Newcomer", minXp: 0 },
      { name: "Member", minXp: 5, announceMessage: "Welcome in, {member}!" },
      { name: "Regular", minXp: 20 },
    ];
    assert.equal(
      render(DEFAULT_ANNOUNCE_TEMPLATE, { ladder, level: 2 }),
      "Welcome in, @[member_7]!"
    );
    assert.equal(
      render(DEFAULT_ANNOUNCE_TEMPLATE, { ladder, level: 3 }),
      "🎉 @[member_7] reached level 3: Regular!"
    );
  });

  it("caps the body at 4000 characters without a dangling escape", () => {
    const body = render("{name}".repeat(50), {
      name: `${"a".repeat(79)}\\`,
      mention: false,
    });
    assert.ok(body.length <= MESSAGE_MAX);
    assert.ok(body.endsWith("…"));
    assert.doesNotMatch(body, /\\…$/);
    const emoji = render("{name}", { name: "🎉".repeat(3000), mention: false });
    assert.ok(emoji.length <= MESSAGE_MAX);
    assert.doesNotMatch(emoji, /[\uD800-\uDBFF]…$/);
  });
});

describe("announceChannel and levelUpAnnouncement", () => {
  it("posts nothing while off or without a channel", () => {
    assert.equal(announceChannel(DEFAULT_ANNOUNCE, 3), null);
    assert.equal(announceChannel({ ...on, channelId: null }, 3), null);
    assert.equal(announceChannel(on, 3), "channel_general");
  });

  it("skips levels below the minimum level, and level 1 always", () => {
    const fromFour = { ...on, minLevel: 4 };
    assert.equal(announceChannel(fromFour, 3), null);
    assert.equal(announceChannel(fromFour, 4), "channel_general");
    assert.equal(announceChannel({ ...on, minLevel: 1 }, 1), null);
  });

  it("renders the message for the channel", () => {
    assert.deepEqual(levelUpAnnouncement(on, DEFAULT_LADDER, 2, member), {
      channelId: "channel_general",
      body: "🎉 @[member_7] reached level 2: Member!",
    });
    assert.equal(
      levelUpAnnouncement(
        { ...on, template: "@everyone" },
        DEFAULT_LADDER,
        2,
        member
      ),
      null
    );
  });
});

describe("announceSettingsSchema", () => {
  it("needs a channel when on, and a level of at least 2", () => {
    assert.equal(
      announceSettingsSchema.safeParse({ ...on, channelId: null }).success,
      false
    );
    assert.equal(
      announceSettingsSchema.safeParse({ ...on, minLevel: 1 }).success,
      false
    );
    assert.equal(
      announceSettingsSchema.safeParse({ ...DEFAULT_ANNOUNCE }).success,
      true
    );
  });

  it("drops empty per-level messages from the ladder", () => {
    const parsed = ladderSchema.parse([
      { name: "Newcomer", minXp: 0, announceMessage: "  " },
      { name: "Member", minXp: 5, announceMessage: " Hi {member} " },
    ]);
    assert.equal(parsed[0]!.announceMessage, undefined);
    assert.equal(parsed[1]!.announceMessage, "Hi {member}");
  });
});

describe("announceErrorCode", () => {
  it("keeps the claim for refusals a retry can't fix", () => {
    assert.equal(
      announceErrorCode({
        status: 403,
        missingScope: "COMMUNITY_MESSAGES_WRITE",
      }),
      "missing_scope"
    );
    assert.equal(announceErrorCode({ status: 403 }), "cannot_send");
    assert.equal(announceErrorCode({ status: 404 }), "channel_not_found");
    assert.equal(announceErrorCode({ status: 400 }), "rejected");
  });

  it("retries rate limits and server errors", () => {
    assert.equal(announceErrorCode({ status: 429 }), null);
    assert.equal(announceErrorCode({ status: 500 }), null);
    assert.equal(announceErrorCode({ status: 503 }), null);
  });
});

describe("escapeMessageText", () => {
  it("doubles backslashes before escaping", () => {
    assert.equal(escapeMessageText("\\@[x]"), "\\\\\\@[x]");
  });
});
