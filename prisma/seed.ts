import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { assertDevelopmentDatabase } from "../scripts/db-target";
import { developmentAcademicYears } from "./seeds/academic-years";
import { developmentSchool } from "./seeds/schools";

const databaseUrl = assertDevelopmentDatabase();
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl.toString(), max: 2 }),
});

function sameSchool(
  actual: Record<string, unknown>,
  expected: typeof developmentSchool,
): boolean {
  return Object.entries(expected).every(([key, value]) => actual[key] === value);
}

function sameAcademicYear(
  actual: { name: string; startDate: Date; endDate: Date; isCurrent: boolean },
  expected: (typeof developmentAcademicYears)[number],
): boolean {
  return (
    actual.name === expected.name &&
    actual.startDate.getTime() === expected.startDate.getTime() &&
    actual.endDate.getTime() === expected.endDate.getTime() &&
    actual.isCurrent === expected.isCurrent
  );
}

async function main(): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      const byCode = await tx.school.findUnique({
        where: { code: developmentSchool.code },
      });
      const byName = await tx.school.findFirst({
        where: { name: developmentSchool.name },
      });

      if (byCode && !sameSchool(byCode, developmentSchool)) {
        throw new Error(
          `Seed conflict: school code ${developmentSchool.code} already belongs to different data.`,
        );
      }
      if (byName && byCode?.id !== byName.id) {
        throw new Error(
          `Seed conflict: school name ${developmentSchool.name} already belongs to another school.`,
        );
      }

      const school = byCode ?? (await tx.school.create({ data: developmentSchool }));

      const currentYear = await tx.academicYear.findFirst({
        where: { schoolId: school.id, isCurrent: true },
      });
      const expectedCurrent = developmentAcademicYears.find((year) => year.isCurrent);
      if (currentYear && currentYear.name !== expectedCurrent?.name) {
        throw new Error(
          `Seed conflict: school ${developmentSchool.code} already has a different current academic year (${currentYear.name}).`,
        );
      }

      for (const year of developmentAcademicYears) {
        const existing = await tx.academicYear.findUnique({
          where: { schoolId_name: { schoolId: school.id, name: year.name } },
        });
        if (existing && !sameAcademicYear(existing, year)) {
          throw new Error(
            `Seed conflict: academic year ${year.name} already exists with different details.`,
          );
        }
        if (!existing) {
          await tx.academicYear.create({ data: { ...year, schoolId: school.id } });
        }
      }
    });

    console.log(
      "Development seed completed: SBMS-001 and three academic years are present.",
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Development seed failed.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void main();
