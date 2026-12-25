# Database architecture

## Implemented foundation

`School` is the tenant boundary. It stores a unique school code, optional contact information, configurable country, time zone, and currency, an active flag, and timestamps. Defaults are Pakistan, Asia/Karachi, and PKR.

Every `AcademicYear` belongs to a school. The unique key on `(schoolId, name)` also indexes the school foreign key for school-scoped lookups. Restrictive deletion protects a school with academic years. Academic years use PostgreSQL calendar dates and timestamps use time zone-aware PostgreSQL types. Convert calendar dates explicitly at application boundaries so time zone changes do not shift the displayed date.

The initial SQL migration adds `CHECK (endDate > startDate)` and a unique index on `schoolId` filtered to current years. These rules take effect when the migration is applied. Zero current years are allowed. To switch years, clear the old flag and set the new one in a transaction. Keep or deactivate historical records according to retention policy as downstream modules are added.

```mermaid
erDiagram
    SCHOOL ||--o{ ACADEMIC_YEAR : schedules
```

## Planned relationships

The entities in this diagram beyond School and AcademicYear are planned. Application modules will share a PostgreSQL database and keep their own server-side data access and business rules.

```mermaid
erDiagram
    USER ||--o{ SCHOOL_MEMBERSHIP : joins
    SCHOOL ||--o{ SCHOOL_MEMBERSHIP : defines
    SCHOOL ||--o{ ACADEMIC_YEAR : schedules
    ACADEMIC_YEAR ||--o{ SECTION : offers
    ACADEMIC_YEAR ||--o{ EXAM : schedules
    STUDENT ||--o{ ENROLLMENT : has_history
    SECTION ||--o{ ENROLLMENT : receives
    STUDENT ||--o{ STUDENT_GUARDIAN : has
    GUARDIAN ||--o{ STUDENT_GUARDIAN : links
    SECTION ||--o{ SECTION_SUBJECT : offers
    SUBJECT ||--o{ SECTION_SUBJECT : offered_as
    TEACHER ||--o{ TEACHER_ASSIGNMENT : teaches
    SECTION_SUBJECT ||--o{ TEACHER_ASSIGNMENT : staffed_by
    ENROLLMENT ||--o{ ATTENDANCE : recorded_for
    EXAM ||--o{ EXAM_SUBJECT : includes
    SECTION_SUBJECT ||--o{ EXAM_SUBJECT : tested_in
    EXAM_SUBJECT ||--o{ MARK : records
    ENROLLMENT ||--o{ MARK : earns
    STUDENT ||--o{ FEE_INVOICE : billed
    FEE_INVOICE ||--o{ PAYMENT_ALLOCATION : settled_by
    PAYMENT ||--o{ PAYMENT_ALLOCATION : applied_to
    SCHOOL ||--o{ DOCUMENT : controls
```

| Domain              | Planned records and rules                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and access | Users, authentication accounts, sessions, school memberships, roles and permissions, activation, password recovery, and audit logs. A membership scopes each role to a school. Better Auth will manage credentials and sessions in a later phase. Store password hashes through the library and keep credentials and tokens out of application logs.                                   |
| School management   | Terms, classes, academic-year sections, subjects, section subject assignments, teacher assignments, timetable periods, and school holidays. The teacher-assignment join lets a teacher cover several class sections and subjects.                                                                                                                                                      |
| People              | Teacher and staff profiles, students, guardians, student-guardian links, enrollments, emergency contacts, and admissions. A guardian may link to several children, and a student may link to several guardians. Enrollment rows preserve changes across academic years and section transfers.                                                                                          |
| Academics           | Attendance, homework and project assignments, submissions, exams, exam subjects, marks, grades, report cards, and student progress. Attendance must be unique per enrollment and session. Marks must be unique per exam subject and enrollment, with keys that enforce matching school and academic year. Grades and report cards retain the source marks and grading policy used.     |
| Finance             | Fee structures, invoices, payments, allocations, discounts, scholarships, receipts, expenses, salaries, payroll runs, and salary payments. Use PostgreSQL Decimal with explicit precision and a currency code, or integer minor units. Record reversals and adjustments as new transactions and protect posted history from deletion. Restrict payroll to explicitly authorized roles. |
| Communication       | Announcements, notifications, messages, teacher-parent conversations, and notification preferences. Constrain recipients by school membership and the relevant assignment or guardian link.                                                                                                                                                                                            |
| Documents           | Private storage reference, school, uploader, ownership links for student, teacher, guardian, or staff records, classification, and retention metadata. Store blobs outside `public/` in a private container. Authorize downloads on the server before issuing a short-lived link.                                                                                                      |

## Access and integrity

Future server queries, mutations, and downloads must derive school and identity from the authenticated session. Principals are scoped to their school, teachers to active class and subject assignments, students to their own records, and parents to linked children. Validate the relationship on every relevant operation. Finance, salary, and identity documents need separate permissions and audits.

Use tenant-aware composite foreign keys where related records must share a school, unique indexes for duplicate prevention, and transactions for changes that must succeed together. Consider PostgreSQL row-level security as defense in depth after validating it with the chosen connection pool and runtime roles. Application authorization, audit logs, private storage, and row-level security are future work. Keep private records out of shared Next.js caches unless their access and cache scope have been deliberately designed and verified.
