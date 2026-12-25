import type { Prisma } from "../../src/generated/prisma/client";

function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

export const developmentAcademicYears = [
  {
    name: "2024-2025",
    startDate: utcDate(2024, 4, 1),
    endDate: utcDate(2025, 3, 31),
    isCurrent: false,
  },
  {
    name: "2025-2026",
    startDate: utcDate(2025, 4, 1),
    endDate: utcDate(2026, 3, 31),
    isCurrent: false,
  },
  {
    name: "2026-2027",
    startDate: utcDate(2026, 4, 1),
    endDate: utcDate(2027, 3, 31),
    isCurrent: true,
  },
] satisfies Omit<Prisma.AcademicYearCreateManyInput, "schoolId">[];
