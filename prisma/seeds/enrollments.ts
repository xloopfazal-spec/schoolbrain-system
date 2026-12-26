import type { PrismaClient } from "../../src/generated/prisma/client";
import { calendarDate, id, students } from "./demo-data";
import { ensureSeedRows, sameDate } from "./seed-utils";

export async function seedEnrollments(prisma: PrismaClient, schoolId: string): Promise<void> {
  const currentRows = students.map((student) => {
    const studentId = id.student(student.admissionNumber);
    const transferredStudent = student.grade === 7 && student.sectionName === "A" && student.index % 10 < 5;
    return {
      id: id.enrollment(studentId, "2026-2027", student.sectionName, "active"),
      schoolId,
      studentId,
      sectionId: id.section("2026-2027", student.grade, student.sectionName),
      academicYearId: "",
      rollNumber: student.rollNumber,
      enrollmentDate: transferredStudent ? calendarDate(2026, 8, 16) : calendarDate(2026, 4, 1),
      endDate: null,
      status: "ACTIVE" as const,
    };
  });

  const priorRows = students
    .filter((student) => student.grade >= 6 && student.index % 10 < 2)
    .map((student) => {
      const previousGrade = student.grade - 1;
      const studentId = id.student(student.admissionNumber);
      const previousRoll = String(student.index % 10 + 1);
      return {
        id: id.enrollment(studentId, "2025-2026", student.sectionName, "completed"),
        schoolId,
        studentId,
        sectionId: id.section("2025-2026", previousGrade, student.sectionName),
        academicYearId: "",
        rollNumber: previousRoll,
        enrollmentDate: calendarDate(2025, 4, 1),
        endDate: calendarDate(2026, 3, 31),
        status: "COMPLETED" as const,
      };
    });

  const earlierRows = [40, 41].map((studentIndex) => {
    const student = students[studentIndex];
    const studentId = id.student(student.admissionNumber);
    return {
      id: id.enrollment(studentId, "2024-2025", "A", "completed"),
      schoolId,
      studentId,
      sectionId: id.section("2024-2025", 5, "A"),
      academicYearId: "",
      rollNumber: String(studentIndex - 39),
      enrollmentDate: calendarDate(2024, 4, 1),
      endDate: calendarDate(2025, 3, 31),
      status: "COMPLETED" as const,
    };
  });

  const transferRows = students
    .filter((student) => student.grade === 7 && student.sectionName === "A" && student.index % 10 < 5)
    .map((student) => {
      const studentId = id.student(student.admissionNumber);
      return {
        id: id.enrollment(studentId, "2026-2027", "B", "transferred"),
        schoolId,
        studentId,
        sectionId: id.section("2026-2027", 7, "B"),
        academicYearId: "",
        rollNumber: student.rollNumber,
        enrollmentDate: calendarDate(2026, 4, 1),
        endDate: calendarDate(2026, 8, 15),
        status: "TRANSFERRED" as const,
      };
    });

  const yearNameForRow = new Map<string, string>();
  for (const row of currentRows) yearNameForRow.set(row.id, "2026-2027");
  for (const row of priorRows) yearNameForRow.set(row.id, "2025-2026");
  for (const row of earlierRows) yearNameForRow.set(row.id, "2024-2025");
  for (const row of transferRows) yearNameForRow.set(row.id, "2026-2027");
  const rows = [...currentRows, ...priorRows, ...earlierRows, ...transferRows];

  await prisma.$transaction(async (tx) => {
    const academicYears = await tx.academicYear.findMany({
      where: { schoolId, name: { in: ["2024-2025", "2025-2026", "2026-2027"] } },
      select: { id: true, name: true },
    });
    const yearIds = new Map(academicYears.map((year) => [year.name, year.id]));
    const resolvedRows = rows.map((row) => {
      const academicYearId = yearIds.get(yearNameForRow.get(row.id) ?? "");
      if (!academicYearId) throw new Error("Seed requires the three foundation academic years.");
      return { ...row, academicYearId };
    });

    await ensureSeedRows(
      "demo enrollments",
      resolvedRows,
      (data) => tx.enrollment.createMany({ data, skipDuplicates: true }),
      (ids) => tx.enrollment.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.studentId === expected.studentId &&
        actual.sectionId === expected.sectionId &&
        actual.academicYearId === expected.academicYearId &&
        actual.rollNumber === expected.rollNumber &&
        sameDate(actual.enrollmentDate, expected.enrollmentDate) &&
        sameDate(actual.endDate, expected.endDate) &&
        actual.status === expected.status,
    );
  });
}
