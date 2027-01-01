# OpenKnowledge

A self-hosted team wiki built with React, TipTap, Express and PostgreSQL. Organize a handbook into spaces and nested pages, discuss changes in comments, and recover previous versions.

**Early preview · Russian interface · MIT**
Use sample data while evaluating the project. Account administration and some navigation controls are incomplete. Concurrent edits use version checks, without character-level merging.

## Try it locally

You need Git, Docker Compose v2, a POSIX shell and OpenSSL.

```sh
git clone https://github.com/mayertttr-sketch/OpenKnowledge.git
cd OpenKnowledge
sh scripts/init-env.sh
docker compose up --build -d
```

Open [localhost:8080](http://localhost:8080). Sign in with the generated `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`. The backend applies migrations and creates the first administrator on startup. Changing the password in the file later does not reset an existing account.

1. Click **+** next to **Пространство**. Enter a name such as *Handbook* and the key `GUIDES`.
2. Create a page, enter some text and wait for **Сохранено** (saved).
3. Reopen the page to verify the text persisted.

To stop, run `docker compose down`. Named volumes retain the database and attachments. Keep the default HTTP configuration on localhost. Review [security guidance](SECURITY.md) before changing any network settings.

## Development

Use Node.js 24 and npm from the repository root.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
npm run build
npm audit
```

For a running, disposable local Compose instance, run
`node --env-file=.env scripts/smoke.mjs`. This checks anonymous access and sign-in, then creates a test space and page and reads the page back. It leaves the test content in the database.

| Directory | Contents |
| --- | --- |
| [frontend](frontend) | React editor, space navigation and API client |
| [backend](backend) | Express routes, permissions, sessions and PostgreSQL migrations |
| [scripts](scripts) | Local configuration and API smoke test |

See the [architecture notes in Russian](docs/ARCHITECTURE.md) and [contribution guide](CONTRIBUTING.md).

## Next milestones

- Test access rules across spaces with multiple user roles.
- Complete membership management and remove unfinished controls.
- Add English translations and keyboard navigation tests.

Released under the [MIT License](LICENSE).
