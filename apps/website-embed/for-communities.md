# Add Website Embed to your workspace

<!--
  Before sharing: replace {{INSTALL_LINK}}, {{PUBLISHER_NAME}}, {{HOSTING_AND_REGION}},
  {{RETENTION_AFTER_UNINSTALL}}, {{PRIVACY_POLICY_URL}} and {{SUPPORT_EMAIL_OR_URL}},
  then delete this comment.
-->

Website Embed runs inside your Planeward workspace as a staff dashboard and inside your community as a channel. Each Website Embed channel shows one website you pick, either inside the channel or as a launch card that opens it in a new tab, and can hand each member an access code from a pool you upload. You add one channel per tool, so members never need a separate Planeward app for each one.

For how apps work in Planeward in general, see [Apps in your community](https://docs.planeward.com/docs/community/apps).

```mermaid
flowchart LR
  us["{{PUBLISHER_NAME}}"] -->|"install link"| you["You"]
  you -->|"install +<br/>permissions"| installed["Website Embed<br/>installed"]
  installed -->|"add as<br/>channel"| channel["Website Embed channel"]
  channel -->|"open"| members["Your members"]
  installed -.->|"open<br/>dashboard"| dashboard["Staff dashboard"]
```

## What you need

- A Planeward workspace with **Community**. The site and codes live in community channels.
- The **Manage apps** permission in that workspace.

## Install

1. Open the install link: {{INSTALL_LINK}}
2. Check that the app is **Website Embed** by **{{PUBLISHER_NAME}}**.
3. Pick the **Workspace** to install it in.
4. Review the permissions (see below) and select **Install Website Embed**.

Staff open the dashboard from the workspace **Apps** page.

## Add it to your community

1. In Planeward, go to **Community › Apps**.
2. Open the **⋯** menu on Website Embed and select **Add as channel**.
3. Name the channel, pick a category and select **Add channel**.
4. Open the dashboard, pick the channel, and set its site. Staff with **Set up the channel's site** can also do this from the channel itself.

Add another channel for each tool you want to show.

## Embed or Launch card

- **Embed** shows the site inside the channel, with an **Open in new tab** link above it. Many sites refuse to be shown inside another site. When you save a URL, Website Embed checks the site's headers and tells you if it can't be embedded. Sites that need a login often fail inside a frame too, because browsers block their cookies there.
- **Launch card** shows a title, a description, the member's access code and an **Open** button that opens the site in a new tab. Use it for sites that can't be embedded. claude.ai artifacts are always launch cards, because claude.ai only lets its own pages frame it.

## Access codes

Turn on **Hand out access codes** for a channel, then import codes on the dashboard: paste them one per line, or load a CSV with a `code` column. Each member gets one code when they select **Get my access code**, and always sees the same code after that.

- **Website Embed only hands codes out. It never checks them.** The tool you link to decides whether a code works. Load a separate batch of codes that the tool accepts, not codes it has already handed out another way. For example, if your AI Script Room workflow emails codes to buyers, give this pool its own batch.
- **Refunds and cancellations:** a member whose membership is suspended or revoked no longer sees their code, and the dashboard marks it **Lapsed**. The code isn't turned off automatically, and it shows again if the membership comes back. To end someone's access, turn the code off in the tool's own code system. You can also **Turn off** the code here so the member sees that it has been turned off.
- **Low pool warning:** the dashboard and the channel (for staff) warn you when the unclaimed codes drop to the number you set (10 by default).
- On the dashboard you can also **Assign** a code to a member, **Release** a claimed code back to the pool, **Restore** a turned-off code, and **Delete** an unclaimed code. Codes are masked in the dashboard table.

Members don't share their email addresses with apps, so codes can't be claimed by email. Members claim them in the channel.

## Who can do what

Website Embed has its own permissions. Set them after installing:

| Permission                    | Where you set it                                                                              | Default |
| ----------------------------- | --------------------------------------------------------------------------------------------- | ------- |
| **Claim an access code**      | The Website Embed channel or its category: On, Unset or Off for @everyone, plans, staff roles | On      |
| **Set up the channel's site** | The Website Embed channel or its category (staff only, for setting up from the channel)       | Off     |
| **Manage embedded sites**     | Your workspace roles: on or off per role                                                      | Off     |
| **Manage access codes**       | Your workspace roles: on or off per role                                                      | Off     |

To give codes only to buyers of one plan, set **Claim an access code** to Off for @everyone and On for that plan. Members without it see "Your plan doesn't include an access code". A member who already holds a code keeps seeing it.

Admins don't get these automatically: turn them on for the staff roles that need them. When Website Embed adds a permission, press **Refresh permissions** on the workspace **Apps** page to see it.

## Permissions we ask for

| Permission                   | Why Website Embed needs it                                                                                                                                |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Community — read members** | To hide a member's code when their membership is suspended or revoked (and show it again when it comes back), and to find members when you assign a code. |

You can untick it when installing. Without it, codes stay visible after a membership lapses, and you can't assign codes from the dashboard.

## Your data

```mermaid
flowchart LR
  community["Your community<br/>on Planeward"]
  app["Website Embed<br/>(run by {{PUBLISHER_NAME}})"]
  store[("Website Embed storage<br/>{{HOSTING_AND_REGION}}")]
  site["The site you embed"]
  community -->|"viewer's name, avatar,<br/>member or staff, channel"| app
  community -.->|"member list and membership<br/>status, no emails (if you allow it)"| app
  app --> store
  app -.->|"framing check: one request<br/>for headers when you save a URL"| site
```

- **What Planeward tells us when someone opens the app:** their display name, avatar, whether they're a member or staff, which channel they opened, and which of Website Embed's permissions they have. We never receive passwords, and never receive email addresses from Planeward.
- **What we store:** each channel's site settings; the access codes you import, with who claimed or was assigned each one (member id and display name) and when; each member's latest membership status; and a log of webhook deliveries.
- **What the embedded site sees:** members' browsers load it directly. Website Embed doesn't pass member names or codes to it; members paste their code into it themselves.
- **When you remove a channel:** its site settings and all its codes are deleted.
- **Where it's stored:** {{HOSTING_AND_REGION}}
- **When you uninstall:** every channel is removed, so its settings and codes are deleted. {{RETENTION_AFTER_UNINSTALL}}
- **Privacy policy:** {{PRIVACY_POLICY_URL}}

## Remove it

Uninstall Website Embed from the workspace **Apps** page. Its channels are removed and its access ends right away. Codes members already copied keep working in the tool until you turn them off there.

## Help

{{SUPPORT_EMAIL_OR_URL}}
