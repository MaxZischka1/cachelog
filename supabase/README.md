# Enable company accounts

The bundled public configuration targets the Cachelog pilot in Canada Central. Check the migration history before rollout. Crew roles require [the third migration](migrations/20261215000300_crew_roles.sql). For a separate environment, follow the steps below. The service stores email identities, companies, crew assignments and application names. The fifth migration enables cloud delivery of published plans, including map attachments and notes, and the return of bag-ups, corrections and confirmations. A second device can retrieve authorized plans. It cannot restore all private field data from the service.

## Configure Supabase

1. Run [all migrations](migrations/) once in filename order as the project database owner in the SQL editor. Enable the Data API for `public`. Keep `cachelog_private` outside its exposed schemas. Only the public RPC wrappers need client access.
2. For code-based sign-in, enable email signups and **Confirm email** under Authentication. Disable anonymous sign-ins. In **Confirm signup** and **Magic Link**, use a code in each email body, for example `<p>Your Cachelog sign-in code is {{ .Token }}</p>`. Configure custom SMTP with a verified sender before inviting a crew. Supabase's default mailer limits recipients and throughput. Review code expiry and rate limits.
3. Set these values in the Expo project's local `.env.local` or corresponding build environment, then restart Expo or rebuild. Use the project URL without a path.

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME
```

These values are embedded in the app. Never paste a secret key, service role key, database password or SMTP credentials into any Expo variable.

## Provision a company

Have the intended administrator sign in once by email. Verify their authority with the company and check the email and user UUID in Authentication. Being a crew boss on a device does not grant administrative rights. A trusted operator can then run this block in the SQL editor, replacing all three placeholders. It creates a new company and its first administrator together. Existing company names fail rather than granting permissions to an existing organization by mistake.

```sql
do $$
declare
  admin_id uuid := 'REPLACE_WITH_VERIFIED_USER_UUID';
  admin_email text := 'admin@example.org';
  new_company uuid;
begin
  if not exists (select from auth.users where id = admin_id
                 and email = admin_email and email_confirmed_at is not null) then
    raise exception 'Check the administrator identity first.';
  end if;
  insert into cachelog_private.companies (name)
    values ('Replace with planting company name') returning id into new_company;
  insert into cachelog_private.admins (company_id, user_id)
    values (new_company, admin_id);
end;
$$;
```

Refresh the administrator's directory and create a crew. On a second device, sign in with a different email and request the company. Check that the administrator sees the verified email, approves the request and assigns the crew in separate steps. Refresh after each step on the applicant's device. A rejected applicant can apply again. Pending and approved applicants cannot join another company.

To revoke admin rights, delete only the matching row from `cachelog_private.admins` using both IDs in the SQL editor. This takes effect for subsequent server actions. Membership is separate. Revocation cannot withdraw files already shared to a phone.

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

## Local regression test

Run from the repository root with Node and npm. PGlite runs PostgreSQL in memory. The test creates isolated roles and stand-ins for Supabase's auth users and JWT identity. It never contacts a live project. Email delivery, token issuance and HTTP routing still need the staging test above.

```sh
test_dir=$(mktemp -d)
npm install --prefix "$test_dir" --no-save @electric-sql/pglite@0.6.3
NODE_PATH="$test_dir/node_modules" node supabase/tests/organizations.cjs
```
