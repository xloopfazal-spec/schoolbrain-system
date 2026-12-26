# Development demonstration data

The explicit `npm run db:seed` command creates deterministic fictional relational records for `SchoolBrain Model School` (`SBMS-001`). It writes to the verified Neon development branch only. It never runs during install, generation, app startup, migration deployment, or production deployment. Demo people are not working login accounts; no password, password hash, session, token, or auth credential is seeded.

## Seeded records

| Data | Expected seeded count | Notes |
| --- | ---: | --- |
| Principal user, membership, role | 1 | `Ahmed Raza`, `ADM-001`, `ADMIN` |
| Teacher users, memberships, roles | 12 | `TCH-001` through `TCH-012`; each has a Staff and Teacher profile |
| Non-teaching Staff | 5 | Accountant, receptionist, librarian, office administrator, maintenance assistant; no automatic teacher membership |
| Student users, memberships, roles | 120 | `STU-001` through `STU-120`; personal email remains null |
| Guardian users, memberships, roles | 100 | `PAR-001` through `PAR-100`; fictional `example.com` addresses |
| Classes | 6 | Grades 5 to 10 |
| Sections | 36 total | 12 in each of the three academic years; 12 in current 2026-2027 |
| Subjects | 10 | English, Urdu, Mathematics, General Science, Computer Science, Islamic Studies, Pakistan Studies, Physics, Chemistry, Biology |
| Current section-subject offerings | 84 | Grades 5-8 receive six demo subjects; Grades 9-10 receive nine |
| Current teacher assignments | 84 | Every current offering has one active teacher; teachers cover multiple offerings |
| Current active enrollments | 120 | Ten students in each current section, roll numbers 1-10 |
| Historical enrollments | 27 | 20 prior-year completions, two older-year records, and five transferred rows |
| Guardian links | 140 | 120 primary links and 20 secondary links |

Primary guardian coverage has 80 guardians linked as one child’s primary guardian and 20 guardians linked as two children’s primary guardian. The 20 additional secondary links are separate legal/other links. Since some secondary links belong to guardians who also have a primary child, total-link guardian counts differ from the primary distribution; verification reports both.

## Representative examples

- Principal membership: `ADM-001` with role `ADMIN` (Principal / Administrator).
- Teacher membership: `TCH-001` with role `TEACHER`; fictional qualification and English specialization; assigned across current sections.
- Student: `STU-001`, admission number `SBMS-2026-001`, no personal email, one primary guardian, and a current enrollment in Grade 5-A.
- Sibling household: `PAR-081` is the primary guardian for two Grade 9-A students. Their active enrollments include current class details.
- A restricted primary guardian link has portal and academic access disabled. Separate secondary examples have academic access, financial permission, notification permission, or emergency-contact status without portal access.
- Five Grade 7-A students have a transferred Grade 7-B row earlier in 2026-2027 and a separate active Grade 7-A row. Prior-year rows remain historical.

All person names are fictional combinations. Phone numbers use an invalid `+92-000-...` example pattern; emails use the reserved `example.com` domain. No real children's or staff contact details are used.

## Safe seed and verification sequence

Before the first write, check project/branch metadata using the authenticated Neon CLI and confirm the connection pair:

```powershell
neon branches list --project-id misty-cherry-14811193
neon postgres computes list --project-id misty-cherry-14811193 --branch br-damp-lab-bij6wsth
neon databases list --project-id misty-cherry-14811193 --branch br-damp-lab-bij6wsth
npm run db:check
```

The script then checks the local `.neon` project and branch, nonsecret branch markers, database name, and the known endpoint host for both `DATABASE_URL` and `DIRECT_URL`. `db:check` performs only `SELECT 1`. Keep URLs and credentials in each computer’s ignored local `.env`. The current development branch is shared between authorized development computers; seed from one computer at a time.

```powershell
npm run db:seed
npm run db:seed
npm run db:verify
npm run db:test
```

The seed uses deterministic UUIDs, bulk inserts with `skipDuplicates`, and verifies every deterministic row’s expected fields. A unique natural-key conflict that belongs to another record fails the stage instead of changing that record. Each seed stage is a short transaction. Re-running fills only missing expected records and leaves unrelated rows and existing School/AcademicYear records unchanged.

`npm run db:verify` is full demonstration verification. `npm run db:verify -- --foundation` checks only the original School and three AcademicYears. `npm run db:test` runs rolled-back constraint tests plus read-oriented relationship tests; its one synthetic unlinked student is rolled back inside its test transaction.

## Authorization boundary

The data is for development examples only. Membership roles and guardian permission fields do not themselves implement authentication or authorization. Future server queries must derive the active school and user from a verified session and check role, membership status, student/teacher/guardian relationship, and each requested permission. Emergency-contact status alone never grants access. See [authentication-design.md](./authentication-design.md).
