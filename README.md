# OpenKnowledge

A free, self-hosted team wiki with a board for tracking drafts, reviews and published pages. Write a handbook, discuss a decision and take your work with you as Markdown. English and Russian interfaces. MIT licensed.

[Try the demo](https://mayertttr-sketch.github.io/OpenKnowledge/) · [Install locally](#run-your-own-workspace) · [Руководство на русском](docs/START-RU.md) · [Release notes](https://github.com/mayertttr-sketch/OpenKnowledge/releases)

![OpenKnowledge editor showing the sample team handbook](docs/handbook.png)

## Try a five-minute workflow

1. Open the **[sample studio](https://mayertttr-sketch.github.io/OpenKnowledge/)**. No account is required. Choose **Templates → Meeting notes**.
2. Rename the page and record a decision. Add a table or a comment, then wait for **Saved**.
3. Open **Board** and drag the page to **In review** or use its status menu.
4. Open the page again. Use **Version history** to restore an earlier revision or **Export Markdown** to save a local copy.

The public demo stores changes in this browser's local storage. A copied URL points to a page ID and cannot transfer your own edits to another browser. **Reset demo** clears local sample content and favorites. Use fictional material only. Demo storage is limited by your browser and keeps up to 100 recent revisions across pages.

**Help test the preview.** We welcome feedback from people migrating a wiki or documenting a small project. [Open an issue](https://github.com/mayertttr-sketch/OpenKnowledge/issues/new) with the workflow you tried, the result you expected and the first place you got stuck. Use synthetic examples and remove private information.

![Board organized by publication status](docs/board.png)

## Run your own workspace

Install Git, Docker Compose v2, OpenSSL and a POSIX shell. On Windows, use WSL.

```sh
git clone https://github.com/mayertttr-sketch/OpenKnowledge.git
cd OpenKnowledge
sh scripts/init-env.sh
docker compose up --build -d
```

Open [localhost:8080](http://localhost:8080) and sign in with the generated `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`. The backend applies migrations on startup. Editing the environment file later does not reset an existing password.

- Click **+** beside the space selector. Enter a name such as *Handbook* and a unique key such as `GUIDES` (2–20 uppercase letters, digits, underscores or hyphens).
- Click **+** beside **Pages** to add a root page. Hover over a page to add a child. Press **Ctrl/Cmd + K** to search and **Ctrl/Cmd + S** to save.
- In **Members**, enter an existing email and choose a role. A system administrator can expand **Create a new account** and supply a name and a unique initial password. Deliver it privately. Ask the user to select **Change password** on first login. There is no email delivery service.
- Readers can comment, editors can write and upload, and space administrators can manage membership. System administrators have access to every space. Page status is a workflow label. Drafts are visible to space members.
- Mention a member in a comment with `@name@example.org`. Use the paperclip for attachments. Concurrent edits are checked on save. If another version won, export your edits before reloading and merging manually.

Stop with `docker compose down`. Named volumes retain PostgreSQL data and uploads. Back up both before upgrades. See [security guidance](SECURITY.md) before exposing any service outside localhost.

## Move content

### Try a migration with sample data

1. Download [sample-space.zip](docs/sample-space.zip) using **Download raw file** on GitHub. Keep the ZIP intact.
2. Open the [demo](https://mayertttr-sketch.github.io/OpenKnowledge/), choose **Import from Confluence** and select the archive. Confirm three pages.
3. In the sidebar, expand **Sample workspace → Team guide → Release decision**. Collapse **Team guide** to check that the decision is nested inside it.
4. Open **Release decision** and choose **Export Markdown**. Check for bold text and a table row containing *Preview* and *Ready*.

[Share your migration result](https://github.com/mayertttr-sketch/OpenKnowledge/issues/new?template=migration.yml) using fictional content only.

### Import and export limits

**Import from Confluence** accepts UTF-8 HTML files or a ZIP of an HTML space export. Choose a destination space, select the files and confirm the page count. A new page is created for each HTML file, including an index if present. Matching breadcrumb filenames determine parent links. Check the warning before confirming if missing parents or cycles would move pages to the top level. Check the result in a new space before a larger migration.

Limits are 100 pages, 1.5 MB per HTML file and 12 MiB total HTML. Compressed inputs are limited to 12 MiB per file. Duplicate basenames are rejected. Imports are incremental. If interrupted, check the created pages before retrying. Images, attachments, macros, user permissions, page history and internal link targets do not migrate. XML exports are unsupported.

**Export Markdown** downloads the open page, including unsaved edits. Tables become pipe tables. Comments, attachments, permissions and revision history stay in the workspace.

## Development

Use Node.js 24 and npm from the repository root.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
npm run build
npm audit
npm run build:demo -w frontend
npx playwright install chromium --only-shell
npx playwright test
```

To serve the demo locally, run `python3 -m http.server 8081 --bind 127.0.0.1 --directory frontend/demo`. Chromium tests write screenshots to `previews/`. On a **disposable** Compose installation, `node --env-file=.env scripts/smoke.mjs` creates test accounts and content and exercises access changes, session invalidation and edit conflicts.

[GitHub Actions](https://github.com/mayertttr-sketch/OpenKnowledge/actions) checks pull requests and pushes to main. See [contributing](CONTRIBUTING.md) and [architecture](docs/ARCHITECTURE.md).

## Scope

This preview focuses on documents and a page-status board. It does not provide simultaneous character-level editing, relational databases, formulas, enterprise SSO or a complete Confluence migration. Please evaluate with sample data before adopting it.

[MIT license](LICENSE)
