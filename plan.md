# Cachelog • Accounts, crews and the planting day

**Historical pilot plan.** The production access model supersedes guest entry, local role selection and company-only database keys in this document. Follow the [current access rules](README.md#accounts-and-field-work) and [release gates](docs/LAUNCH-REVIEW.md).

## What success looks like

A returning planter can open the app in a truck with no signal, see the plan and yesterday’s numbers, start planting and record a load with one numeric entry. At the office, a company administrator can identify a verified applicant, approve them, then place them on a named crew. A person who knows a company name cannot join that crew on their own.

The first release connects identity and membership. The phone remains the source of truth for published plans, private notes, maps and tree counts. Email sign-in on another device will restore the company relationship. The plan archive stays on the original phone until plans are imported on the other device. Communicate this distinction at onboarding and in documentation.

## Starting point and decisions

- Keep the SQLite store, immutable plan versions, append-only log, radio, AirDrop and file import. Use existing tally calculations to avoid counting corrections twice.
- Keep the original database for local use. Allow independent planting through a clearly labeled offline path. This also gives existing pilots access to their old plans after upgrade.
- Choose Supabase Auth and PostgreSQL for the shared directory and approval workflow. A phone-only directory cannot enforce a decision made on another device. A server supporting verified identity and transactions avoids shipping an administrator credential to the phone.
- Use an emailed one-time code. Typing it works across devices and avoids conflicts between email deep links and Cachelog’s existing file links. New and returning users share a single form.
- Treat “sidebar of starts” as a menu with quick starts and account destinations. Put the frequently used screens on the bottom bar so they remain reachable one-handed.
- Keep orange for starting and recording, forest green for context, red for emergencies and destructive actions. Respect system appearance, explicit day/night preferences, safe areas and native iOS tabs.

## Screen map

| Surface | Primary action | Other paths |
| --- | --- | --- |
| Welcome | Send email code | Continue offline, explain configuration or connection failures |
| Verify | Enter code and confirm | Change email, resend subject to rate limits |
| Organization | Select a real company and request access with display name | Check status, sign out |
| Waiting | Refresh membership | Distinguish approval pending, crew pending and rejected |
| Company administration | Review applicants | Add crews, assign approved people, inspect current assignments |
| Plans | Start planting or open a plan | See previous published plans, inspect one without replacing today |
| Days | Review dated records | Drill into a day and handle days with no counts |
| Plant | Add trees using a numeric keyboard | Presets, species, cache, undo, flag, send and finish |
| Map | Find current assignment | Preserve existing controls and offline map behavior |
| Stats | Review progress | Use the same stored records and effective totals as the day view |
| Sidebar | Start planting | Open organization, settings and sign out |

Keep a readable current plan route outside the five tabs. Preserve access to the crew boss dashboard and settings. Confirmation of an assignment should return to logging with the existing confirmation feedback. Incoming files wait for the correct workspace before being consumed.

## Data model and authority

| Record | Ownership and invariants |
| --- | --- |
| Auth user | Supabase verifies the email. UUID is the durable identity. Never accept an arbitrary caller ID from a form. |
| Company | Provisioned by a trusted operator. Names in the picker come from the authenticated directory. |
| Company admin | Explicit relationship between a user and company. Picking crew boss in offline settings conveys no server authority. |
| Crew | Has one company. Names are trimmed and duplicates handled consistently within a company. |
| Membership | One current company per user in this pilot. Includes display name, review state and an optional crew belonging to the same company. |
| Field database | Original local database for offline pilots, separate files keyed by account and company for signed-in work. No silent copy between identities. |
| Session | Keep refresh credentials in native secure storage. Cache minimal workspace identity for offline use. Never persist the OTP, an admin key or roster in the field database. |

### Transitions

1. A verified user with no membership requests a company. A pending record has no crew.
2. Only an admin for that company can approve or reject a pending application. Rejected applicants may request again.
3. Approval alone leaves crew assignment outstanding. An admin picks a crew in the same company. Reject cross-company IDs even when submitted outside the app.
4. Assigned users can enter the field workspace. Company admins can access management without having to approve themselves. An admin role is checked again on every privileged server request.
5. Refresh after changes and on return to the app. A transient outage must not erase field records. A confirmed invalid session returns to sign-in. Signing out clears the active credentials and unmounts the old workspace.
6. Field mode and server privileges are separate. A cached offline session can see local files, never authorize an online mutation. Server revocation cannot retract files already shared to devices.

### Database interface

Use authenticated RPCs, private tables with row security, explicit grants, qualified object names and a constrained search path for privileged functions. Verify the caller’s confirmed email. Restrict roster email disclosure to admins of that company. Validate inputs and transitions inside transactions, including concurrent approvals.

| Operation | Inputs | Result |
| --- | --- | --- |
| directory | current caller | company picker, own status and admin companies |
| request_membership | company, display name | pending application |
| roster | company | crews and members for authorized admin |
| review_member | company, applicant, approve flag | approved or rejected |
| create_crew | company, name | crew available to assign |
| assign_crew | company, user, crew | approved member assigned |

## Delivery sequence and ownership

1. **Integration lead** owns this plan, sign-in and session lifecycle, database selection, navigation, sidebar, configuration and final verification. Establish shared types first.
2. **Database engineer** owns SQL migrations, authenticated functions, access controls, bootstrap instructions and SQL regression tests. Run against isolated PostgreSQL with two companies and distinct users.
3. **Organization UI engineer** owns company search and selection, review status, administrator roster and crew management. Treat network errors as retryable and disable duplicate submissions.
4. **History engineer** owns the Plans landing page, day history and statistics. Read the existing store. Cover empty state, older dates, multiple versions and changes after logging.
5. **Field interaction engineer** owns the planting screen and numeric add flow. Keep successful writes immediate and reversible. Preserve all existing logging safeguards.
6. **Independent QA engineer** exercises the integrated app in a clean browser profile. Capture failures with reproduction steps and rerun after fixes. The integration lead checks auth separately with controlled responses.

Work in parallel after this plan is saved. Keep implementation on feature/field-navigation. Review changes, run checks and push a tested revision without merging the pilot into main.

## Acceptance tests

- [ ] New install gives email and offline choices. Empty input cannot submit. Wrong or expired codes can be retried. Network failure does not claim an email was sent.
- [ ] A user awaiting approval or a crew cannot reach a signed-in workspace from a deep link. Signing out and signing in as someone else does not reveal the prior user’s plans.
- [ ] Anonymous, unconfirmed, ordinary and wrong-company users cannot administer a roster. Test cross-company assignment and assignment before approval.
- [ ] An admin can approve and assign in separate actions. The planter can refresh on a second client to enter the assigned workspace.
- [ ] Existing local records survive upgrade. A returning person can open a previous plan and go back without changing the active assignment.
- [ ] Log a custom count, undo it, check today, history and stats. Reject zero, fractions, empty text and duplicate taps. Finishing returns to Plans.
- [ ] Check a short phone in both appearances. Keyboard must not obscure submit. Keep Emergency visible during field work.
- [ ] Typecheck, run Jest, compare lint with baseline, export the native bundle. Validate native-only behaviors on a signed iPhone build before rollout.

## Deployment, recovery and follow-up

Create a staging Supabase project, review migrations, run access tests and seed a real company with a verified first administrator. Configure both email templates with the token and configure a production email sender with appropriate rate limits. Set the project URL and publishable key at build time. No service-role key belongs in Expo. Run two-device acceptance with real mail before inviting a crew. Until configured, label the unavailable service and keep offline use working.

If the service fails, preserve SQLite and let already authorized devices keep recording. For rollback, keep the original pilot database and retain the new per-user files. Export field data before switching builds. Avoid dropping live membership tables to undo a UI release.

Future work needs separate product decisions on cross-device plan sync, company retention of employee data, account deletion, company transfers and how to handle revoked offline copies. A future sync protocol should deduplicate by immutable version and log IDs, preserve corrections and test conflicting imports.

## Research references

- [Supabase passwordless email](https://supabase.com/docs/guides/auth/auth-email-passwordless) covers the template token and email verification flow.
- [Session lifecycle](https://supabase.com/docs/guides/auth/sessions) explains short-lived access tokens and refresh rotation.
- [PostgreSQL row security](https://supabase.com/docs/guides/database/postgres/row-level-security) and [database functions](https://supabase.com/docs/guides/database/functions) guide grants, search paths and caller checks.
- [Expo SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/) and [SQLite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/) cover credential storage and named databases.
- [Expo Router native tabs](https://docs.expo.dev/router/advanced/native-tabs/) and [protected routes](https://docs.expo.dev/router/advanced/protected/) describe navigation and client-side gating.

## Account delivery and return counts

A boss publishes to verified planters listed in the plan. Queue publication with the SQLite version write, preserve file sharing as a fallback and retry after reconnect. Deliver only within the authenticated company and crew. Check the roster at the server. Reject conflicting publications and isolate accounts after transfers. An incoming future plan must leave today's assignment usable. Save pictures locally, expose pending work and failures, and allow manual retry. Auto-sync only bag-ups, corrections to those bag-ups and plan acknowledgments. Keep payroll decisions local.

1. Database engineer implements private tables and checked RPCs and tests cross-crew, duplicate and correction cases.
2. Storage engineer adds a durable local publication queue and per-workspace checkpoints.
3. Publication engineer wires verified publishing and explicit file fallback into the boss experience.
4. Integration lead builds plan transport, scheduling, local activation and status.
5. Counts engineer implements upload, return and idempotent merge.
6. QA exercises reconnection, plan access, next-day delivery and corrected counts with separate accounts.

Use foreground polling and focus checks. Closed-app push delivery requires additional native work. Test with controlled identities before any real data. Keep the existing offline tools available on failure.

## Account recovery and first company

Keep ordinary email enrollment. Add a separate recovery flow that never registers a new address, binds the returned session to the entered email and explains which data stays local. Allow a verified user to revoke other sessions with explicit confirmation. Keep a retry path when secure storage is unavailable. Clarify company selection and approval status. Provision the first administrator only after operator verification of email and UUID. Test with isolated identities, then check real mail and two signed devices before release.

## Privacy, account deletion and recovery

1. Make deletion available in Organization regardless of approval. Require a new email verification for the current identity and final explicit consent. Verify a recent OTP session on the server. Prevent last-admin removal under concurrent requests. Delete the sign-in identity, sessions and company access. Keep shared business records separate and disclose their retention.
2. Explain consequences before deletion, including local files, offline copies and the limits of recovery. Provide controls over location and clarify data sharing. Keep current-device sign-out separate.
3. Protect backups with optional passphrase encryption and authenticated decryption. Preserve legacy file imports, enforce account and workspace checks, avoid accidental disclosure and test corruption, mismatches and repeated restores.
4. Test with isolated PostgreSQL identities and mocked browser accounts. Never test deletion on real accounts. Verify both mobile bundles and record any remaining physical-device and retention work before release.

## Field reliability and submission readiness

Track backup reminders per workspace. Show queues and failures before sign-out. Recover interrupted field writes without duplicating counts. Exercise the offline flow and inspect the Expo release configuration against App Store submission requirements.

## First crew rollout

Run six tracks together. Add verified email invitations for company-approved crews. Check offline tile recovery, audit payroll and improve glove-friendly field controls. Review Supabase privileges and indexes. Exercise the integrated app with isolated accounts and simulated connection loss before publishing changes.
