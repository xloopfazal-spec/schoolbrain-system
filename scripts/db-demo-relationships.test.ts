import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { assertDevelopmentDatabase } from "./db-target";
import { getDemoSchoolId } from "./demo-school";
import { CURRENT_YEAR, guardians, id, principal, students, teacherLoginId } from "../prisma/seeds/demo-data";

const url = assertDevelopmentDatabase();
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString(), max: 1 }) });

test("demonstration school relationship queries", async (t) => {
  t.after(async () => prisma.$disconnect());
  const school = await prisma.school.findUniqueOrThrow({ where: { id: getDemoSchoolId() } });
  const currentYear = await prisma.academicYear.findUniqueOrThrow({
    where: { schoolId_name: { schoolId: school.id, name: CURRENT_YEAR } },
  });

  await t.test("retrieves the principal and school membership", async () => {
    const membership = await prisma.schoolMembership.findUniqueOrThrow({
      where: { schoolId_userId: { schoolId: school.id, userId: id.user(principal.loginId) } },
      include: { user: true, roles: true },
    });
    assert.equal(membership.user.name, principal.name);
    assert.ok(membership.roles.some((role) => role.role === "ADMIN"));
  });

  await t.test("retrieves the ten students currently in Grade 7-A", async () => {
    const section = await prisma.section.findUniqueOrThrow({
      where: { id: id.section(CURRENT_YEAR, 7, "A") },
      include: { enrollments: { where: { status: "ACTIVE" }, include: { student: true } } },
    });
    assert.equal(section.academicYearId, currentYear.id);
    assert.equal(section.enrollments.length, 10);
    assert.ok(section.enrollments.every((row) => row.schoolId === school.id));
  });

  await t.test("retrieves a teacher with each assigned subject and section", async () => {
    const teacher = await prisma.teacher.findUniqueOrThrow({
      where: { schoolId_staffId: { schoolId: school.id, staffId: id.staff("EMP-TCH-001") } },
      include: {
        assignments: {
          where: { status: "ACTIVE" },
          include: { sectionSubject: { include: { subject: true, section: { include: { schoolClass: true } } } } },
        },
      },
    });
    assert.ok(teacher.assignments.length > 0);
    assert.ok(teacher.assignments.every((row) => row.sectionSubject.section.schoolId === school.id));
  });

  await t.test("retrieves a guardian with two primary children", async () => {
    const guardian = await prisma.guardian.findUniqueOrThrow({
      where: { id: id.guardian(guardians[80].loginId) },
      include: { students: { where: { isPrimary: true }, include: { student: true } } },
    });
    assert.equal(guardian.students.length, 2);
    assert.ok(guardian.students.every((link) => link.schoolId === school.id));
  });

  await t.test("retrieves both children with current class details", async () => {
    const links = await prisma.studentGuardian.findMany({
      where: { schoolId: school.id, guardianId: id.guardian(guardians[80].loginId), isPrimary: true },
      include: {
        student: {
          include: {
            enrollments: {
              where: { academicYearId: currentYear.id, status: "ACTIVE" },
              include: { section: { include: { schoolClass: true } } },
            },
          },
        },
      },
    });
    assert.equal(links.length, 2);
    assert.ok(links.every((link) => link.student.enrollments.length === 1));
    assert.ok(links.every((link) => link.student.enrollments[0].section.schoolClass.name === "Grade 9"));
  });

  await t.test("retrieves a student's current guardian relationship", async () => {
    const firstStudent = students[0];
    const links = await prisma.studentGuardian.findMany({
      where: { schoolId: school.id, studentId: id.student(firstStudent.admissionNumber), isPrimary: true },
      include: { guardian: true },
    });
    assert.equal(links.length, 1);
    assert.equal(links[0].guardian.id, id.guardian(guardians[0].loginId));
  });

  await t.test("retrieves enrollment history across school years and a section transfer", async () => {
    const student = students[40];
    const history = await prisma.enrollment.findMany({
      where: { schoolId: school.id, studentId: id.student(student.admissionNumber) },
      include: { academicYear: true, section: { include: { schoolClass: true } } },
      orderBy: { enrollmentDate: "asc" },
    });
    assert.equal(history.length, 4);
    assert.ok(history.some((row) => row.academicYear.name === "2024-2025"));
    assert.ok(history.some((row) => row.status === "TRANSFERRED"));
    assert.ok(history.some((row) => row.status === "ACTIVE" && row.section.name === "A"));
  });

  await t.test("retrieves all teachers assigned to Grade 9-A", async () => {
    const section = await prisma.section.findUniqueOrThrow({
      where: { id: id.section(CURRENT_YEAR, 9, "A") },
      include: {
        subjects: {
          include: { assignments: { where: { status: "ACTIVE" }, include: { teacher: { include: { staff: true } } } } },
        },
      },
    });
    const assignments = section.subjects.flatMap((offering) => offering.assignments);
    assert.equal(section.subjects.length, 9);
    assert.equal(assignments.length, 9);
    assert.ok(assignments.every((assignment) => assignment.teacher.staff.schoolId === school.id));
  });

  await t.test("retrieves all 120 students enrolled in the current year", async () => {
    const rows = await prisma.enrollment.findMany({
      where: { schoolId: school.id, academicYearId: currentYear.id, status: "ACTIVE" },
      select: { studentId: true },
    });
    assert.equal(rows.length, 120);
    assert.equal(new Set(rows.map((row) => row.studentId)).size, 120);
  });

  await t.test("restricted guardian relationships stay outside academic portal scope", async () => {
    const studentId = id.student(students[0].admissionNumber);
    const guardianId = id.guardian(guardians[0].loginId);
    const link = await prisma.studentGuardian.findUniqueOrThrow({
      where: { schoolId_studentId_guardianId: { schoolId: school.id, studentId, guardianId } },
    });
    assert.equal(link.hasPortalAccess, false);
    assert.equal(link.canViewAcademic, false);
    const visible = await prisma.student.findMany({
      where: { schoolId: school.id, id: studentId, guardians: { some: { guardianId, hasPortalAccess: true, canViewAcademic: true } } },
    });
    assert.equal(visible.length, 0);
  });

  await t.test("unlinked students do not appear in guardian-scoped results", async () => {
    const rollback = new Error("ROLLBACK_DEMO_RELATIONSHIP_TEST");
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const unlinked = await tx.student.create({
          data: {
            schoolId: school.id,
            admissionNumber: "SBMS-TEST-UNLINKED",
            fullName: "Synthetic Unlinked Student",
            admissionDate: new Date(Date.UTC(2026, 3, 1)),
          },
        });
        const guardianScoped = await tx.student.findMany({
          where: {
            schoolId: school.id,
            guardians: { some: { guardianId: id.guardian(guardians[80].loginId), hasPortalAccess: true, canViewAcademic: true } },
          },
        });
        assert.ok(!guardianScoped.some((student) => student.id === unlinked.id));
        throw rollback;
      }),
      (error: unknown) => error === rollback,
    );
  });

  await t.test("teacher-scoped enrollment queries return only assigned sections", async () => {
    const teacherId = id.teacher(1);
    const assignedSections = await prisma.teacherAssignment.findMany({
      where: { schoolId: school.id, teacherId, status: "ACTIVE" },
      select: { sectionSubject: { select: { sectionId: true } } },
    });
    const allowedSectionIds = new Set(assignedSections.map((row) => row.sectionSubject.sectionId));
    const scopedEnrollments = await prisma.enrollment.findMany({
      where: {
        schoolId: school.id,
        academicYearId: currentYear.id,
        status: "ACTIVE",
        section: { subjects: { some: { assignments: { some: { teacherId, status: "ACTIVE" } } } } },
      },
      select: { studentId: true, sectionId: true },
    });
    assert.ok(scopedEnrollments.length > 0);
    assert.ok(scopedEnrollments.every((row) => allowedSectionIds.has(row.sectionId)));
  });

  await t.test("active academic relationships remain in the expected school", async () => {
    const active = await prisma.enrollment.findMany({
      where: { schoolId: school.id, academicYearId: currentYear.id, status: "ACTIVE" },
      include: { student: true, section: { include: { schoolClass: true, academicYear: true } } },
    });
    assert.ok(active.every((row) => row.student.schoolId === school.id));
    assert.ok(active.every((row) => row.section.schoolId === school.id));
    assert.ok(active.every((row) => row.section.academicYearId === currentYear.id));
    assert.ok(active.every((row) => row.section.schoolClass.schoolId === school.id));
  });

  await t.test("teacher memberships use the existing school role identifiers", async () => {
    const membership = await prisma.schoolMembership.findUniqueOrThrow({
      where: { schoolId_userId: { schoolId: school.id, userId: id.user(teacherLoginId(1)) } },
      include: { roles: true },
    });
    assert.ok(membership.roles.some((role) => role.role === "TEACHER"));
  });
});
