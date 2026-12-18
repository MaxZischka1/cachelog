# Enable company accounts

The bundled public configuration targets the Cachelog pilot in Canada Central. Check the migration history before rollout. Crew roles require [the third migration](migrations/20261215000300_crew_roles.sql). For a separate environment, follow the steps below. The service stores email identities, companies, crew assignments and application names. The fifth migration enables cloud delivery of published plans, including map attachments and notes, and the return of bag-ups, corrections and confirmations. A second device can retrieve authorized plans. It cannot restore all private field data from the service.

## Configure Supabase

1. Run [all migrations](migrations/) once in filename order as the project database owner in the SQL editor. Enable the Data API for `public`. Keep `cachelog_private` outside its exposed schemas. Only the public RPC wrappers need client access.
2. For code-based sign-in, enable email signups and **Confirm email** under Authentication. Disable anonymous sign-ins. In **Confirm signup** and **Magic Link**, use the [email code template](templates/email-code.html) for both bodies with subject **Your Cachelog sign-in code**. The same template covers first enrollment, returning users and recovery. Leave the token placeholder intact. Configure custom SMTP with a verified sender before inviting a crew. Supabase's default mailer limits recipients and throughput. Review code expiry and rate limits.
3. Set these values in the Expo project's local `.env.local` or corresponding build environment, then restart Expo or rebuild. Use the project URL without a path.

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME
```

These values are embedded in the app. Never paste a secret key, service role key, database password or SMTP credentials into any Expo variable.

## Provision a company

1. Confirm with the planting company who should administer it. Have that person sign in once with email. In Authentication, check the confirmed email and copy the matching user UUID.
2. Open a private copy of [provision-company.sql](provision-company.sql) in the SQL editor. Replace the four initial values with the quoted UUID, confirmed email, company name (1–120 characters) and first crew name (1–80 characters). Double any apostrophe inside a SQL string. Keep the filled copy out of version control.
3. Run the entire statement as the database owner. It creates the company, first administrator and first crew together. A mismatched identity, unconfirmed email, invalid crew or duplicate company name rolls back the operation. On a duplicate, check the existing organization with the operator before continuing. This script never adds an administrator to an existing company.
4. Refresh the administrator's directory and confirm that the company and first crew appear. The administrator receives no automatic field assignment or crew boss privileges.

On a second device, sign in with a different email and request the company. Check that the administrator sees the verified email, approves the request and assigns the crew in separate steps. Refresh after each step on the applicant's device. A rejected applicant can apply again. Pending and approved applicants cannot join another company.

To revoke admin rights, delete only the matching row from `cachelog_private.admins` using both IDs in the SQL editor. This takes effect for subsequent server actions. Membership is separate. Revocation cannot withdraw files already shared to a phone.

## Crew invitations

In Organization, open the company roster, choose **Invite a planter**, enter their email, choose a crew and confirm. This grants company approval for that crew when the recipient accepts. Tell the planter which email to verify. Invitations appear in the app and expire after seven days. A new invitation from the same company to the same address replaces the earlier one. Administrators can cancel outstanding invitations from the roster.

Recipients sign in with the matching email, enter their crew-list name and choose **Join crew**. Existing assignments require an administrator to manage them through the roster.

## Crew roles

An administrator approves a request, assigns a crew and can then promote an assigned member to crew boss. Existing members default to planter. Administrator permissions remain separate. An administrator without a crew assignment can manage the company.

A crew boss can list names and account IDs of approved planters on their own crew. They can enter the exact verified email of an approved, unassigned planter from the same company. Matching ignores case and surrounding spaces. The response omits account details and eligibility. Refresh the crew list to see who joined. Bosses cannot move an assigned planter or grant approval.

Removing a crew assignment also removes boss privileges. The person remains approved by the company and can receive a new assignment, including by email. This action cannot erase previously delivered field data.

For offboarding, use **Withdraw approval**. The [fourth migration](migrations/20261215000400_withdraw_approval.sql) clears the crew and resets the field role. A crew boss cannot add the person again without a new application and company approval. Revoke any separate company administrator grant as well. Offline phones can retain field access until verification expires. Previously exported copies cannot be withdrawn.

## Field sync

Run [the field sync migration](migrations/20261215000500_field_sync.sql) after the membership migrations. Keep the private schema unexposed. The app supplies the expected crew UUID on requests. The server derives identity, company, crew and role independently from the authenticated account. A changed assignment invalidates requests from a stale workspace.

- A crew boss can publish a plan to verified planters on the same crew. Each block belongs to one crew. A repeated version must be identical apart from its export timestamp. A recipient gets the entire plan, including other roster names, assignments and any included prices or maps. Check company permission to share these details.
- Planters can list and download the latest published version per block and day if still listed. Previous downloads may persist on a device. Publish a replacement when assignments change.
- Planters can send their own counts, corrections targeting their own bag-ups and acknowledgments of published versions. Bosses on that crew can retrieve them in pages of 100. Entry IDs make retries safe. A block row lock serializes writers so a completed page cannot skip an earlier in-flight transaction.
- Published JSON is limited to 12 MiB and count batches to 100 entries and 1 MiB. Check upstream request limits in staging. There is no automatic retention purge. Establish a deletion and retention process for stored publications, attachments and counts before field rollout.

Apply [migration seven](migrations/20261217000700_counts_after_reassignment.sql) after field sync. A planter still on the crew who was taken off the newest plan for a block can then send the counts they logged there before the change. Without it, those bag-ups fail with "Block unavailable" on every sync.

Migration eight adds an online copy of each crew boss phone (`save_phone_backup`, `list_phone_backups`, `fetch_phone_backup`). A boss phone's own tallies, corrections and pins exist nowhere else, so a lost phone used to lose the season's payroll records. The copy is the app's whole-phone backup without map pictures, capped at 10 MB. It is keyed by account, crew and phone ID, so a replacement phone's empty first upload never overwrites the lost phone's copy; the five most recent phones are kept. Only the owner can list or download a copy, and only while they are a crew boss on that crew. Deleting the account deletes its copies. Restoring uses the normal backup restore, which only adds missing records.

Apply [migration nine](migrations/20261217000900_crew_pins_sync.sql) before shipping an app build that sends pins online. Planters can then send their own crew pins, pin resolutions and piece status (Planting, Done) with their counts, and delete or reopen their own pins, so a crew boss sees a "Cache low" or "Hazard" pin without a radio or a shared file. Until it is applied, the app still sends counts first, but planter phones show a sync error for the pins.

## Account deletion and handoff

Apply [migration six](migrations/20261215000600_account_deletion.sql) after field sync. The client verifies a new email code. The parameterless deletion function requires a matching confirmed identity and an active session with OTP proof issued within five minutes. It deletes the caller’s Auth record and cascading sessions, memberships and administrator grants. It also removes the delivery address from publication recipients. Shared plan JSON and count records still include identifiers, names and work history. No retention period or purge policy has been established. Set these with the operator before inviting crews.

A sole administrator must arrange a handoff for each company. Verify the replacement’s authority independently. As the operator, match their confirmed email and UUID in Authentication and check the existing company UUID. Add that pair to `cachelog_private.admins` and have the replacement refresh and confirm roster access before the outgoing administrator retries deletion. Never use company provisioning to take over an existing organization.

Use disposable staging accounts to test deletion and verify that a second device loses access after its cached grant expires. If a response is interrupted, use **Recover account** to check the original identity before starting a new signup.

## Local regression test

Run from the repository root with Node and npm. PGlite runs PostgreSQL in memory. The test creates isolated roles and stand-ins for Supabase's auth users and JWT identity. It never contacts a live project. Email delivery, token issuance and HTTP routing still need the staging test above.

```sh
test_dir=$(mktemp -d)
npm install --prefix "$test_dir" --no-save @electric-sql/pglite@0.6.3
NODE_PATH="$test_dir/node_modules" node supabase/tests/organizations.cjs
NODE_PATH="$test_dir/node_modules" node supabase/tests/crew-invitations.cjs
NODE_PATH="$test_dir/node_modules" node supabase/tests/provision-company.cjs
NODE_PATH="$test_dir/node_modules" node supabase/tests/account-deletion.cjs
NODE_PATH="$test_dir/node_modules" node supabase/tests/phone-backups.cjs
NODE_PATH="$test_dir/node_modules" node supabase/tests/crew-pins.cjs
```
