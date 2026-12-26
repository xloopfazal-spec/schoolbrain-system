import type { PrismaClient } from "../../src/generated/prisma/client";
import { classGrades, id } from "./demo-data";
import { ensureSeedRows } from "./seed-utils";

export async function seedClasses(prisma: PrismaClient, schoolId: string): Promise<void> {
  const rows = classGrades.map((grade) => ({
    id: id.schoolClass(grade),
    schoolId,
    name: `Grade ${grade}`,
    code: `G${String(grade).padStart(2, "0")}`,
    displayOrder: grade,
    isActive: true,
  }));

  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo classes",
      rows,
      (data) => tx.schoolClass.createMany({ data, skipDuplicates: true }),
      (ids) => tx.schoolClass.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.name === expected.name &&
        actual.code === expected.code &&
        actual.displayOrder === expected.displayOrder &&
        actual.isActive === expected.isActive,
    );
  });
}
