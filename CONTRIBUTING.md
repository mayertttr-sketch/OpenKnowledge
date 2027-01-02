# Contributing

Start with the [local setup](README.md#run-your-own-workspace). Report the steps to reproduce, expected result and actual result using synthetic data. Include your Node.js or Compose version.

Keep pull requests focused. Add a regression test for behavior changes and run the development checks in the README. For schema changes, add a new numbered SQL migration and document data recovery. Include a screenshot for visible changes with sample content only.

Never include credentials, database exports, real documents or personal information. See [SECURITY.md](SECURITY.md) for private reporting.

## First contribution

Try the [sample migration](README.md#try-a-migration-with-sample-data). To improve the importer, reproduce one formatting or nesting problem with synthetic HTML in `e2e/demo.spec.mjs`. Check the page tree and the downloaded Markdown. Run `npm run build:demo -w frontend` and `npx --no-install playwright test` after installing Chromium as described in the README.
