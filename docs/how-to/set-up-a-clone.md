# Set up a clone

You need [uv](https://docs.astral.sh/uv/), Node in the version given by [`web/.nvmrc`](../../web/.nvmrc), and Docker for the link-check hook.

## Install the Git hooks

From the repo root, install the pre-commit hooks:

```sh
uvx pre-commit install
```

To have issues assigned to you when you create a branch for them, also install the [issue claim hook](../reference/checks-and-workflows.md#issue-claim-hook). It needs bash 4 or later, which macOS doesn't include, and the [GitHub CLI](https://cli.github.com) signed in.

```sh
ln -s ../../.githooks/claim-issue.sh "$(git rev-parse --git-common-dir)/hooks/post-checkout"
```

## Check the pipeline

From `pipeline/`:

```sh
uv run ty check
uv run pytest
```

## Check the web app

From `web/`, install the dependencies and the end-to-end tests' browser once:

```sh
npm ci
npx playwright install chromium
```

Then run the checks:

```sh
npm run check
npm test
npm run test:e2e
```

[Checks and workflows](../reference/checks-and-workflows.md) says what each one covers.
