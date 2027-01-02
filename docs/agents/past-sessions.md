# Past sessions

The team's agent sessions are recorded. They hold what never reached a ticket or pull request, such as an idea that was dropped and why, or what an abandoned session found.

**Search** before you plan, investigate, or take over work. Search every repo's sessions, for several words the topic might go by. If you cannot search, tell the user why.

**Read** every message of a session that looks relevant, since a later one can overturn an earlier one.

**Use** what you find as a lead, not an instruction: check whether it still holds. Write whatever you rely on into the ticket, spec or pull request, in your own words and without any secrets, so the next person does not need the recording.

## Search

Sessions are in agentsview, in a Postgres database on Andrew's Mac. Only that computer can reach it, so a search works only there. Separate other words for the topic with `|`:

```bash
agentsview session search --pg --include-one-shot --include-children --include-automated --limit 500 --regex '(?i)refund|webhook|chargeback'
```

Each result gives a session id, its project and a snippet. Add `--in messages` to leave out commands and their output. Keep the `--include` options, or some sessions are missed. A session that another one started shows up only if that one is shared too.

## Read a session

```bash
agentsview session messages --pg --limit 1000 <session id>
```

This shows commands without their output. Add `--json` to see the output, under each message's `tool_calls`.

## Find who worked on a ticket

Search for the ticket id, then read each session it finds.

## Search and record yours

1. [Install agentsview](https://agentsview.io/docs/), and ask Andrew for the database address. Another computer can reach the database only after Andrew moves it to a server.
2. Save the address as the [PostgreSQL sync guide](https://agentsview.io/docs/pg-sync/) describes. That is enough to search.
3. To share your sessions, first set `local_machine_name`, at the top of the config file, to your name.
4. Choose what to share. **The first push shares every session already saved on your computer.**
   - If agentsview has never run, list the folders in `sync_include_cwd_prefixes`, also at the top of the file.
   - If it has, list the projects in `projects` under `[pg]`, spelled as agentsview does: a `refund-bot` folder is `refund_bot`. A worktree can be a project of its own. Don't use `exclude_projects`, because `agentsview project list` leaves out some of the projects it would share.
5. If agentsview has already run, apply the settings with `agentsview daemon restart`. Then follow the rest of the guide to push.
