"use client";
import { useActionState } from "react";
import { provisionMember } from "../authentication/actions/onboarding";
export function ProvisionForm() {
  const [message, submit, busy] = useActionState(
    async (_: string, data: FormData) => provisionMember(data),
    "",
  );
  return (
    <details className="my-5 rounded-xl border bg-white p-4">
      <summary>Add school member</summary>
      <form className="school-form mt-4" action={submit}>
        <label>
          Full name
          <input required name="name" />
        </label>
        <label>
          Email (optional)
          <input name="email" type="email" />
        </label>
        <label>
          Role
          <select name="role">
            <option value="STUDENT">Student</option>
            <option value="TEACHER">Teacher</option>
            <option value="PARENT">Parent</option>
          </select>
        </label>
        <button disabled={busy} className="school-primary">
          Create member and invite
        </button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
