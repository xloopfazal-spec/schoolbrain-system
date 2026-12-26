import type { PrismaClient } from "../../src/generated/prisma/client";
import { classGrades, id, subjects } from "./demo-data";
import { demoSections } from "./sections";
import { ensureSeedRows } from "./seed-utils";

export async function seedSubjects(prisma: PrismaClient, schoolId: string): Promise<void> {
  const subjectRows = subjects.map((subject) => ({
    id: id.subject(subject.code),
    schoolId,
    name: subject.name,
    code: subject.code,
    description: "Fictional SchoolBrain demonstration curriculum subject.",
    isActive: true,
  }));

  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo subjects",
      subjectRows,
      (data) => tx.subject.createMany({ data, skipDuplicates: true }),
      (ids) => tx.subject.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.name === expected.name &&
        actual.code === expected.code &&
        actual.description === expected.description &&
        actual.isActive === expected.isActive,
    );
  });

  const currentSections = demoSections(schoolId).filter(
    (section) => section.academicYearName === "2026-2027",
  );
  const offeringRows = currentSections.flatMap((section) =>
    subjects
      .filter((subject) => subject.grades.some((grade) => grade === section.grade))
      .map((subject) => ({
        id: id.sectionSubject(
          section.academicYearName,
          section.grade,
          section.sectionName,
          subject.code,
        ),
        schoolId,
        sectionId: section.id,
        subjectId: id.subject(subject.code),
        weeklyPeriods: subject.periods,
        isRequired: subject.required,
      })),
  );

  if (classGrades.length !== 6) throw new Error("The demo class set is incomplete.");
  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo section-subject offerings",
      offeringRows,
      (data) => tx.sectionSubject.createMany({ data, skipDuplicates: true }),
      (ids) => tx.sectionSubject.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.sectionId === expected.sectionId &&
        actual.subjectId === expected.subjectId &&
        actual.weeklyPeriods === expected.weeklyPeriods &&
        actual.isRequired === expected.isRequired,
    );
  });
}
