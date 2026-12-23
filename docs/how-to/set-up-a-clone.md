# Set up a clone

You need [uv](https://docs.astral.sh/uv/), Node in the version given by [`web/.nvmrc`](../../web/.nvmrc), and Docker for the link-check hook.

Install the pre-commit hooks from the repo root:

```sh
uvx pre-commit install
```

Optionally, install the hook that assigns an issue to you when you create a branch named `<number>-<slug>` or `issue-<number>-<slug>`. It needs the [GitHub CLI](https://cli.github.com), signed in.

```sh
ln -s ../../.githooks/claim-issue.sh "$(git rev-parse --git-common-dir)/hooks/post-checkout"
```

Check the pipeline from `pipeline/`:

```sh
uv run ty check
uv run pytest
```

Check the web app from `web/`:

```sh
npm ci
npx playwright install chromium
npm run check
npm test
npm run test:e2e
```
