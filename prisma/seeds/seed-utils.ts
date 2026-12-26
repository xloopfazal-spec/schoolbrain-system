import { createHash } from "node:crypto";

export function stableId(kind: string, key: string): string {
  const bytes = createHash("sha256")
    .update(`schoolbrain-system:development-seed:${kind}:${key}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

type HasId = { id: string };

export async function ensureSeedRows<TInput extends HasId, TActual extends HasId>(
  label: string,
  expected: TInput[],
  createMany: (rows: TInput[]) => Promise<unknown>,
  findByIds: (ids: string[]) => Promise<TActual[]>,
  matches: (actual: TActual, expected: TInput) => boolean,
): Promise<void> {
  if (expected.length === 0) return;

  await createMany(expected);
  const rows = await findByIds(expected.map((row) => row.id));
  const byId = new Map(rows.map((row) => [row.id, row]));

  for (const item of expected) {
    const existing = byId.get(item.id);
    if (!existing) {
      throw new Error(
        `Seed conflict: a unique identifier for ${label} is already in use by another record.`,
      );
    }
    if (!matches(existing, item)) {
      throw new Error(
        `Seed conflict: deterministic ${label} record ${item.id} exists with different data.`,
      );
    }
  }
}

export const sameDate = (actual: Date | null, expected: Date | null | undefined) => {
  if (expected == null) return actual == null;
  return actual?.toISOString().slice(0, 10) === expected.toISOString().slice(0, 10);
};
