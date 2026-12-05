# Contributing

## Setup

This repo runs on Bun (the CI uses Bun for tests). Node 22 or newer is listed in `package.json`.

    bun install

## Test

    bun test

## Run locally

    bun scripts/dev.mjs

This starts a preview with fake bindings and synthetic numbers at http://localhost:8815/dev-login. Set `PORT` to use another port. Stop it with Ctrl+C when you are done.

## Deploy

Deployment steps are in the README under "Deploy". Do not deploy from a local checkout unless you have been asked to.

## Pull requests

- Add or update a test with every behaviour change.
- Keep commits small, with a short imperative subject and a line on why.
- The GEL checks run on every PR. A failing check blocks the merge.
