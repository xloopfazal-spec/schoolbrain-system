import type { PrismaClient } from "../../src/generated/prisma/client";
import { id, subjects } from "./demo-data";
import { demoSections } from "./sections";
import { ensureSeedRows, sameDate } from "./seed-utils";

export async function seedTeacherAssignments(
  prisma: PrismaClient,
  schoolId: string,
): Promise<void> {
  const currentSections = demoSections(schoolId).filter(
    (section) => section.academicYearName === "2026-2027",
  );
  const assignmentRows = currentSections.flatMap((section) =>
    subjects
      .filter((subject) => subject.grades.some((grade) => grade === section.grade))
      .map((subject) => {
        const teachingOptions = subject.teacherIds;
        const sectionOffset = section.sectionName === "A" ? 0 : 1;
        const gradeOffset = section.grade - 5;
        const teacherNumber = teachingOptions[(gradeOffset + sectionOffset) % teachingOptions.length];
        return {
          id: id.teacherAssignment(
            section.academicYearName,
            section.grade,
            section.sectionName,
            subject.code,
          ),
          schoolId,
          teacherId: id.teacher(teacherNumber),
          sectionSubjectId: id.sectionSubject(
            section.academicYearName,
            section.grade,
            section.sectionName,
            subject.code,
          ),
          startDate: new Date(Date.UTC(2026, 3, 1)),
          endDate: null,
          status: "ACTIVE" as const,
        };
      }),
  );

  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo teacher assignments",
      assignmentRows,
      (data) => tx.teacherAssignment.createMany({ data, skipDuplicates: true }),
      (ids) => tx.teacherAssignment.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.teacherId === expected.teacherId &&
        actual.sectionSubjectId === expected.sectionSubjectId &&
        sameDate(actual.startDate, expected.startDate) &&
        sameDate(actual.endDate, expected.endDate) &&
        actual.status === expected.status,
    );
  });
}
