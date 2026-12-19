# Blockline • 2027 pilot plan

Blockline is the working brand; complete trademark and domain checks before public launch.

**Objective:** Secure two supervised pilot crews before investing in optional hardware. No outreach has been sent; no customers or pricing are confirmed.

## Ideal first customer
A Canadian planting contractor with a willing crew boss, regular map-based planning and end-of-day reconciliation, an iPhone-compatible pilot crew, and an existing parallel payroll process. Start with one crew rather than a company-wide migration. The buyer is operations/company management; boss is champion; planters must benefit independently.

## Initial target list (public company contact routes)

Public sources checked December 19, 2026. Rank is a hypothesis based on fit, not verified buying intent. Approach operations/supervision with a request for a short discovery conversation; verify routes before contacting.

| Priority | Contractor | Region | Target role / reason | Public route and source |
| --- | --- | --- | --- | --- |
| A | Padoin Reforestation | BC / AB | Owner/supervisor; technical planting specifications | [Company](https://www.padoinreforestation.com/) · [WFCA listing](https://wfca.ca/directory%20listing/padoin-reforestation-inc/) |
| A | ABBA Reforestation | BC | Owner/supervisor; smaller contractor may be appropriate for one-crew pilot | [WFCA company listing](https://wfca.ca/directory%20listing/abba-reforestation-ltd/) |
| A | Taiga Reforestation | BC | Operations lead; directory emphasizes field standards and communication | [WFCA company listing](https://wfca.ca/directory%20listing/taiga-reforestation/) |
| A | Folklore Contracting | Prince George, BC | General manager or crew supervisor; reforestation and silviculture | [Company contact](https://www.folklorecontracting.ca/contact.html) · info@folklorecontracting.ca |
| A | Dynamic Reforestation | Williams Lake, BC | General manager/project manager; remote planting operations | [Official contacts](https://dynamicreforestation.com/dynamicContact.html) · info@dynamicreforestation.com |
| B | Timberline Reforestation | BC | Owner; planting contractor | [WFCA company listing](https://wfca.ca/directory%20listing/timberline-reforestation-ltd/) |
| B | Summit Reforestation | Smithers, BC | Operations or crew supervisor; multiple services and established planting teams | [Official contact](https://www.summitplanting.com/contact) · info@summitreforestation.com |
| B | Zanzibar Holdings | BC | General manager; planting and forestry consulting | [WFCA listing](https://wfca.ca/directory%20listing/zanzibar-holdings-ltd/) · info@zanzibar.ca |
| B | Brinkman Reforestation | Western Canada / Ontario | Regional operations manager; established company, longer procurement likely | [Official contact](https://www.brinkmanreforestation.ca/contact) |
| B | Outland | Ontario | Planting operations lead; existing Canadian planting operation | [Official contact](https://www.outlandplanting.ca/contact) |

Additional sourcing: [WFCA contractor directory](https://wfca.ca/membership/member-directory/?directory_type=contractor-member&view=list). Research more only after the initial conversations. Do not harvest personal contact details or send automated marketing. Confirm Canada's applicable commercial-email requirements, permission and opt-out process before outreach. Prefer introductions and appropriate business inquiry channels.

## Discovery email draft (personalize)
Subject: Question about how your crews plan and reconcile blocks

Hi [name],

I'm Max, a McGill electrical engineering student working on Blockline, an offline-first tool for tree-planting crews. I'm trying to understand how crew bosses distribute piece and cache assignments and reconcile daily tallies when there is limited service.

Would you or a crew boss have 15 minutes to walk me through how your crew currently does this? I'm not asking you to switch systems. I'd like to learn where the real friction is and, if relevant, show a pre-release demo for feedback.

Thanks,
Max Zischka

Before sending: include verified business contact and required identification/opt-out information; do not represent an existing customer or claim proven savings. Stop if the recipient declines.

## Discovery conversation
1. Walk me through tomorrow's block planning from receiving the map to the morning brief.
2. What changes during the shift, and how do people learn about them?
3. What happens when a cache is short or a planter logs the wrong number?
4. How does your boss reconcile the day's numbers, and what is payroll's required format?
5. What happens to records if a phone breaks? Which devices do your planters have?
6. Who decides to trial tools? What would a one-crew pilot need to demonstrate?

## Demo run (2 minutes; use synthetic data)
- 0–30s: a crew boss imports a forestry map, creates pieces and assigns caches.
- 30–55s: review and publish a numbered plan with verified demo accounts.
- 55–85s: planter opens the plan, disables network, logs a load, undoes a mistake.
- 85–110s: reconnect; distinguish server receipt from boss retrieval. Show exception and tally review.
- 110–120s: show backup and explain supervised pilot; never call the demo real-world validation.

## Synthetic story for the website and QA
18 fictional planters, ten pieces, six caches, three species, 15 planters reporting 42,850 total trees, 16 plan confirmations, an illustrative 350-tree remaining cache and 240-tree tally difference. The website is a clearly labeled concept, not a live customer dashboard. The reproducible fixture in `src/core/plan/pilotFixture.ts` exercises the real plan and tally logic, including those values. Build a signed-device synthetic crew with matching test account IDs before recording screenshots. Existing offline/demo fixtures predate account access and should not bypass authorization.

## Proposed trial
One crew for an initial supervised period with Friday check-ins, onboarding before field use, existing tally and map workflow kept in parallel. No radio required. Native tests, authorization, recovery and map checks are gates in LAUNCH-REVIEW.md. Exit if records cannot be reconciled.

Track: activation rate, percentage of shifts with complete submissions, minutes per evening planning/reconciliation, missing or duplicate records, battery at end of shift, map issues, number of support requests and whether boss/planters voluntarily want to continue. Define pre/post baseline first. Agree pricing only once buyer value and support burden are understood.

Pricing hypothesis for interviews: free for planters, CAD $49–99 per active crew/month or seasonal company agreement; no public pricing promise yet. Planter Pro currently lists a $29/month crew boss tier ([source](https://planterpro.app/)). Avenza provides offline forestry maps ([source](https://store.avenza.com/pages/forestry)). Blockline's differentiation hypothesis is the combined versioned map, cache assignment and reconciliation workflow, not counting alone.

## Funnel
Track contacted → reply → discovery completed → demo requested → qualified pilot → signed pilot → active crew. Start with ten tailored introductions, not bulk email. Enter notes only in a private operator-owned tracker; never put actual prospect responses, personal data or crew records into this public code repository.
