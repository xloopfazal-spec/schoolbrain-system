# Authentication design proposal

## Implementation status

The core uses `next-auth` 4.24.15 Credentials, existing membership records, Argon2id and database-backed login counters. Administrator-authorized token issuance and single-use activation and recovery consumption are implemented as server-only services; delivery and user interfaces remain future work. See [authentication-security.md](./authentication-security.md) for controls and remaining release blockers. The recommendation below records the preceding design investigation.

## Recommendation

Use a school-scoped identifier plus password for student and staff sign-in: `schoolCode + schoolLoginId + password`. Use the existing `SchoolMembership` as the scope and identifier source. Keep the current `User.email` optional and do not fabricate student email addresses.

The current Better Auth username plugin is not a fit for this flow: it adds username sign-in to Better Auth’s email/password authenticator, while sign-up still requires email. Better Auth’s current core user schema also requires an email address. A separate Better Auth user table would not solve that requirement for students without email.

Evaluate Auth.js Credentials as the leading candidate for a custom school-ID sign-in flow. Its official provider accepts arbitrary credential fields, but credential users are not automatically persisted and it requires JWT sessions. The project would need to provide password verification, rate limits, recovery, audit events, and the link from the authenticated identity to SchoolBrain’s `User` and membership records. Do not use a Prisma adapter for a hypothetical credential flow until its schema requirements are checked against nullable email.

## Proposed schema additions, not implemented

Add an `AuthCredential` (or equivalently named) model in a later reviewed migration, related to one `SchoolMembership` by a unique membership key. Store only a vetted password-hash encoding and metadata such as `credentialStatus`, `passwordChangedAt`, `mustChangePassword`, `failedAttemptCount`, and `lockedUntil`. Never store plaintext, reversible encryption, or demo passwords. If separate auth identity rows are needed by the chosen library, link them to the existing `User` rather than duplicating school profiles.

Keep school-scoped login IDs unique by `(schoolId, schoolLoginId)`. Resolve the school and membership together, then check that both the user and membership are active before issuing a session. `PENDING`, `SUSPENDED`, and `INACTIVE` memberships must not authenticate. The current demo memberships have no credential records and are not usable login accounts.

## Activation and recovery

- A principal or authorized administrator verifies the student or guardian through the school’s established process, then activates the membership and issues a one-time activation/reset path. Log who performed the action.
- Students without email recover access through a principal-managed identity check or a verified guardian according to school policy. Do not send reset material to an unverified contact or display whether a login ID exists.
- Parents and staff may use a verified email reset flow when they have a real, verified address. Email is optional at the school-profile level.
- Store reset tokens only as hashes, set short expirations, make them single-use, rate-limit requests, and audit issuance, completion, and administrator resets.
- Account suspension must take effect promptly. Use short-lived sessions and check the current user/membership status in the server-side data-access layer; JWT claims alone must not preserve access after suspension.

## Session and authorization requirements

Use secure, HTTP-only, same-site cookies, TLS, CSRF protections appropriate to the selected framework, session rotation, short idle and absolute expiry, and sign-out/revocation controls. Do not put passwords, hashes, reset tokens, guardian permissions, or sensitive profile fields in the browser session. Treat client role claims as display hints only.

All server actions, route handlers, page data access, exports, and file downloads must call a server-only data-access layer. That layer must derive the user and active school membership from the verified session and enforce school scope, role, ownership, assignment, enrollment, and guardian permission for each operation. In particular, an emergency-contact link grants no portal access; guardian academic and financial access are separate explicit checks. Re-check suspended/inactive memberships before returning protected data.

Use generic failed-login and recovery responses, per-account and per-network rate limits, safe audit logs without passwords or tokens, and monitoring for credential stuffing. Use a maintained password-hashing library with an appropriate Argon2id configuration after a compatibility review; do not implement hashing primitives manually.

## Unresolved decisions for the authentication milestone

Confirm Auth.js Credentials support and current Next.js 16.5 integration in a small isolated prototype; verify its JWT/session expiry and callback behavior. Decide on the vetted hash and rate-limit providers, administrator identity-proofing policy, parent reset channel, session revocation mechanism, and audit retention. Reassess Better Auth only if its official schema or a maintained supported integration adds a genuine no-email school-ID flow. Do not add authentication dependencies or schema as part of this data-seeding milestone.

## Official references

- [Better Auth core database schema](https://better-auth.com/docs/concepts/database)
- [Better Auth username plugin](https://better-auth.com/docs/plugins/username)
- [Better Auth email and password flow](https://better-auth.com/docs/authentication/email-password)
- [Auth.js Credentials provider](https://authjs.dev/getting-started/authentication/credentials)
- [Auth.js Credentials reference](https://authjs.dev/reference/core/providers/credentials)
