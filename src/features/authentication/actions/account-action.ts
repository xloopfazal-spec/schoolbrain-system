"use server";
import { redeemEmailPassword } from "./onboarding";
import { consumeAccountToken } from "@/features/authentication/services/account-tokens";
import { newPasswordSchema } from "@/features/authentication/schemas/credentials";

export type AccountActionState = { success: boolean; message: string };
export async function submitAccountToken(purpose: "ACTIVATION" | "PASSWORD_RESET", _previous: AccountActionState, data: FormData): Promise<AccountActionState> {
  const token = data.get("token"), password = data.get("password"), confirmation = data.get("confirmation");
  if (typeof token !== "string" || typeof password !== "string" || typeof confirmation !== "string") return { success: false, message: "Please complete all fields." };
  if (!newPasswordSchema.safeParse(password).success) return { success: false, message: "Use a password between 15 and 256 characters." };
  if (password !== confirmation) return { success: false, message: "Passwords do not match." };
  try { if (!(await redeemEmailPassword(token.trim(),purpose==="ACTIVATION"?"invite":"reset",password))) await consumeAccountToken(token.trim(), purpose, password); return { success: true, message: purpose === "ACTIVATION" ? "Your account is active. You can now sign in." : "Your password has been updated. You can now sign in." }; }
  catch { return { success: false, message: "This code is invalid, expired, or has already been used. Contact your school administrator for a new code." }; }
}
