# SchoolBrain AI

SchoolBrain AI is a school management application for administrators, teachers, students, and parents. School records often live in separate spreadsheets, files, and conversations. The project aims to bring those records into one system so staff can maintain them consistently and families can see the information they are authorized to access.

## Current status

The project provides a public, responsive homepage with four informational portal cards, reusable UI components, and a PostgreSQL database foundation using Prisma. The initial migration is applied to the shared Neon development database, and fixed synthetic school data is available through an explicit seed command. The portals, authentication, dashboards, school workflows, AI, and WhatsApp integration are planned.

## Planned portals

| Role                      | Intended access                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| Principal / Administrator | Manage school records, staff, documents, classes, attendance, exams, fees, and payroll.      |
| Teacher                   | Manage assigned classes, attendance, homework, submissions, marks, and parent communication. |
| Student                   | View personal attendance, assignments, timetables, and results.                              |
| Parent                    | View attendance, assignments, results, fee records, and notices for linked children.         |

## Technology and architecture

The foundation uses Next.js 16 App Router, React 19, TypeScript 5, Tailwind CSS 4, shadcn/ui, Base UI, Lucide, and locally bundled Inter. React Hook Form, Zod, TanStack Table, and Recharts are available for future forms, validation, tables, and charts.

The planned architecture is a modular monolith with one shared PostgreSQL database, feature-based modules, and centralized authentication. Server-side authorization will check school membership, role, and access to each record. PostgreSQL hosting for shared development, Prisma for schema and migrations, Better Auth for identity and sessions, and Azure services for future hosting are planned.

## Local development

Use Git, Node.js 24, and npm 11 to match the Phase 1 development toolchain. Run these commands in PowerShell:

```powershell
git clone https://github.com/xloopfazal-spec/schoolbrain-system.git
cd schoolbrain-system
npm ci
Copy-Item .env.example .env
npm run dev
```

Copy the environment template only on first setup. Open [http://localhost:3000](http://localhost:3000). The database and authentication placeholders can stay empty during Phase 1.

| Command                | Purpose                                 |
| ---------------------- | --------------------------------------- |
| `npm run dev`          | Start the development server.           |
| `npm run lint`         | Run ESLint.                             |
| `npm run typecheck`    | Check TypeScript without emitting code. |
| `npm run format`       | Format project files with Prettier.     |
| `npm run format:check` | Check formatting without editing files. |
| `npm run build`        | Create the production build.            |
| `npm run start`        | Serve the completed production build.   |

For a production preview, run `npm run build` followed by `npm run start`. Install dependencies with `npm ci` before building so the Tailwind loader and the shadcn stylesheets are available.

## Repository structure

```text
public/             Public static assets
src/app/            App Router layout, homepage, and global styles
src/components/ui/ Reusable UI primitives
src/config/         Site settings, role definitions, and constants
src/hooks/          Shared client hooks
src/lib/            Shared formatting and class name utilities
```

## Working from home and the office

Keep a Git clone on each computer and use the same Node.js and npm versions. Before starting work, check `git status` and update the branch with `git pull --ff-only`. Use a feature branch for changes. Commit and push your work to that branch before switching computers, then pull it on the other machine. Run `npm ci` after the lockfile changes. Each clone has its own ignored environment file.

Keep secrets in the local environment or a deployment secret store. Treat `NEXT_PUBLIC_` settings as public. Keep private documents, database dumps, and production records out of Git and out of `public/`. Use synthetic data during development.

## Database documentation

- [Database setup](docs/database-setup.md)
- [Database architecture](docs/database-architecture.md)

## Roadmap

1. Phase 1 completed the application foundation and documented the shared development workflow.
2. Completed the PostgreSQL and Prisma foundation, initial migration, and synthetic development seed data.
3. Add Better Auth and enforce role and record access on the server.
4. Build portal layouts and school workflows for enrollment, attendance, academics, fees, payroll, and documents.
5. Evaluate Azure hosting, optional integrations, and AI in later phases.
