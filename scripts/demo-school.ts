/** The shared development school is identified independently of its editable code. */
export function getDemoSchoolId(): string {
  const id = process.env.DEMO_SCHOOL_ID?.trim();
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error("DEMO_SCHOOL_ID must be set to the existing development school UUID.");
  }
  return id;
}
