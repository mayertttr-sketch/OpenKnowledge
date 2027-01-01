# Security

This preview is intended for local evaluation with synthetic data. The main branch receives fixes.

- Keep secrets out of Git. The setup script generates a private .env file. Use separate random credentials for every installation.
- Keep the database, API and uploads off the public network. Local HTTP uses COOKIE_SECURE=false. A remote deployment needs HTTPS, COOKIE_SECURE=true and APP_ORIGIN set to the exact external origin.
- Review authorization and attachment handling before storing confidential material. Back up the database and uploads together.

Use [GitHub private vulnerability reporting](https://github.com/mayertttr-sketch/OpenKnowledge/security/advisories/new) for security issues. Include the affected commit, expected behavior and a minimal example using dummy data. Do not post sensitive details in public issues.
