import type { PrismaClient } from "../../src/generated/prisma/client";
import { developmentAcademicYears } from "./academic-years";
import { getDemoSchoolId } from "../../scripts/demo-school";

function sameAcademicYear(
  actual: { name: string; startDate: Date; endDate: Date; isCurrent: boolean },
  expected: (typeof developmentAcademicYears)[number],
): boolean {
  return (
    actual.name === expected.name &&
    actual.startDate.toISOString().slice(0, 10) === expected.startDate.toISOString().slice(0, 10) &&
    actual.endDate.toISOString().slice(0, 10) === expected.endDate.toISOString().slice(0, 10) &&
    actual.isCurrent === expected.isCurrent
  );
}

export async function ensureFoundation(prisma: PrismaClient): Promise<{
  schoolId: string;
  academicYearIds: Map<string, string>;
}> {
  return prisma.$transaction(async (tx) => {
    const owner = await tx.school.findUnique({ where: { id: getDemoSchoolId() } });
    if (!owner) throw new Error("Configured development school UUID was not found; no school was created.");
    const currentYear = await tx.academicYear.findFirst({
      where: { schoolId: owner.id, isCurrent: true },
    });
    const expectedCurrent = developmentAcademicYears.find((year) => year.isCurrent);
    if (currentYear && currentYear.name !== expectedCurrent?.name) {
      throw new Error(
        `Seed conflict: configured school already has a different current academic year (${currentYear.name}).`,
      );
    }

    for (const expected of developmentAcademicYears) {
      const existing = await tx.academicYear.findUnique({
        where: { schoolId_name: { schoolId: owner.id, name: expected.name } },
      });
      if (existing && !sameAcademicYear(existing, expected)) {
        throw new Error(`Seed conflict: academic year ${expected.name} has different details.`);
      }
      if (!existing) {
        await tx.academicYear.create({ data: { ...expected, schoolId: owner.id } });
      }
    }

    const academicYearIds = new Map(
      (await tx.academicYear.findMany({
        where: { schoolId: owner.id, name: { in: developmentAcademicYears.map((year) => year.name) } },
        select: { id: true, name: true },
      })).map((year) => [year.name, year.id]),
    );
    return { schoolId: owner.id, academicYearIds };
  });
}
