# Database setup

SchoolBrain uses PostgreSQL and Prisma ORM 7.10.1. Prisma generates a typed client from `prisma/schema.prisma` and stores database changes as reviewed SQL in `prisma/migrations`.

The project pins `prisma`, `@prisma/client`, and `@prisma/adapter-pg` to 7.10.1, along with `pg` 8.23.1 and `dotenv` 18.0.10. Prisma 7 remains maintained and uses the schema and migration workflow documented here. The reported Windows versions, Node 22.23.5 and 24.13.1, and the project's TypeScript 5.9 satisfy its requirements. See the [Prisma 7 system requirements](https://www.prisma.io/docs/orm/v7/reference/system-requirements) and [release status](https://www.prisma.io/docs/orm/release-status).

## Existing shared development database

This repository is connected to the shared Neon project on its `development` branch and the `neondb` database. Use the credentials for that development branch on both authorized development computers. Do not switch the local `.neon` pin or either local connection URL to the `production` branch. Keep each computer's `.env` local and ignored by Git; retrieve credentials through the approved secret-sharing method rather than copying them into source control or chat.

For a fresh local clone, install dependencies and set up that computer's own `.env` using the secure development connection details already issued for this project. `DATABASE_URL` is the pooled application connection and `DIRECT_URL` is the direct Prisma CLI connection. Keep the TLS options Neon supplies. Copy the nonsecret `NEON_BRANCH` and `NEON_BRANCH_ID` values from `.env.example`. The ignored `.neon` CLI pin is local-only; create `.neon` with the project's organization ID, project ID, and branch name using the Neon CLI, or use this project pin:

```json
{
  "orgId": "org-cold-feather-13429037",
  "projectId": "misty-cherry-14811193",
  "branch": "development"
}
```

Run `npm run db:check` before database work.

The following project-creation instructions are only for a separately authorized replacement development database. They are not needed for this shared project:

1. Create your own account at the [Neon Console](https://console.neon.tech/) and select the Free plan.
2. Choose **New Project**. Name it `schoolbrain-dev`, leave PostgreSQL enabled, and choose a supported PostgreSQL major such as 17 if available. Use the closest available region to both development PCs, since those machines run the local application. For example, consider Singapore if it is offered and gives low latency from your network. Confirm the organization is on the Free plan before creating the project. See [Neon project setup](https://neon.com/faqs/create-new-neon-project).
3. Open **Connect** in the project. Select the development project's branch, database, and role. Turn **Connection pooling** on and copy the URL for `DATABASE_URL`. The pooled hostname contains `-pooler`.
4. Keep the same branch and database selected. Turn **Connection pooling** off and copy the direct URL for `DIRECT_URL`. Keep the TLS options supplied by Neon. See [Neon connection pooling](https://neon.com/docs/connect/connection-pooling).
5. Open the repository's ignored `.env` in your editor. If it is missing, run `Copy-Item .env.example .env` in PowerShell first. Paste the corresponding URLs between the quotes in the following lines, and keep the other settings already in your file.

   ```dotenv
   DATABASE_URL=""
   DIRECT_URL=""
   ```

6. Run `npm ci` and then `npm run db:check` from the repository root. The check runs `SELECT 1` against each URL, reports the result by variable name, and closes its connections. It does not print URLs or database errors. A successful check confirms reachability. Check the Neon Console to confirm both URLs name the intended development database before applying migrations.
7. On the office PC, use the same Git branch and follow the same local setup. Retrieve the two URLs securely from Neon or a password manager, then enter them in that clone's own ignored `.env`. Run `npm ci` and `npm run db:check` there too. Keep the URLs out of Git, chat, screenshots, and shared logs.

Use synthetic data only. Next.js loads local environment files for the application. The Prisma CLI and the check script load the root `.env` explicitly. Keep shell variables or other environment files from overriding the intended settings. Use a restricted application role and a separate migration role before handling sensitive data.

## Commands

| Command                                         | Purpose                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| `npm run db:generate`                           | Generate the ignored TypeScript client. The project runs this after a full `npm ci`. |
| `npm run db:validate`                           | Validate the schema locally.                                                         |
| `npm run db:format`                             | Format the Prisma schema.                                                            |
| `npm run db:check`                              | Test the pooled and direct connections without writing data.                         |
| `npm run db:migrate -- --name descriptive_name` | Create and apply a development migration on an isolated development database.        |
| `npm run db:deploy`                             | Apply pending, reviewed migrations from Git to the configured database.              |
| `npm run db:studio`                             | Open the local Prisma Studio UI for the direct connection.                           |
| `npm run db:seed`                               | Explicitly seed the fixed synthetic development school and academic years.           |
| `npm run db:verify`                             | Read and verify the expected development records without writing.                    |
| `npm run db:test`                               | Run database constraint tests in rolled-back transactions.                           |

Formatting, validation, and generation work without URLs. Use a full dependency install on development and build machines because the Prisma CLI is a development dependency.

## Seed and verify synthetic development data

Seeding creates the fixed fictional `SchoolBrain Model School` (`SBMS-001`) and its three academic years so developers have predictable records to inspect and build against. Contact information is synthetic and uses example.com. Dates are built in UTC and stored in PostgreSQL `DATE` columns, so they do not shift with a computer's timezone.

First confirm the local Neon pin is `development` and run the connection check. Then run the explicit seed and read-only verification commands:

```powershell
npm run db:check
npm run db:seed
npm run db:verify
```

The seed checks the Neon project pin, branch name and ID, database name, and known development endpoint before opening a transaction. It stops if the school code or name belongs to conflicting data, if a seeded year has different details, or if another current year is already present. Existing matching records are left as-is. Missing expected records are inserted transactionally. Unique school codes, school-scoped year names, and the database's one-current-year index make repeated runs safe; the database date check and foreign key enforce valid relationships. The seed does not delete or update records.

Run database constraint tests with `npm run db:test`. They create random isolated records inside individual transactions and roll each transaction back, including expected constraint failures. The tests do not delete the seeded school or existing records.

Seeds remain a manual development action. They are not part of install, client generation, application startup, migration deployment, or production deployment. A development seed must never run against production: the script refuses a connection unless the configured branch and database identity match this project's verified development target. Keep separate credentials on each computer, verify both connect to the same development branch, and never put database URLs in Git. Both computers can then share development records without synchronizing local `.env` files through Git.

## Inspect records in Prisma Studio

Run `npm run db:studio` from the repository root. Studio uses the direct `DIRECT_URL` configured for Prisma CLI tools and opens a local browser UI. Inspect the `School` and `AcademicYear` tables, then stop the foreground process with `Ctrl+C` when finished. Studio can edit records, so use it only with the verified development database.

## Apply and develop migrations

For a new, empty SchoolBrain development database, verify the target in Neon and run `npm run db:deploy` once to apply the included initial migration. The second PC connects to the same database, so it can use the resulting schema as soon as it has the matching code. Use `npm run db:studio` to inspect the tables, then close Studio when finished. Studio can edit records and should be used only with development data.

Make schema changes from one PC at a time. Pull the latest Git changes first and author migrations against an isolated disposable development branch. Use `npm run db:migrate -- --name descriptive_name --create-only` when the generated SQL needs review or customization. Review the SQL before applying it, regenerate the client after schema changes, then commit the schema and migration together. On the shared development database, apply the reviewed migration with `npm run db:deploy`. Avoid editing applied migrations. If Prisma reports drift or asks to reset, stop and inspect the database and Git migration history first. See [Prisma migrate dev](https://www.prisma.io/docs/cli/v7/migrate/dev).

## Troubleshooting and backups

- For a missing URL, check the root `.env`, variable spelling, and shell overrides. For a connection failure, check the Neon branch, selected database and role, network, and TLS options.
- If Prisma cannot create its shadow database for `db:migrate`, use an isolated development database with the necessary permissions or configure a separate disposable shadow database via Prisma Config. Never use the shared development database itself as the shadow database.
- If generated types are missing, run `npm run db:generate`. The generated files are excluded from Git.
- Before consequential schema changes, make and verify a restore point or use a direct connection for a PostgreSQL dump. Keep dumps outside Git and access restricted. Restore only to a separate database when verifying backups.
- Future Azure PostgreSQL hosting can use the same schema and TCP driver. Rehearse a dump and restore, check the PostgreSQL major and migration history, and configure private connectivity and validated TLS before switching endpoints. See [Azure PostgreSQL TLS guidance](https://learn.microsoft.com/azure/postgresql/security/security-tls-how-to-connect).

## Outstanding dependency audit findings

At this checkpoint, `npm audit` reports four high findings and one low finding. The high findings include Prisma's transitive `effect` 3.20.0 and `mysql2` 3.24.4 dependencies; npm proposes Prisma 8.0.1 as the full fix, which is a major upgrade. The available patched transitive versions are `effect` 3.22.1 and `mysql2` 3.25.0, but Prisma 7.10.1 pins its dependency versions. `mysql2` is for MySQL tooling; this application uses PostgreSQL through `pg`. The low finding is in `esbuild` and npm reports a nonbreaking fix. Recheck the audit before a dedicated dependency remediation change. Do not force a Prisma major upgrade as part of database setup.
