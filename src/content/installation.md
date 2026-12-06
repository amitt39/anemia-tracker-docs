# Installation & Local Setup

Local setup prepares the Anemia Tracker frontend, API, and PostgreSQL database for learning and local testing. Choose the guide for your platform and follow its steps in order.

- [Windows Setup](./installation-windows.md)
- [Linux & WSL Setup](./installation-linux.md)

## Important Notes

Both guides use the same [application revision](https://github.com/amitt39/anemia-tracker-app/tree/edd63cc61ac5890bb7d9d915ab0a8f8b83783302) and an isolated local database.

- Use Node.js 24 LTS (24.3.0 or later within 24.x). Node.js 22 LTS (22.13.0 or later within 22.x) is also supported by the pinned dependencies.
- Use a current patched PostgreSQL 17 release. The schema dump requires a `psql` client that recognizes `\restrict` and `\unrestrict`. PostgreSQL 17 added these commands in [17.6](https://www.postgresql.org/docs/17/release-17-6.html).
- Demo data is optional. Keep example passwords and mock OTP settings in local development.
