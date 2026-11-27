# Add Projects to your workspace

<!--
  Guide for the workspaces that install Projects. Before sharing it, replace
  every {{PLACEHOLDER}} (publisher, install link, hosting, retention, privacy
  policy, support) and delete this comment. The diagrams use Mermaid, which
  GitHub renders; elsewhere, render them to images or remove them.
-->

Projects runs inside your Planeward workspace as a staff dashboard and, if you use Community, inside your community as a channel. Each member gets their own project boards for goals, launches or client work: a Kanban board, a list view and a **My tasks** page with what's overdue, due today and due this week. Boards are private. A member can share a project with coaches, and staff then see it read-only from the dashboard.

For how apps work in Planeward in general, see [Apps in your community](https://docs.planeward.com/docs/community/apps).

```mermaid
flowchart LR
  us["{{PUBLISHER_NAME}}"] -->|"install link"| you["You"]
  you -->|"install"| installed["Projects<br/>installed"]
  installed -->|"add as<br/>channel"| channel["Projects channel"]
  channel -->|"open"| members["Your members"]
  installed -.->|"open<br/>dashboard"| dashboard["Staff dashboard"]
```

## What you need

- A Planeward workspace. **Community** is only needed for the members' channel.
- The **Manage apps** permission in that workspace.

## Install

1. Open the install link: {{INSTALL_LINK}}
2. Check that the app is **Projects** by **{{PUBLISHER_NAME}}**.
3. Pick the **Workspace** to install it in.
4. Select **Install Projects**. It asks for no Planeward permissions (see below).

Staff open the dashboard from the workspace **Apps** page.

## Add it to your community

1. In Planeward, go to **Community › Apps**.
2. Open the **⋯** menu on Projects and select **Add as channel**.
3. Name the channel, pick a category and select **Add channel**.

Members who can see that category now see Projects in the sidebar. Boards belong to the member, not the channel: a member sees the same projects in every Projects channel.

## What members can do

- Create up to 50 active projects, each with a name, description and color, and up to 500 tasks.
- Shape each board's columns: projects start with **To do**, **Doing** and **Done**, and members can add, rename, recolor, reorder and delete columns (up to 12). Each column has a type, To do, In progress or Done, like Planeward's own project statuses. Tasks in a Done-type column count as done.
- Move tasks between columns by dragging, with the keyboard, or from a task's menu.
- Give tasks a description, a priority (None, Low, Medium, High or Urgent) and a due date, and see them in a list sorted by due date.
- See overdue tasks and tasks due today or in the next 7 days across all their projects in **My tasks**. Dates follow UTC.
- Rename, recolor, archive or delete a project, and switch **Share with coaches** on or off.

## Who can do what

Projects has its own permissions. Set them after installing:

| Permission               | Where you set it                                                                         | Default |
| ------------------------ | ---------------------------------------------------------------------------------------- | ------- |
| **Use project boards**   | The Projects channel or its category: On, Unset or Off for @everyone, plans, staff roles | On      |
| **View shared projects** | Your workspace roles: on or off per role                                                 | Off     |

- **Use project boards** lets a member create and change their own projects and tasks. Without it, they can still open the boards they already have, read-only.
- **View shared projects** lets staff see, read-only, the projects members shared with coaches. Nobody on your team can see a project its owner hasn't shared, and staff can't change members' boards.

Admins don't get these automatically: turn **View shared projects** on for the staff roles that coach members. When Projects adds a permission, press **Refresh permissions** on the workspace **Apps** page to see it.

## Permissions we ask for

None. Projects keeps boards in its own storage and doesn't read or post anything in your community.

## Your data

```mermaid
flowchart LR
  community["Your community<br/>on Planeward"]
  app["Projects<br/>(run by {{PUBLISHER_NAME}})"]
  store[("Projects storage<br/>{{HOSTING_AND_REGION}}")]
  community -->|"viewer's name, avatar,<br/>member or staff, channel"| app
  app --> store
```

- **What Planeward tells us when someone opens the app:** their display name, avatar, whether they're a member or staff, which channel they opened, and which of Projects' permissions they have. We never receive passwords, and never receive email addresses from Planeward.
- **What we store:** each member's projects, board columns and tasks (names, titles, descriptions, priorities, due dates and which column each task is in), and the owner's display name and avatar, kept so coaches can see who shared a project.
- **Where it's stored:** {{HOSTING_AND_REGION}}
- **When you remove a channel:** nothing is deleted. Boards aren't tied to a channel.
- **When you uninstall:** access ends right away. Boards are kept so a reinstall restores them; {{RETENTION_AFTER_UNINSTALL}} (for example: deleted on request).
- **Privacy policy:** {{PRIVACY_POLICY_URL}}

## Remove it

Uninstall Projects from the workspace **Apps** page. Its channels are removed and its access ends right away.

## Help

{{SUPPORT_EMAIL_OR_URL}}
