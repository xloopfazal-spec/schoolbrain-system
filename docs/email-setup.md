# Authentication email and school onboarding

For a fresh Windows checkout, download the Windows archive for your architecture from the [official Mailpit installation page](https://mailpit.axllent.org/docs/install/). Verify the release checksum, extract the executable to a local tools directory and run it there with `--listen 127.0.0.1:8025 --smtp 127.0.0.1:1025`. Each PC has its own inbox. A tools directory outside the repository survives `npm ci`. If using the existing ignored package cache instead, the command is:

```powershell
.\node_modules\.cache\mailpit\mailpit.exe --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025
```

Start a second terminal for `npm run dev`. Open the local inbox at http://127.0.0.1:8025. The private development environment uses EMAIL_PROVIDER=mailpit, SMTP_HOST=127.0.0.1, SMTP_PORT=1025, EMAIL_FROM=accounts@example.com and APP_URL=http://localhost:3000. On another computer obtain the Windows binary from https://mailpit.axllent.org/docs/install/. Mailpit captures messages on that computer. Use synthetic addresses for development. Access to its inbox can authorize password resets for test accounts.

For external delivery, configure a verified sender domain with your transactional SMTP provider. Set EMAIL_PROVIDER=smtp, SMTP_HOST to its submission host, SMTP_PORT to 465 for implicit TLS or 587 for STARTTLS, SMTP_USER and SMTP_PASSWORD to its private credentials, EMAIL_FROM to the verified sender and APP_URL to the public HTTPS origin. Restart the application. Confirm delivery using an authorized mailbox before enabling production onboarding. Institutional ownership must be independently verified before entrusting a new school with real student data.

Registration collects an email, name and passphrase. The email opens the school wizard. Completing the wizard requires the original password and the unexpired mailbox link. The final transaction provisions a fresh school, academic year, identity, membership, ADMIN role and credential. Duplicate emails and school codes cannot attach a registration to an existing school.

Existing principals sign in by school ID, open Account email, confirm their current password and open the verification link in the same signed-in browser. Successful confirmation revokes previous sessions. Principals can add members in Manage accounts. For students without email, issue a private activation link after in-person identity verification. Deliver it privately. Guardian access continues to depend on explicit school-scoped student links.

Email links carry their token in a URL fragment, which the browser removes after reading. PostgreSQL stores the digest. Opening a link alone does not consume it. Each email challenge expires after 30 minutes. Schedule regular deletion of expired challenges, particularly pending registration password hashes. Mailbox acceptance is distinct from final external delivery.

Browser checks against a running development server and local Mailpit:

```powershell
node scripts/auth-browser.mjs
node --conditions=react-server --import tsx scripts/auth-onboarding-browser.ts
```

The visual test uses Microsoft Edge through Playwright and writes screenshots to test-results/auth.
