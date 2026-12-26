import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { assertDevelopmentDatabase } from "./db-target";
import {
  CURRENT_YEAR,
  classGrades,
  guardians,
  id,
  principal,
  primaryGuardianIndex,
  staffEmployeeCode,
  students,
  subjects,
  supportEmployeeCode,
  teacherLoginId,
  teachers,
} from "../prisma/seeds/demo-data";

const url = assertDevelopmentDatabase();
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url.toString(), max: 1 }),
});
const foundationOnly = process.argv.includes("--foundation");

function demoIdLists(schoolId: string) {
  const userLoginIds = [
    principal.loginId,
    ...teachers.map((_, index) => teacherLoginId(index + 1)),
    ...students.map((student) => student.loginId),
    ...guardians.map((guardian) => guardian.loginId),
  ];
  const teacherStaffIds = teachers.map((_, index) => id.staff(staffEmployeeCode(index + 1)));
  const supportStaffIds = [1, 2, 3, 4, 5].map((index) => id.staff(supportEmployeeCode(index)));
  const studentIds = students.map((student) => id.student(student.admissionNumber));
  const guardianIds = guardians.map((guardian) => id.guardian(guardian.loginId));
  const classIds = classGrades.map((grade) => id.schoolClass(grade));
  const currentSectionIds = classGrades.flatMap((grade) =>
    ["A", "B"].map((sectionName) => id.section(CURRENT_YEAR, grade, sectionName)),
  );
  const currentOfferings = classGrades.flatMap((grade) =>
    ["A", "B"].flatMap((sectionName) =>
      subjects
        .filter((subject) => subject.grades.some((candidate) => candidate === grade))
        .map((subject) => id.sectionSubject(CURRENT_YEAR, grade, sectionName, subject.code)),
    ),
  );
  const currentEnrollmentIds = students.map((student) =>
    id.enrollment(id.student(student.admissionNumber), CURRENT_YEAR, student.sectionName, "active"),
  );
  const historicalEnrollmentIds = [
    ...students
      .filter((student) => student.grade >= 6 && student.index % 10 < 2)
      .map((student) =>
        id.enrollment(id.student(student.admissionNumber), "2025-2026", student.sectionName, "completed"),
      ),
    ...[40, 41].map((studentIndex) => {
      const student = students[studentIndex];
      return id.enrollment(id.student(student.admissionNumber), "2024-2025", "A", "completed");
    }),
    ...students
      .filter((student) => student.grade === 7 && student.sectionName === "A" && student.index % 10 < 5)
      .map((student) =>
        id.enrollment(id.student(student.admissionNumber), CURRENT_YEAR, "B", "transferred"),
      ),
  ];
  const linkIds = [
    ...students.map((student) => {
      const guardian = guardians[primaryGuardianIndex(student.index)];
      return id.guardianLink(id.student(student.admissionNumber), id.guardian(guardian.loginId), "primary");
    }),
    ...Array.from({ length: 20 }, (_, index) => {
      const student = students[80 + index];
      const guardian = guardians[index];
      return id.guardianLink(id.student(student.admissionNumber), id.guardian(guardian.loginId), "secondary");
    }),
  ];

  return {
    userLoginIds,
    teacherStaffIds,
    supportStaffIds,
    teacherIds: teachers.map((_, index) => id.teacher(index + 1)),
    studentIds,
    guardianIds,
    classIds,
    currentSectionIds,
    subjectIds: subjects.map((subject) => id.subject(subject.code)),
    currentOfferings,
    currentAssignmentIds: classGrades.flatMap((grade) =>
      ["A", "B"].flatMap((sectionName) =>
        subjects
          .filter((subject) => subject.grades.some((candidate) => candidate === grade))
          .map((subject) => id.teacherAssignment(CURRENT_YEAR, grade, sectionName, subject.code)),
      ),
    ),
    currentEnrollmentIds,
    historicalEnrollmentIds,
    linkIds,
    membershipIds: userLoginIds.map((loginId) => id.membership(schoolId, loginId)),
    principalRoleId: id.role(id.membership(schoolId, principal.loginId), "ADMIN"),
  };
}

async function main(): Promise<void> {
  try {
    const target = await prisma.$queryRaw<Array<{ database: string; schema: string }>>`
      SELECT current_database() AS database, current_schema() AS schema
    `;
    const school = await prisma.school.findUnique({
      where: { code: "SBMS-001" },
      include: { academicYears: { orderBy: { startDate: "asc" } } },
    });
    if (!school) throw new Error("Development school SBMS-001 was not found.");

    const currentYears = school.academicYears.filter((year) => year.isCurrent);
    const expectedDates = [
      ["2024-2025", "2024-04-01", "2025-03-31"],
      ["2025-2026", "2025-04-01", "2026-03-31"],
      ["2026-2027", "2026-04-01", "2027-03-31"],
    ];
    const datesValid = expectedDates.every(([name, start, end]) => {
      const year = school.academicYears.find((item) => item.name === name);
      return year?.startDate.toISOString().slice(0, 10) === start &&
        year.endDate.toISOString().slice(0, 10) === end;
    });
    const schoolValid = school.name === "SchoolBrain Model School" &&
      school.city === "Karachi" && school.currency.trim() === "PKR" &&
      school.timeZone === "Asia/Karachi" && school.academicYears.length === 3 &&
      currentYears.length === 1 && currentYears[0]?.name === CURRENT_YEAR && datesValid &&
      school.academicYears.every((year) => year.schoolId === school.id);
    if (target[0]?.database !== "neondb" || target[0]?.schema !== "public" || !schoolValid) {
      throw new Error("Foundation records or verified development database do not match expected values.");
    }

    console.log(`Database connection: ${target[0].database}/${target[0].schema}`);
    console.log(`School: ${school.name} (${school.code})`);
    console.log(`Current academic year: ${CURRENT_YEAR}`);
    console.log("Foundation school and academic years: verified");
    if (foundationOnly) return;

    const ids = demoIdLists(school.id);
    const [principalCount, teacherCount, nonTeachingCount, studentCount, guardianCount,
      classCount, sectionCount, subjectCount, offeringCount, assignmentCount,
      activeEnrollmentCount, historicalEnrollmentCount, guardianLinkCount,
      primaryGuardianLinks, guardiansWithMultipleChildren, guardiansWithMultiplePrimaryChildren,
      studentsWithoutPrimaryGuardian, studentsWithoutCurrentEnrollment, subjectsWithoutTeachers,
      activeEnrollmentRows] = await Promise.all([
      prisma.membershipRole.count({ where: { id: ids.principalRoleId, role: "ADMIN" } }),
      prisma.teacher.count({ where: { schoolId: school.id, id: { in: ids.teacherIds } } }),
      prisma.staff.count({ where: { schoolId: school.id, id: { in: ids.supportStaffIds } } }),
      prisma.student.count({ where: { schoolId: school.id, id: { in: ids.studentIds } } }),
      prisma.guardian.count({ where: { schoolId: school.id, id: { in: ids.guardianIds } } }),
      prisma.schoolClass.count({ where: { schoolId: school.id, id: { in: ids.classIds } } }),
      prisma.section.count({ where: { schoolId: school.id, academicYearId: school.academicYears.find((year) => year.name === CURRENT_YEAR)?.id, id: { in: ids.currentSectionIds } } }),
      prisma.subject.count({ where: { schoolId: school.id, id: { in: ids.subjectIds } } }),
      prisma.sectionSubject.count({ where: { schoolId: school.id, id: { in: ids.currentOfferings } } }),
      prisma.teacherAssignment.count({ where: { schoolId: school.id, id: { in: ids.currentAssignmentIds }, status: "ACTIVE" } }),
      prisma.enrollment.count({ where: { schoolId: school.id, id: { in: ids.currentEnrollmentIds }, status: "ACTIVE" } }),
      prisma.enrollment.count({ where: { schoolId: school.id, id: { in: ids.historicalEnrollmentIds }, status: { in: ["COMPLETED", "TRANSFERRED"] } } }),
      prisma.studentGuardian.count({ where: { schoolId: school.id, id: { in: ids.linkIds } } }),
      prisma.studentGuardian.count({ where: { schoolId: school.id, studentId: { in: ids.studentIds }, isPrimary: true } }),
      prisma.studentGuardian.groupBy({ by: ["guardianId"], where: { schoolId: school.id, guardianId: { in: ids.guardianIds } }, having: { studentId: { _count: { gt: 1 } } }, _count: { studentId: true } }),
      prisma.studentGuardian.groupBy({ by: ["guardianId"], where: { schoolId: school.id, guardianId: { in: ids.guardianIds }, isPrimary: true }, having: { studentId: { _count: { gt: 1 } } }, _count: { studentId: true } }),
      prisma.student.count({ where: { schoolId: school.id, id: { in: ids.studentIds }, guardians: { none: { isPrimary: true } } } }),
      prisma.student.count({ where: { schoolId: school.id, id: { in: ids.studentIds }, enrollments: { none: { academicYearId: school.academicYears.find((year) => year.name === CURRENT_YEAR)?.id, status: "ACTIVE" } } } }),
      prisma.sectionSubject.count({ where: { schoolId: school.id, id: { in: ids.currentOfferings }, assignments: { none: { status: "ACTIVE" } } } }),
      prisma.enrollment.findMany({ where: { schoolId: school.id, academicYearId: school.academicYears.find((year) => year.name === CURRENT_YEAR)?.id, status: "ACTIVE" }, select: { studentId: true } }),
    ]);
    const activeCounts = new Map<string, number>();
    for (const row of activeEnrollmentRows) activeCounts.set(row.studentId, (activeCounts.get(row.studentId) ?? 0) + 1);
    const duplicateActiveEnrollments = [...activeCounts.values()].reduce((sum, count) => sum + Math.max(0, count - 1), 0);
    const seededUserCount = await prisma.user.count({ where: { id: { in: ids.userLoginIds.map((loginId) => id.user(loginId)) } } });
    const seededMembershipCount = await prisma.schoolMembership.count({ where: { schoolId: school.id, id: { in: ids.membershipIds } } });
    const staffCount = await prisma.staff.count({ where: { schoolId: school.id, id: { in: [...ids.teacherStaffIds, ...ids.supportStaffIds] } } });
    const assignmentCoverage = await prisma.teacherAssignment.count({ where: { schoolId: school.id, id: { in: ids.currentAssignmentIds }, status: "ACTIVE", sectionSubjectId: { in: ids.currentOfferings } } });
    const countsValid = seededUserCount === 233 && seededMembershipCount === 233 && principalCount === 1 &&
      teacherCount === 12 && nonTeachingCount === 5 && staffCount === 17 && studentCount === 120 &&
      guardianCount === 100 && classCount === 6 && sectionCount === 12 && subjectCount === 10 &&
      offeringCount === 84 && assignmentCount === 84 && assignmentCoverage === 84 &&
      activeEnrollmentCount === 120 && historicalEnrollmentCount === 27 && guardianLinkCount === 140 &&
      primaryGuardianLinks === 120 && studentsWithoutPrimaryGuardian === 0 &&
      studentsWithoutCurrentEnrollment === 0 && subjectsWithoutTeachers === 0 && duplicateActiveEnrollments === 0;

    console.log(`Principal accounts: ${principalCount}`);
    console.log(`Teachers: ${teacherCount}`);
    console.log(`Non-teaching staff: ${nonTeachingCount}`);
    console.log(`Students: ${studentCount}`);
    console.log(`Guardians: ${guardianCount}`);
    console.log(`Classes: ${classCount}`);
    console.log(`Current sections: ${sectionCount}`);
    console.log(`Subjects: ${subjectCount}`);
    console.log(`Current section-subject offerings: ${offeringCount}`);
    console.log(`Active teacher assignments: ${assignmentCount} (${assignmentCoverage} offerings covered)`);
    console.log(`Active enrollments: ${activeEnrollmentCount}`);
    console.log(`Historical enrollments: ${historicalEnrollmentCount}`);
    console.log(`Guardian links: ${guardianLinkCount} (${primaryGuardianLinks} primary)`);
    console.log(`Guardians with multiple children, all links: ${guardiansWithMultipleChildren.length}`);
    console.log(`Guardians with multiple primary children: ${guardiansWithMultiplePrimaryChildren.length}`);
    console.log(`Students without primary guardians: ${studentsWithoutPrimaryGuardian}`);
    console.log(`Students without current enrollments: ${studentsWithoutCurrentEnrollment}`);
    console.log(`Subjects without assigned teachers: ${subjectsWithoutTeachers}`);
    console.log(`Duplicate active enrollment count: ${duplicateActiveEnrollments}`);
    console.log(`Deterministic demo users/memberships: ${seededUserCount}/${seededMembershipCount}`);

    const principalMembership = await prisma.schoolMembership.findUnique({
      where: { schoolId_userId: { schoolId: school.id, userId: id.user(principal.loginId) } },
      include: { user: true, roles: true },
    });
    const grade7A = await prisma.section.findUnique({
      where: { id: id.section(CURRENT_YEAR, 7, "A") },
      include: { enrollments: { where: { status: "ACTIVE" }, include: { student: true } } },
    });
    const teacher = await prisma.teacher.findUnique({
      where: { schoolId_staffId: { schoolId: school.id, staffId: id.staff("EMP-TCH-001") } },
      include: { assignments: { where: { status: "ACTIVE" }, include: { sectionSubject: { include: { subject: true, section: true } } } } },
    });
    const twoChildGuardian = await prisma.guardian.findUnique({
      where: { id: id.guardian(guardians[80].loginId) },
      include: {
        students: {
          include: {
            student: {
              include: {
                enrollments: {
                  where: {
                    academicYearId: school.academicYears.find((year) => year.name === CURRENT_YEAR)?.id,
                    status: "ACTIVE",
                  },
                  include: { section: { include: { schoolClass: true } } },
                },
              },
            },
          },
        },
      },
    });
    const grade9A = await prisma.section.findUnique({
      where: { id: id.section(CURRENT_YEAR, 9, "A") },
      include: { subjects: { include: { assignments: { where: { status: "ACTIVE" }, include: { teacher: { include: { staff: true } } } } } } },
    });
    const linkedStudent = students[0];
    const guardianQuery = await prisma.studentGuardian.findMany({
      where: { schoolId: school.id, guardianId: id.guardian(guardians[0].loginId), hasPortalAccess: true, canViewAcademic: true },
      include: { student: true },
    });
    const studentHistory = await prisma.enrollment.findMany({
      where: { schoolId: school.id, studentId: id.student(linkedStudent.admissionNumber) },
      include: { academicYear: true, section: { include: { schoolClass: true } } },
      orderBy: { enrollmentDate: "asc" },
    });
    const teacherScoped = teacher ? await prisma.enrollment.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        section: { subjects: { some: { assignments: { some: { teacherId: teacher.id, status: "ACTIVE" } } } } },
      },
      select: { studentId: true, sectionId: true },
    }) : [];
    const principalValid = principalMembership?.user.name === principal.name &&
      principalMembership.roles.some((role) => role.role === "ADMIN");
    const relationshipQueriesValid = !!grade7A && grade7A.enrollments.length === 10 &&
      !!teacher && teacher.assignments.length > 0 && !!twoChildGuardian &&
      twoChildGuardian.students.filter((link) => link.isPrimary).length === 2 &&
      twoChildGuardian.students.every((link) => link.schoolId === school.id) &&
      !!grade9A && grade9A.subjects.every((offering) => offering.assignments.length > 0) &&
      guardianQuery.every((link) => link.hasPortalAccess && link.canViewAcademic) &&
      studentHistory.length > 0 && teacherScoped.every((row) => row.sectionId !== "") && linkedStudent.index === 0;
    if (!countsValid || !principalValid || !relationshipQueriesValid) {
      throw new Error("Development demo data failed count or relationship verification.");
    }
    console.log("Principal, grade, teacher, guardian, enrollment-history and scoped-query relationships: verified");
    console.log("Full development demonstration verification: passed");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Database verification failed.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void main();
