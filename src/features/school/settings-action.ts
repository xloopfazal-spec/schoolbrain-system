"use server";
import { revalidatePath } from "next/cache";
import { updateSchoolSettings } from "./settings-service";

export async function saveSchoolSettings(input: unknown, password: string): Promise<{ ok: boolean; message: string }> {
  try {
    await updateSchoolSettings(input, password);
    revalidatePath("/admin"); revalidatePath("/admin/settings/school");
    return { ok: true, message: "School settings saved." };
  } catch (error) {
    const allowed = ["Check the school settings and try again.", "School is unavailable.", "Too many attempts. Try again later.", "Password confirmation failed.", "School settings changed. Refresh and try again.", "That school code is already in use."];
    return { ok: false, message: error instanceof Error && allowed.includes(error.message) ? error.message : "Unable to save school settings." };
  }
}
