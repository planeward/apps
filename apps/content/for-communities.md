# Add Content to your workspace

<!--
  Guide for the workspaces that install Content. Before sharing it:
  - replace every {{PLACEHOLDER}};
  - the diagrams use Mermaid, which GitHub renders; elsewhere, render them to images or remove them;
  - delete the "For the publisher" section at the end, and this comment.
-->

Content runs inside your Planeward workspace as a staff dashboard and, if you use Community, inside your community as a channel. Each Content channel shows one rich-text page: your editors write a draft, publish it when it's ready, and can bring back any of the last 50 published versions.

For how apps work in Planeward in general, see [Apps in your community](https://docs.planeward.com/docs/community/apps).

```mermaid
flowchart LR
  us["{{PUBLISHER_NAME}}"] -->|"install link"| you["You"]
  you -->|"install +<br/>permissions"| installed["Content<br/>installed"]
  installed -->|"add as<br/>channel"| channel["Content channel"]
  channel -->|"open"| members["Your members"]
  installed -.->|"open<br/>dashboard"| dashboard["Staff dashboard"]
```

## What you need

- A Planeward workspace. **Community** is only needed for the members' channel.
- The **Manage apps** permission in that workspace.

## Install

1. Open the install link: {{INSTALL_LINK}}
2. Check that the app is **Content** by **{{PUBLISHER_NAME}}**.
3. Pick the **Workspace** to install it in.
4. Content asks for no Planeward permissions. Select **Install Content**.

Staff open the dashboard from the workspace **Apps** page. It lists every Content channel with its status, and staff with **Edit channel pages** can edit, publish and restore any of them there.

## Add it to your community

1. In Planeward, go to **Community › Apps**.
2. Open the **⋯** menu on Content and select **Add as channel**.
3. Name the channel, pick a category and select **Add channel**.

Members who can see that category now see Content in the sidebar. Add one channel per page you want (rules, onboarding, resources, and so on).

## Who can do what

Everyone who can see a Content channel can read its published page. Content has two permissions of its own; set them after installing:

| Permission                   | Where you set it                                                                        | Default |
| ---------------------------- | --------------------------------------------------------------------------------------- | ------- |
| **Edit this channel's page** | The Content channel or its category: On, Unset or Off for @everyone, plans, staff roles | Off     |
| **Edit channel pages**       | Your workspace roles: on or off per role                                                | Off     |

- **Edit this channel's page** lets someone edit the draft, upload images, publish, discard the draft, and see and restore the page's history, right in the channel.
- **Edit channel pages** does the same for every channel from the staff dashboard. Staff without it can still read drafts and history there.

Admins don't get these automatically: turn them on for the staff roles that need them. When Content adds a permission, press **Refresh permissions** on the workspace **Apps** page to see it.

## Permissions we ask for

None. Content stores its pages itself and doesn't read or write anything else in your community.

## Your data

```mermaid
flowchart LR
  community["Your community<br/>on Planeward"]
  app["Content<br/>(run by {{PUBLISHER_NAME}})"]
  store[("Content storage<br/>{{HOSTING_AND_REGION}}")]
  community -->|"viewer's name, avatar,<br/>member or staff, channel"| app
  community -->|"channel name when<br/>it's added or removed"| app
  app --> store
```

- **What Planeward tells us when someone opens the app:** their display name, avatar, whether they're a member or staff, which channel they opened, and which of Content's permissions they have. We never receive passwords, and never receive email addresses from Planeward.
- **What we store:** each channel's page (the draft and up to 50 published versions), the images uploaded to it, and the name of whoever last saved or published it.
- **Who sees images:** members only get links to the images in the published page. Images that are only in a draft are visible to editors.
- **Where it's stored:** {{HOSTING_AND_REGION}}
- **When a channel is removed:** its page, history and images are deleted. Uninstalling removes every Content channel, so everything is deleted.
- **Privacy policy:** {{PRIVACY_POLICY_URL}}

## Remove it

Uninstall Content from the workspace **Apps** page. Its channels are removed, their pages and images are deleted, and its access ends right away.

## Help

{{SUPPORT_EMAIL_OR_URL}}

## For the publisher: Cloudflare setup

Do these in the Cloudflare dashboard before the first production deploy. The rest of the deploy (production Planeward app, build settings) is in `docs/deploying-to-cloudflare.md`.

1. **R2 bucket.** **R2 Object Storage › Create bucket**, name it `content-uploads`. Leave **Public access** off: images are served through short-lived signed links.
2. **R2 API token.** **R2 Object Storage › Manage API tokens › Create API token**:
   - Permissions: **Object Read & Write**.
   - Specify bucket(s): **Apply to specific buckets only**, `content-uploads`.
   - Copy the **Access Key ID** and **Secret Access Key** (shown once), and the S3 endpoint `https://<account-id>.r2.cloudflarestorage.com`.
   - Put the Access Key ID in `S3_ACCESS_KEY_ID` and the endpoint in `S3_ENDPOINT` under `vars` in `apps/content/wrangler.jsonc` (`S3_BUCKET` is `content-uploads`, `S3_REGION` is `auto`).
3. **Database.** Set up its Postgres on Dokploy, the tunnel route `content-db.planeward.com` and Hyperdrive as in "Self-hosted Postgres through Hyperdrive" in `docs/deploying-to-cloudflare.md`. Put the Hyperdrive configuration's id in `apps/content/wrangler.jsonc`, replacing the placeholder.
4. **Workers Builds.** **Workers & Pages › Create › Import a repository**, pick the repo, and set:
   - Root directory: `apps/content`
   - Build command `pnpm build`; deploy command `pnpm cf:deploy` (run migrations through the tunnel, as in that guide); non-production deploy `pnpm cf:upload`
   - Build variables: `NODE_VERSION` = `24`, `SKIP_ENV_VALIDATION` = `1`
   - The Worker name must be `planeward-app-content`.
5. **Worker secrets.** After the first deploy, **Workers & Pages › planeward-app-content › Settings › Variables and Secrets**, add as **Secret**:
   - `PLANEWARD_APP_SECRET` and `PLANEWARD_WEBHOOK_SECRET`, from the production Planeward app
   - `S3_SECRET_ACCESS_KEY`, from the R2 API token

   Put the production app's id in `PLANEWARD_APP_ID` under `vars` in `wrangler.jsonc`.
