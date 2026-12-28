# Issue tracker: Linear

Tickets live in Linear: workspace [`optogo`](https://linear.app/optogo), team `OPT`, project [Ski resort map](https://linear.app/optogo/project/ski-resort-map-70a8cd4d8485). Use the Linear MCP server for tickets and `gh` for pull requests. Refer to a ticket by its identifier, such as `OPT-14`.

Before the first write in a conversation, check that the connected workspace is `optogo`. If the Linear tools are missing or show another workspace, stop and say so.

The specs that tickets call "the parent" are still GitHub issues: [#1](https://github.com/Acusick1/ski-resort-map/issues/1) and [#68](https://github.com/Acusick1/ski-resort-map/issues/68). Read them with `gh issue view <number>`.

## Conventions

Most Linear tools take UUIDs, not identifiers. `RetrieveEntities` accepts an identifier and returns the UUID.

- **Create an issue**: `CreateIssue` with team `OPT` and the project above. Search with `ListIssues` first, to avoid a duplicate.
- **Read an issue**: `RetrieveEntities`, selecting `description`, `statusType`, `assignee`, `labels`, `relations`, `parentIssue`, `subIssues` and `comments`. The default selection leaves out the description and comments.
- **List issues**: `ListIssues` with the project view, filtered by status or label. Follow `page.hasMore`.
- **Make an issue a sub-issue of a parent**: `parent` on `CreateIssue` or `UpdateIssue`.
- **Blocking**: an `isBlockedBy` relation. A ticket is unblocked when every blocker's status type is `completed` or `canceled`.
- **Comment on an issue**: `PostComment`. Change your own comment in place with `EditComment`.
- **Apply / remove labels**: `UpdateIssue`, with `add` and `remove` entries in `labels`.
- **Close**: comment the reason, then set the status to `Done`, or `Canceled` if it won't be done.

## Pull requests as a triage surface

**PRs as a request surface: no.** External PRs are not triaged as feature requests.

## When a skill says "publish to the issue tracker"

Create a Linear issue in the project above.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Agent work

- **Open**: the status type is neither `completed` nor `canceled`.
- **Find ready work**: `Todo` tickets labelled `ready-for-agent`, unassigned, unblocked and without sub-issues, lowest number first.
- **Read for the gate**: **Read an issue**.
- **Assignee check**: free if unassigned, yours if assigned to you.
- **Branch**: `agent/<identifier>`, such as `agent/OPT-14`.
- **Linked PRs**: `gh pr list --state all --head agent/<identifier>`.
- **PR link line**: `Fixes <identifier>`, on the first line of the PR body.
- **Claim**: call the Skill tool with `backlog` to work the ticket. Its git claim is what stops two agents taking one.
- **In progress**: assign the ticket to yourself and set its status to `In Progress`.
- **Park**: comment, remove `ready-for-agent` and add `needs-info`. Keep the assignee and status, so the ticket shows who stopped and where.
- **Unpark**: remove `needs-info` and add `ready-for-agent`.
- **Done**: set the status to `Done`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a parent issue with **child** issues as tickets.

- **Map**: an issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body.
- **Child ticket**: a sub-issue of the map, labelled `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`).
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: the map's **Open** sub-issues with no assignee and no open blocker, in map order. The first wins.
- **Claim**: assign the ticket to yourself, the session's first write.
- **Resolve**: comment the answer, set the status to `Done`, then add a context pointer (gist + link) to the map's Decisions-so-far.
