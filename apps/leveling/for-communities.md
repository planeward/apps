# Add Leveling to your workspace

<!--
  Guide for the workspaces that install Leveling. Before sharing it:
  - replace every {{PLACEHOLDER}} (publisher, install link, hosting, retention, privacy policy, support);
  - the diagrams use Mermaid, which GitHub renders; elsewhere, render them to images or remove them;
  - delete this comment.
-->

Leveling runs inside your Planeward workspace as a staff dashboard and, if you use Community, inside your community as a channel. Members earn XP for taking part (posting, getting reactions, finishing lessons and courses, attending events) and climb a level ladder you control. Each level is a badge on their profile.

For how apps work in Planeward in general, see [Apps in your community](https://docs.planeward.com/docs/community/apps).

```mermaid
flowchart LR
  us["{{PUBLISHER_NAME}}"] -->|"install link"| you["You"]
  you -->|"install +<br/>permissions"| installed["Leveling<br/>installed"]
  installed -->|"add as<br/>channel"| channel["Leveling channel"]
  channel -->|"open"| members["Your members"]
  installed -.->|"open<br/>dashboard"| dashboard["Staff dashboard"]
```

## What you need

- A Planeward workspace with **Community**. Levels come from community activity.
- The **Manage apps** permission in that workspace.

## Install

1. Open the install link: {{INSTALL_LINK}}
2. Check that the app is **Leveling** by **{{PUBLISHER_NAME}}**.
3. Pick the **Workspace** to install it in.
4. Review the permissions (see below) and select **Install Leveling**.

Staff open the dashboard from the workspace **Apps** page.

## Add it to your community

1. In Planeward, go to **Community › Apps**.
2. Open the **⋯** menu on Leveling and select **Add as channel**.
3. Name the channel, pick a category and select **Add channel**.

Members who can see that category now see Leveling in the sidebar: their level, how to earn XP, the ladder and a leaderboard (all-time and last 30 days). Levels are community-wide, so every Leveling channel shows the same thing.

## How levels work

- **XP.** By default: 1 XP per message, 1 XP to the author for each reaction their message gets from another member, 5 per lesson, 25 per course, 10 per event attended (5 for leaving early). Message and reaction XP is capped at 50 a day (UTC). Change all of these on the dashboard.
- **Taking XP back.** Deleting a message removes its XP and the XP of the reactions it got. Removing a reaction, or a cancelled registration, takes that XP back too.
- **Levels.** The default ladder has 9 levels, from Newcomer (0 XP) to Legend (33,015 XP). Rename, add or remove levels (up to 20) on the dashboard. Saving re-checks every member's badge, quietly.
- **Badges.** Each level is a badge, and a member holds one at a time: the one for their current level.
- **Notifications.** A member is told once when they reach a new level. Dropping a level (after a staff adjustment or a ladder change) is silent, and reaching a level again isn't announced twice.
- **Level-up messages.** Optionally, Leveling also posts a message in a chat channel when a member reaches a new level, at the same moment as their notification and only once per level. It's off until you turn it on (see [Level-up messages in chat](#level-up-messages-in-chat)).
- **Lapsed members.** When a membership is revoked or suspended, the member's level badge is removed and they leave the leaderboard. Their XP is kept. When the membership is granted or resumed again, the badge comes back without a new notification.
- **Staff adjustments.** Staff with **Adjust XP** can give or take XP with a reason, which the member sees in their recent XP.
- Staff and app messages and reactions don't earn XP.

## Level-up messages in chat

On the dashboard, **Level-up messages** posts a message as Leveling in a text channel of your choice whenever a member reaches a new level, for example "🎉 @Alex reached level 3: Regular!".

- **What triggers one.** Only a real level-up, once per level. Dropping a level, coming back after a lapse, re-syncing after a ladder edit and staff taking XP away never post. Levels below **From level** (level 2 by default) level up quietly.
- **The message.** Write your own with the placeholders `{member}`, `{name}`, `{level}`, `{levelName}` and `{xp}`, or give a level its own message in the ladder. `@everyone` and `@here` are removed, so a level-up never pings the whole community. The preview shows the result, and **Send test message** posts it (with your name, without a mention) so you can check the channel.
- **Mentions.** With **Mention the member** on, `{member}` mentions them, which also notifies them and counts toward Leveling's hourly notification allowance. Off, it's just their name.
- **Set up the channel.** Leveling posts with the rights of `@everyone`. In the channel's permissions, `@everyone` must be able to **view** the channel and **send messages** in it. A private channel can't be picked; in a read-only channel (such as announcements) the post is refused. If a message can't be posted, the dashboard shows why and how to fix it.

## Who can do what

Leveling has its own permissions. Set them after installing:

| Permission        | Where you set it                         | Default |
| ----------------- | ---------------------------------------- | ------- |
| **Manage levels** | Your workspace roles: on or off per role | Off     |
| **Adjust XP**     | Your workspace roles: on or off per role | Off     |

**Manage levels** covers the ladder, the XP rules, level-up messages and re-syncing badges. Any staff member can open the dashboard and see levels and members; members need no permission to see their own level and the leaderboard.

Admins don't get these automatically: turn them on for the staff roles that need them. When Leveling adds a permission, press **Refresh permissions** on the workspace **Apps** page to see it.

## Permissions we ask for

| Permission                                        | Why Leveling needs it                                                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Community — read members**                      | To hide revoked or suspended members and bring them back, to show members' names on the leaderboard, and to list members on the dashboard.                                |
| **Community — read public channels and messages** | To give XP for messages and reactions in channels everyone can see, and take it back when they're deleted or removed. We store who wrote each message, not what it says.  |
| **Courses — read**                                | To give XP when a member completes a lesson or a course.                                                                                                                  |
| **Events — read**                                 | To give XP when a member attends an event.                                                                                                                                |
| **Community — send messages**                     | To post level-up messages in the channel you pick, if you turn them on. Leveling posts nothing else.                                                                      |
| **Community — manage and award badges**           | To create one badge per level and keep each member's level badge up to date.                                                                                              |
| **Community — send notifications**                | To tell a member when they reach a new level. Leveling sends in-app and push notifications titled with its name. Members can switch them off, and they never go by email. |

You can untick a permission when installing. Without a read permission, that activity simply earns no XP. Without badges, levels still work in the app but don't show on profiles. Without notifications, level-ups are silent. Without sending messages, level-up messages can't be posted.

## Your data

```mermaid
flowchart LR
  community["Your community<br/>on Planeward"]
  app["Leveling<br/>(run by {{PUBLISHER_NAME}})"]
  store[("Leveling storage<br/>{{HOSTING_AND_REGION}}")]
  community -->|"viewer's name, avatar,<br/>member or staff, channel"| app
  community -.->|"member list, no emails<br/>(if you allow it)"| app
  community -.->|"message, reaction, course and<br/>event activity (if you allow it)"| app
  app -.->|"level badges on member profiles<br/>(if you allow it)"| community
  app --> store
```

- **What Planeward tells us when someone opens the app:** their display name, avatar, whether they're a member or staff, which channel they opened, and which of Leveling's permissions they have. We never receive passwords, and never receive email addresses from Planeward.
- **What we store:** for each member with XP, their display name, XP total, level badge and whether their membership is active; an XP ledger (what earned XP, how much and when, and staff adjustments with their reason and who made them); for each message, its id, channel and author, but not its text; your ladder and XP rules; your level-up message settings (channel, message, and why the last one couldn't be posted, if it couldn't).
- **Where it's stored:** {{HOSTING_AND_REGION}}
- **When you uninstall:** {{RETENTION_AFTER_UNINSTALL}} Level badges are hidden by Planeward as soon as the app is uninstalled.
- **Privacy policy:** {{PRIVACY_POLICY_URL}}

## Remove it

Uninstall Leveling from the workspace **Apps** page. Its channels are removed and its access ends right away. Level badges stop showing on profiles.

## Help

{{SUPPORT_EMAIL_OR_URL}}
