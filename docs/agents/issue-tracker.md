# Issue tracker: Linear

Issues and specs live in Linear, team `OPT`. Use the Linear tools you have for every operation. Code, pull requests and CI are on GitHub.

This repo's issues are the ones in the project "Ski resort map". Search only there, and create issues in it.

## Conventions

- **Id**: `OPT-12`. `Closes OPT-12` in a pull request body links it to the issue and closes the issue on merge.
- **Create**: in the team.
- **Read**: the issue with its description, labels, assignee, relations and sub-issues, and every comment. Comments may need a separate call.
- **Who can write**: every member of the workspace.
- **Labels**: the triage roles are issue labels. Changing one keeps the issue's other labels.
- **Status**: set "In Progress" when you claim an issue. Linear's GitHub integration moves it from there as the pull request moves.
- **Parent**: the native sub-issue relation.
- **Blocking**: the native "blocked by" relation. A blocker is open until its status is completed or canceled.
- **Close**: comment, then set a completed status, or canceled for `wontfix`.

**PRs as a request surface: no.**

## Working an issue

The `backlog` skill has its own way to claim an issue and name its branch. Otherwise:

1. Confirm the issue is unassigned. If it is assigned and you are not resuming your own stopped work, stop and ask: another session may hold it, since sessions share one Linear account.
2. Assign it to yourself and set "In Progress", then create the branch or worktree as `<id>-<slug>`, such as `opt-12-snow-filter`.
3. Open a draft PR whose body contains `Closes <id>` as soon as the branch has its first commit.
4. Once the work is complete and an agent that did not write it has reviewed the diff and its findings are fixed, mark the PR ready: `gh pr ready <pr>`.

If you stop before finishing, comment the reason on the issue and keep the assignment, so the issue shows who stopped and why. Unassign only when the issue is free for anyone to take.

## Wayfinding operations

The map is an issue labelled `wayfinder:map`. Its tickets are sub-issues labelled `wayfinder:<type>`.

- **Frontier**: the map's open sub-issues with no assignee and no open blocker, in order.
- **Claim**: assign the issue to yourself.
- **Resolve**: comment the answer, close the issue, then add a link under the map's `## Decisions so far`.

## Old tickets

Issues closed before the move to Linear are still in GitHub Issues, and read there with `gh issue view <number>`. A bare `#12` in code, commits or a spec is a GitHub number.
