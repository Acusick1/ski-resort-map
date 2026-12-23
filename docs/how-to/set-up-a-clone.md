# Set up a clone

You need [uv](https://docs.astral.sh/uv/), and Docker for the link-check hook. Install the pre-commit hooks from the repo root:

```sh
uvx pre-commit install
```

Optionally, install the [hook](../../.githooks/claim-issue.sh) that assigns an issue to you when you create its branch:

```sh
ln -s ../../.githooks/claim-issue.sh "$(git rev-parse --git-common-dir)/hooks/post-checkout"
```
