# Database architecture

## Implemented foundation

The PostgreSQL database now contains 16 models for school boundaries, academic years, identities and memberships, staff, teachers, students, guardians, classes, sections, subjects, teaching assignments, and enrollment history. See [database-models.md](./database-models.md) for the complete model reference and relationship diagram.

Every school-owned record carries a `schoolId`. Composite foreign keys make related records agree on that school in PostgreSQL, including guardian links, staff memberships, class/year sections, subject assignments, teacher assignments, and enrollments. Future server-side authorization must still verify the signed-in user’s active membership and the requested school on every read, write, export, and file request. Foreign keys are integrity controls, not authorization.

Calendar dates use PostgreSQL `DATE`; audit fields use `TIMESTAMPTZ(3)`. Keep date-only values as calendar dates at application boundaries. Historical academic years, sections, teacher assignments, guardian links, and enrollments use restrictive deletion; deactivate or close records instead of deleting history.

The initial migration’s date check and one-current-academic-year partial unique index remain in place. The core-model migration is additive and introduces no changes to existing School or AcademicYear rows.

## Identity and authentication boundary

`User` is the central identity; `SchoolMembership` scopes it to one school; `MembershipRole` stores one or more of the existing `ADMIN`, `TEACHER`, `STUDENT`, and `PARENT` role identifiers. A membership can carry a school-issued `schoolLoginId`, so students need no fabricated email address. No password, session, or authentication logic is stored here yet.

The current official Better Auth core schema requires a unique, non-null email on every Better Auth user. This project keeps `User.email` nullable to support students without email. Therefore the identity model is not directly compatible with Better Auth’s default user schema as-is. The authentication milestone must choose and verify a supported mapping or separate auth identity design for school-ID student sign-in before installing or wiring Better Auth. Do not synthesize email addresses or add password hashes to these school models.

## Implemented and planned scope

Implemented: relational foundation, school-scoped uniqueness and foreign keys, lifecycle/status fields, the full fictional development demonstration dataset, explicit seed and verification commands, and constraint plus relationship integration tests.

Planned: authentication integration, server-side authorization and audit logging, admissions interfaces, attendance, timetable, exams, fees, payroll, communications, and private document storage. See [authentication-design.md](./authentication-design.md) for the recommendation. No UI workflows for the new models are included in this milestone.

Future modules should use the existing tenant key pattern. Attendance should reference enrollment and session with matching school/year keys. Exams and marks should reference school-scoped section subjects and enrollments. Finance should use decimal or minor-unit amounts with currency, posted-history protection, and separate payroll access. Documents should store private object references, ownership and retention metadata; authorize downloads in a server-only data-access layer before issuing short-lived links.

## Server access and privacy

Follow the Next.js data-security guide: keep database access in server-only data-access code, derive identity and school from a verified session, query only the allowed school and records, and return narrow DTOs rather than Prisma rows. Scope cache behavior deliberately for private data. Guardian relationships do not grant access automatically; check `hasPortalAccess` and each required permission. An emergency-contact flag alone grants no record access. Salary, payroll, credentials, and private documents are outside this schema.

## References

- [Prisma ORM 7 partial indexes](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/indexes)
- [Prisma ORM 7 PostgreSQL CHECK constraints](https://www.prisma.io/docs/orm/v7/more/troubleshooting/check-constraints)
- [Better Auth database schema](https://better-auth.com/docs/concepts/database)
- [Better Auth OAuth email requirement](https://better-auth.com/docs/concepts/oauth)
# Authentication security extension

Account credentials and session versions belong to existing school memberships. Purpose-bound account security tokens carry composite references to the target and administrator in the same school. Tokens and audit events are not authorization by themselves: server operations revalidate the current session, membership, role and target school. Activation and reset are server-only services; interfaces and secure delivery remain planned. See [authentication-security.md](./authentication-security.md).
