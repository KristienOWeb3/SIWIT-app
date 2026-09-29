# SIWIT app — project guide

Current state: browser-local presentation prototype, 29 September 2026. Caritas University, students, workplaces, training records, codes, notifications and billing states shown in the demo are fictional. The university has not endorsed this prototype.

## Start here

- [Product and delivery plan](siwes-platform-product-plan.md): intended flow, role rules, release phases and outstanding decisions.
- [Project and business brief](SIWIT-project-business-brief.md): complete role flows, revenue model, launch architecture, operating costs, Gemini plan, security controls and rollout economics.
- [Presentation-ready business brief PDF](output/pdf/SIWIT-project-business-brief.pdf): formatted version for sharing with institutions, workplaces and prospective partners.
- [Reusable build prompt](siwes-platform-build-prompt.md): implementation guidance and verification expectations.
- [Institution logbook template contract](siwes-platform-logbook-templates.md): future optional school-specific formats, versioning and ownership.
- [OPay test scaffold](siwes-platform/BILLING.md): server-side integration instructions. The dashboard billing button only simulates a payment.

Dated files in `.omx/plans/` record earlier implementation passes. The three documents above and this current-state guide take precedence when a dated plan conflicts with them.

## What the prototype currently shows

Run `cd siwes-platform`, install the existing dependencies if needed, then run `npm run dev`. The public pages are `/`, `/about`, `/services` and `/products`. `/sign-in` and `/sign-up` are separate demo flows. `/student`, `/workplace` and `/institution` are distinct role dashboards. `/itf` and `/admin` are previews, not official integrations. The requested domains are future deployment targets and have not been configured here.

The demo sign-in screen lists separate fictional emails for each role. It displays its verification code on screen; no email is delivered. Dashboard records, supervisor logbook answers, uploaded photos, signatures and role-switching state live in this browser, so another device will not see them. The Profile page in each role contains a **Demo only** switcher for the three dashboards. On mobile, Student opens Profile from the top-left photo; Workplace and Institution use **Menu → Profile**.

Student chooses a course-related desired workplace, the business accepts or declines, Student selects the branch, and the named supervisor confirms the training. The institution does not approve that choice. The student records work and an attendance claim together each day. Skills or tools is optional; an arrival time is entered explicitly. The supervisor confirms or disputes attendance and reviews submitted work. The current print layout is the typed Caritas sample and appears to Student after completion. Workplace's **Logbook questions** page has no print control; its answers feed that student's later printout in the same browser. User-facing photo uploads are called **Work photos**. The demo requires at least one photo for each worked week and rejects reuse across weeks by filename or image content; it cannot verify that a photo depicts real work.

The current floating mobile bar has three labelled items in a dark capsule and a separate labelled round item. Workplace and Institution use a Menu page for the remaining destinations. The public site uses the supplied font with a readable fallback, cream and pale blue surfaces, a dark sidebar, and doubled page-edge spacing.

## Still requiring backend work

Real OTP delivery and secure sessions; independent institution/business owner verification and invitations; tenant and branch authorisation; durable rosters, entries, photos and signatures; private institution reports; actual OPay test checkout and payment verification through a configured merchant; institution-specific logbook publishing; AI-assisted summaries; and downloadable `.pptx` generation. The repository includes some server routes and an OPay scaffold, but the browser demo does not use them as a production identity or payment boundary. Do not present the on-screen code, simulated 365-day entitlement, local supervisor answers or browser print output as an official record.

Before live use, confirm institution participation and authority, ownership of `siwit.com.ng`, plus the school's current change-of-training-center and logbook rules. Do not imply ITF affiliation without an agreement.
