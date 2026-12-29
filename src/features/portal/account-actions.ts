"use server";
import { issueAccountToken, revokeActivationTokens } from "@/features/authentication/services/account-tokens";
import { suspendMembership, reactivateMembership } from "@/features/authentication/services/suspend-membership";
import { sendInvitation } from "@/features/authentication/actions/onboarding";
import { revalidatePath } from "next/cache";

export async function manageAccount(membershipId: string, operation: "activate" | "reset" | "revoke" | "suspend" | "reactivate" | "invite") {
  if (!["activate", "reset", "revoke", "suspend", "reactivate","invite"].includes(operation)) return { ok: false, message: "Unable to complete this request." };
  try {
    if(operation==="invite"){await sendInvitation(membershipId);return {ok:true,message:"Mail server accepted the invitation."}}
    if (operation === "suspend") { await suspendMembership(membershipId); revalidatePath("/admin/accounts"); return { ok: true, message: "Membership suspended and sessions revoked." }; }
    if (operation === "reactivate") { await reactivateMembership(membershipId); revalidatePath("/admin/accounts"); return { ok: true, message: "Membership reactivated. Existing credential status is unchanged." }; }
    if (operation === "revoke") { await revokeActivationTokens(membershipId); return { ok: true, message: "Outstanding activation codes were revoked." }; }
    const code = await issueAccountToken(membershipId, operation === "activate" ? "ACTIVATION" : "PASSWORD_RESET");
    return { ok: true, message: "Share this one-time code privately. It will not be shown again.", code };
  } catch (error) { return { ok: false, message: error instanceof Error && error.message === "Cannot suspend the last active administrator." ? error.message : "Unable to complete this request. Check the account status and your access." }; }
}
