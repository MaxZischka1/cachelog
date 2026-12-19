# Blockline launch review

**Decision • Hold public release.** Use synthetic plans and test identities until the privacy, identity, isolation and recovery checks below pass. This review started at pilot revision `b77eb1c`. Release still requires real email, signed-device and offline recovery evidence.

The intended product requires an account, company approval and a crew assignment. Only a company administrator appoints a crew boss. A planter’s identity comes from that assignment. Offline access resumes an already authorized workspace. Guest entry, local changes of role and manual selection of someone else’s roster identity are outside this design.

## Privacy and backup checks

- Mocked browser accounts exercised cancellation, rejected codes, sole-admin protection, expired proof, a dropped response, successful deletion and reload. Isolated PostgreSQL tests checked identity, session freshness and cascades. The pilot migration is installed and anonymous execution is denied. No real account was deleted.
- Protected exports use scrypt (N=32768, r=8, p=3, random 16-byte salt) and AES-256-GCM. The app still supports explicitly unprotected files. Browser QA checked a fresh profile, an incorrect passphrase, cancellation, repeated restore and a different account. A regression test checks that yesterday’s rate survives a newer plan.
- [ ] Rebuild the native app with expo-crypto. Check large files and memory pressure on older phones, iOS file handoff, missing maps, GPS shutdown and a lost device. Verify real OTP claims, cascading deletion and stale-device access on staging.

## Recovery and onboarding

- Recovery requests an existing email identity only. Browser tests with simulated auth covered invalid codes, re-entry, approval and assignment, and cancelling or confirming revocation of other sessions. Revocation leaves the current session active. Previously issued access tokens and cached offline access can survive until expiry.
- The [operator procedure](../supabase/README.md) requires a confirmed email matching the first administrator’s UUID. Isolated PostgreSQL tests verified wrong identities, duplicate companies and rollback if crew creation fails.
- [ ] Verify the deployed sender and both email templates with real inboxes. Test a replacement phone, including failed delivery, restoring a compatible backup and revoking the old phone. Confirm the old device loses online access after token expiry. Native cached workspaces can remain available without an updated membership decision; test and approve that behavior separately.

## Field sync pilot

- The five field sync functions are deployed to the pilot. Anonymous execution is denied. Isolated PostgreSQL tests covered crew boundaries, repeat uploads, corrections and paginated retrieval.
- Browser QA used simulated accounts and HTTP responses. A planter logged 247 trees, undid that entry, then saved 184 offline. After retry the boss saw 184. An advance plan with a different price left today's earnings unchanged.
- [ ] Configure email delivery, onboard the first company administrator and repeat with two verified accounts on physical devices. Check downloads before airplane mode, restart offline, log and undo, reconnect and confirm the boss receives each change once. Repeat after reassignment.
- [ ] Approve the full-plan audience, including other assignments and rates. Establish retention and deletion for server copies and test recovery from a lost phone. There is no automatic purge.

## Evidence from the account-only revision

- Browser tests with simulated authentication covered pending and unassigned accounts, direct boss and planter links, no settings role control, a verified plan, 278 trees logged, role change, sign-out, withdrawal of access on refresh and rejection of a same-name legacy plan. Tests did not use real email.
- PostgreSQL tests with isolated accounts covered wrong-company requests, promotion, demotion, assignment by exact email, refusal to move existing assignments, roster visibility and withdrawal. The live pilot has both access migrations. Its public functions run as the caller and deny anonymous access.
- Native freshness warnings occur after seven days for planters and one day for bosses. They do not expire previously authorized local field workspaces. The app checks on foreground and every five minutes while active. Determine whether local read/write permissions should differ when verification is stale; test these policies against real shift lengths before rollout.
- Payroll export now asks for confirmation and escapes formula-like text. The source of a plain file remains unverified. The account and workspace checks detect accidental mix-ups but do not give cryptographic proof of origin.
- The in-app data notice covers accounts and field sharing. A published policy, named operator and working support path remain open.

## P0 • Before inviting crews with real data

### 1. Verify email delivery and access boundaries

**Evidence.** [Auth transport](../src/core/account.ts) creates users by email code. [Deployment notes](../supabase/README.md) describe a Canada Central pilot, email templates and custom SMTP. [The second migration](../supabase/migrations/20261215000200_private_operations.sql) separates private functions from public RPCs. [Database tests](../supabase/tests/organizations.cjs) run with simulated identities.

- [ ] **Operations** records the production project ID, region, responsible operator, migration versions and restore test. Inspect the signed app’s target host and public key. Ensure no staging fallback, privileged key, OTP or refresh token appears in shipped configuration, diagnostics or logs.
- [ ] **Auth owner** verifies sender domain and SPF/DKIM/DMARC. Run signup and returning login with external mailboxes on two providers. Check both email templates, expiry, replay, resend, delivery delays, rate limiting and app restart. Confirm enough mail throughput for simultaneous morning sign-ins.
- [ ] **Backend owner** tests real authenticated requests with two companies and two crews in each. Verify denial for anonymous, unconfirmed, pending, rejected, approved-but-unassigned and wrong-company applicants. Deny self-approval, self-promotion, cross-company moves and unauthorized roster reads. Verify an authorized admin can appoint or remove a boss and only that crew’s authorized boss can operate on it. Confirm direct table access is denied. Record actor, target, time and result of administrative changes without storing secrets.
- [ ] **Mobile QA** tries deep links, incoming files, restored backups and stale navigation after logout. None may select another planter by display name, unlock boss tools, restore old permissions or switch identities. Include duplicate names and renamed planters. A verified email establishes who signed in. It does not prove the person owns a plan entry with a matching name.

### 2. Protect field records on shared and lost phones

**Evidence.** [AccountGate](../src/ui/Account.tsx) stores native credentials in SecureStore. The reviewed workspace key depends on the account, company, crew and field role. [Raster imports](../src/ui/planFileImages.ts) use a common Documents/maps directory. [App configuration](../app.json) disables iOS file sharing. [Exports](../src/ui/files.ts) write named temporary files. A separate SQLite filename alone cannot protect every path.

- [ ] **Product and engineering** approve the policy for stale native workspace access (currently no automatic expiry), including whether local records, new writes and sensitive payroll should have different rules. Display when assignment was last checked. Require a fresh server decision for administrative actions. Test revoked access, boss demotion and same-company crew transfer online, after airplane mode and after force quit. Restrict old crew records while preserving recoverable unsent work. Communicate that an offline phone cannot receive an immediate revocation.
- [ ] **Mobile engineering** checks SQLite, backups, imported maps, cached PDFs, downloads, radio bindings, shared queues, exports and recently opened links for account and crew isolation. Disable unnecessary Files access or move sensitive files into protected private storage. Test A → sign out → B → sign out → A with identically named blocks. Repeat with an export or file import already in progress. Verify iOS backup, reinstall and Keychain behavior on a physical phone.
- [ ] **Release owner** upgrades a phone containing the original pilot database. Prove the owner can recover old plans and unsent entries without automatically giving the first new login access to them. Document secure migration, backup restoration, loss of device and what a second device can actually recover. A membership lookup does not restore local plans.

### 3. Control plan, pay and position disclosure

**Evidence.** [Plan files](../src/core/plan/planFile.ts) include prices, planter names, assignments and optional pins. [Raster attachments](../src/ui/planFileImages.ts) embed map bytes. [Payroll CSV](../src/core/tally/csv.ts) includes names, tree counts and earnings. A recipient may retain these copies after leaving the company.

- [ ] **Product owner** approves a field-by-field audience matrix for planters, bosses and administrators. Confirm who should see species rates, individual earnings, precise pin coordinates, free-text notes and other crews’ locations. Remove unnecessary fields from exports. Inspect raw files as well as screens. Limit payroll and backup export to authorized roles and show scope, date and intended recipient before sharing.
- [ ] **QA** reconciles custom counts, undo, repeated imports, missing versus zero tallies, changed prices, day boundaries and rounding against a known payroll sheet. Inspect downloaded files in Numbers and Excel. RFC 4180 quoting alone does not neutralize spreadsheet formulas in imported names. Ensure formula-like text remains literal without changing numeric earnings.
- [ ] **Engineering** tests incorrect company and crew, stale version, duplicate, damaged or oversized imports, missing images, low disk space and interruption during writes. Verify origin and assignment before applying changes. A well-formed file alone conveys no authority. Confirm failure leaves the previous usable plan intact and temporary exports are removed safely after sharing.

## P0 • Before App Store submission

- [ ] **Account deletion.** Validate the Organization flow on signed devices for pending, rejected and assigned users. Test sole-admin handoff and the second device’s continued cached access. Define required retention, redaction and local file removal for remaining data before release.
- [ ] **Privacy and support.** Publish an accessible policy linked in the app and App Store Connect. Document who controls company data, support requests, subprocessors, retention, deletion and transfers. Reconcile App Privacy answers against observed production network traffic, including email, identifiers, memberships, diagnostics, map tile requests and any location or earnings transmitted. Distinguish data processed on-device from data collected by the developer or partners. Provide a verified support destination in the app and [website](../website/) and test the actual link.
- [ ] **Reviewer access.** Provide a working review identity in a synthetic crew and a reproducible way for Apple to complete email authentication without staff intervention. Include instructions for boss and planter paths, a sample plan, offline steps and any hardware requirements. Keep the review backend available. Never ship a universal override code. Explain why company account access is integral to the workflow.
- [ ] **Signed binary.** Validate bundle ownership, distribution signing, version/build numbers, export compliance and aggregated SDK privacy manifests in the submitted archive. [EAS profiles](../eas.json) distinguish development, internal preview and production. Record the exact build tested. [app.json](../app.json) advertises tablet support, so verify iPad layouts and screenshots or revise the supported-device decision before release.

## P1 • Physical field acceptance before claiming support

| Scenario | Evidence required |
| --- | --- |
| Location and Bluetooth | Inspect final Info.plist and Android merged manifest. Request access in context. Test denied, approximate, disabled and later restored permissions. Logging must remain usable. Confirm [foreground GPS](../src/map/useUserLocation.ts) stops in background and stale fixes are visibly identified. Check Android Nearby Devices if shipping Android. |
| Maps and emergency information | Verify attribution and offline-use terms for [map providers](../src/map/style.ts). Download a block, disable all networking and cold-start. Check labels, imported raster alignment, zoom and emergency details with and without cached tiles. Confirm missing maps are clearly identified. Explain that an emergency screen or pin does not summon help. |
| Radio reliability | Complete the [two-phone run](crew-radio.md) with two physical radios. Verify peer keys, wrong crew, changed key, revoked boss, duplicate transmissions, power loss, out-of-range retry, correction and reimport. Compare actual counts on both phones. Distinguish saved receipt, human confirmation and undelivered work. |
| Whole planting shift | On the oldest supported iPhone and a current model, run one full shift without service. Log, correct, restart, reopen yesterday, reconnect and reconcile totals. Record battery, heat, storage, pending entries and any loss. Check large text, VoiceOver, small screens, keyboard dismissal and sunlight contrast. |

**Release record.** For each gate attach the owner, build ID, OS/device, backend revision, sanitized evidence, result and retest date. A browser run, SQL fixture or JavaScript bundle export covers only its own layer. Keep the public release on hold for unresolved P0 items. Disable unverified optional features or limit claims until their physical run passes.

## Primary references

- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) sections 2.1 and 5.1.1 cover reviewer access, privacy, account creation and deletion.
- [Apple account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/) and [App Privacy details](https://developer.apple.com/app-store/app-privacy-details/) guide the submission checklist.
- [Supabase production checklist](https://supabase.com/docs/guides/deployment/going-into-prod) and [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) cover hosted-service preparation.
