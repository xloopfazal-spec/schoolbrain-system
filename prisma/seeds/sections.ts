import type { Prisma, PrismaClient } from "../../src/generated/prisma/client";
import { classGrades, id } from "./demo-data";
import { ensureSeedRows } from "./seed-utils";

const yearNames = ["2024-2025", "2025-2026", "2026-2027"] as const;

export function demoSections(schoolId: string) {
  return yearNames.flatMap((yearName) =>
    classGrades.flatMap((grade) =>
      (["A", "B"] as const).map((sectionName) => ({
        yearName,
        grade,
        sectionName,
        id: id.section(yearName, grade, sectionName),
        schoolId,
        schoolClassId: id.schoolClass(grade),
        academicYearName: yearName,
        academicYearId: "",
        name: sectionName,
        capacity: 30,
        roomLabel: `Room ${grade}${sectionName} (${yearName.slice(2, 4)})`,
        isActive: true,
      })),
    ),
  );
}

export async function seedSections(
  prisma: PrismaClient,
  schoolId: string,
  academicYearIds: Map<string, string>,
): Promise<void> {
  const rows = demoSections(schoolId).map((section) => {
    const academicYearId = academicYearIds.get(section.academicYearName);
    if (!academicYearId) throw new Error(`Seed requires academic year ${section.academicYearName}.`);
    return {
      id: section.id,
      schoolId: section.schoolId,
      schoolClassId: section.schoolClassId,
      academicYearId,
      name: section.name,
      capacity: section.capacity,
      roomLabel: section.roomLabel,
      isActive: section.isActive,
    } satisfies Prisma.SectionCreateManyInput;
  });

  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo sections",
      rows,
      (data) => tx.section.createMany({ data, skipDuplicates: true }),
      (ids) => tx.section.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.schoolClassId === expected.schoolClassId &&
        actual.academicYearId === expected.academicYearId &&
        actual.name === expected.name &&
        actual.capacity === expected.capacity &&
        actual.roomLabel === expected.roomLabel &&
        actual.isActive === expected.isActive,
    );
  });
}
