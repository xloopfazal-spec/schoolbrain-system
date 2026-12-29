# Core database models

This milestone implements 16 Prisma models. PostgreSQL enums represent finite status and role values; they are types, not additional models. Payroll, attendance, authentication sessions, timetables, academic results, APIs, and CRUD screens are not implemented.

The deterministic development dataset is described in [development-data.md](./development-data.md). It provides real related records for development without creating passwords or working login credentials.

## Model reference

| Model | Purpose and important fields | Relationships and integrity |
| --- | --- | --- |
| `School` | Tenant boundary; unique code, contact/location, timezone, currency, active state | Owns all school records. Deletion is restricted by dependent records. |
| `AcademicYear` | School calendar name, start/end dates, current flag | Unique name per school, end after start, at most one current year per school. Existing records and initial constraints are preserved. |
| `User` | Central identity: display name, optional unique email, verification flag, image reference, account status and timestamps | Has memberships at multiple schools. `email` is optional for school-ID learners; see authentication note below. |
| `SchoolMembership` | User’s school association, optional `schoolLoginId`, lifecycle status | Unique `(schoolId,userId)` and `(schoolId,schoolLoginId)`; carries many membership roles. |
| `MembershipRole` | One existing `ADMIN`, `TEACHER`, `STUDENT`, or `PARENT` role on a membership | Unique membership/role pair; composite FK prevents assigning a role through another school. `ADMIN` is the Principal / Administrator role. |
| `Staff` | Employee code, name, contact/address, birth/joining dates, employment type, department, designation, status and private image reference | Employee code unique per school. Login membership is optional. No payroll fields. |
| `Teacher` | Teaching qualification, specialization, experience and teaching start date | One-to-one with Staff by a unique school/staff key. Teacher access is not automatically granted by creating Staff. |
| `Student` | Admission number, name, optional birth date/gender/contact, admission date, image reference and status | Admission number unique per school. Membership is optional; current placement comes from Enrollment history. |
| `Guardian` | Guardian identity/contact, occupation/address, emergency contact and active state | Optional school membership; can link to multiple students. |
| `StudentGuardian` | Student/guardian relationship, primary/emergency flags and portal/notification/academic/financial permissions | Unique student/guardian link; school-scoped FKs; one primary link per student. All portal and data permissions default false. |
| `SchoolClass` | School grade name/code, display order and active state | Name and code unique per school; historical sections retain their class reference. |
| `Section` | Class offering in a specific academic year; name, optional positive capacity, room label and active state | Unique name per school/class/year; class and academic year must belong to the same school. |
| `Subject` | School subject name/code, description and active state | Name and code unique per school. |
| `SectionSubject` | Subject offered in one section; optional positive weekly periods and required/elective flag | Unique school/section/subject tuple; all referenced records share a school. |
| `TeacherAssignment` | Teacher-to-section-subject assignment with start/end dates and active/ended/cancelled status | School-scoped FKs, valid date range, unique active teacher/subject-section pair; ended assignments remain as history. |
| `Enrollment` | Student placement in a section/year with roll number, dates and active/completed/transferred/withdrawn status | Section must match school and academic year. Partial unique indexes allow one active enrollment per student/year and one active roll number per section. Old transfer rows remain. |

## Entity relationship diagram

```mermaid
erDiagram
    School ||--o{ AcademicYear : schedules
    User ||--o{ SchoolMembership : joins
    School ||--o{ SchoolMembership : scopes
    SchoolMembership ||--o{ MembershipRole : grants
    SchoolMembership o|--o| Staff : links
    SchoolMembership o|--o| Student : links
    SchoolMembership o|--o| Guardian : links
    School ||--o{ Staff : employs
    Staff ||--o| Teacher : specializes
    School ||--o{ Student : admits
    School ||--o{ Guardian : registers
    Student ||--o{ StudentGuardian : linked_to
    Guardian ||--o{ StudentGuardian : linked_to
    School ||--o{ SchoolClass : defines
    SchoolClass ||--o{ Section : groups
    AcademicYear ||--o{ Section : offers
    School ||--o{ Subject : defines
    Section ||--o{ SectionSubject : teaches
    Subject ||--o{ SectionSubject : offered_as
    Teacher ||--o{ TeacherAssignment : assigned
    SectionSubject ||--o{ TeacherAssignment : staffed
    Student ||--o{ Enrollment : has_history
    Section ||--o{ Enrollment : receives
    AcademicYear ||--o{ Enrollment : tracks
```

## School isolation and constraints

Every school-owned row has a UUID `schoolId`. Relations that connect two school-owned records use composite foreign keys containing `schoolId`; this means a student in one school cannot be linked to a guardian, section, membership, subject, teacher, class, or year in another school even if an application check is missed.

Unique keys cover school/user memberships, school login IDs, role assignments, employee/admission/class/subject codes, sections, subject offerings, and school-scoped references. PostgreSQL partial unique indexes enforce one primary guardian per student, one current year per school, one active assignment per teacher/subject offering, one active enrollment per student/year, and one active roll number per section. Check constraints enforce positive capacities/weekly periods, nonnegative teacher experience, and valid date ranges. Important parents and historical rows use restrictive deletion.

All birth, admission, joining, enrollment, assignment and academic-year values use calendar dates. Audit timestamps use time-zone-aware PostgreSQL timestamps. Profile image fields are private storage references only, not binary content or public links.

## Identity and Better Auth

`User` follows Better Auth’s common field vocabulary (`id`, `name`, `email`, `emailVerified`, `image`, `createdAt`, `updatedAt`) and uses UUID IDs, but the email is nullable. The current official Better Auth core schema requires a unique, non-null email for every auth user, so this model cannot be connected to its default user schema unchanged. School-issued login IDs live on school membership and are unique within a school. The authentication phase must validate an explicit supported mapping or separate auth identity model for students without email; it must not fabricate email addresses. Password hashing, accounts, sessions, verification records and middleware are not part of this migration.

The four persisted membership role values match `src/config/roles.ts`; there is no separate role catalog. A user may hold multiple roles in one membership and may join multiple schools. An employee without a `TEACHER` membership role does not get teacher portal access merely because a Teacher profile exists.

See [authentication-design.md](./authentication-design.md) for the proposed future authentication mechanism and the Better Auth email compatibility issue.

## Business assumptions and later modules

- A section is attached to one class and one academic year; section names may repeat across years.
- Enrollment history is append-oriented. A transfer closes/marks the previous row and creates a new row; it does not overwrite the old placement.
- A guardian’s relationship and emergency-contact status are independent from credentials. Portal access and each sensitive permission are explicit and default to denied.
- Teacher assignments support multiple teachers per offering and historical assignment rows; timetable scheduling and substitute workflows are later modules.
- Role and membership rows do not implement authorization. Future server code must validate active membership, role, school scope, relationship/assignment and requested operation on every request.
- Attendance and marks should reference the relevant enrollment/section offering. Fees and payroll require a separate finance design; salary is deliberately absent here.
- Documents should use private external storage references, ownership constraints, retention rules and server-authorized downloads.

## Migration

The additive migration is `20261226000000_add_core_school_management_models`. It leaves `20261224000000_init_school_foundation` unchanged and does not update or delete the seeded school or academic years.
# Account security additions

`AuthCredential` is unique per school membership and stores an Argon2id hash, active status and session version. `LoginRateLimit` stores atomic counters keyed by HMAC, without raw account or network identifiers. `AccountSecurityToken` stores a unique token hash, purpose, expiry, consumption and revocation timestamps; composite foreign keys bind the target and issuer to the same school. `AuthAuditLog` records minimal event identifiers, membership IDs, outcome and time, and is available only to trusted server-side code. Audit identifiers are retained as historical references and do not cascade on deletion. See [authentication-security.md](./authentication-security.md) for workflow and retention limitations.
