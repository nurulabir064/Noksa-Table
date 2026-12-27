# NOKSHA TABLE — Reusable Restaurant Template Baseline

**Project identity:** a fictional premium restaurant concept and reusable starter template. It is not the website of an operating restaurant.

## What the demo represents

NOKSHA TABLE demonstrates a polished restaurant website experience: responsive pages, a sample multi-cuisine menu, dish detail routes, menu search and category filters, a client-side cart with subtotal, and a WhatsApp message builder. The menu, prices, imagery, location references and brand story are sample content.

The public demo must never imply that a real restaurant has accepted an order, confirmed a booking, received a contact message, or processed a payment.

## Current behavior and honest boundaries

| Area | Current behavior | Must not be represented as |
|---|---|---|
| Menu and dish pages | Local sample data and illustrative prices | A verified restaurant menu |
| Cart | Browser-side quantities and subtotal | A stock reservation or final payable amount |
| WhatsApp order action | Opens a prefilled message only when a verified number is configured | An accepted or confirmed order |
| Contact form | Browser-side demo confirmation; no transmission or storage | A delivered message |
| Reservation | Disabled unless explicit environment flags and privacy URL are configured | An active or confirmed booking |
| Payment | No payment integration | A completed or secured payment |
| Admin | No admin dashboard or staff workflow | Operational order management |

The demo WhatsApp destination is intentionally blank until a real client supplies and verifies its number. Do not insert a personal, guessed, or sample number that could receive customer messages.

## Client customization boundary

Keep client-specific public values in src/config/site.js and client-approved menu content in src/data.js. Do not put secrets in browser-delivered files or variables prefixed with VITE_.

Before a client deployment, obtain written approval for:
- Brand name, logo, domain and brand assets.
- Public phone, WhatsApp, email, address, map pin, opening hours and social links.
- Every menu item, price, description, allergen/dietary note and availability rule.
- Image ownership/licensing and permission to publish supplied photographs.
- Delivery and pickup areas, fees, minimums, estimated times, opening windows and order acceptance process.
- Reservation rules, table capacity, lead time, blackout dates, cancellation policy and who handles requests.
- Privacy notice, consent wording, data retention/deletion, staff access and incident contact.

Unprovided values must remain clearly marked as placeholders or disabled. Do not fabricate operating details.

## Release gates

### Template/demo release
- [ ] Sample content is visibly identified as illustrative.
- [ ] Unverified contact destinations are empty and corresponding actions are hidden or safely unavailable.
- [ ] Contact and reservation demo states explain whether information is transmitted or stored.
- [ ] Cart totals are labelled as an illustrative subtotal, not a final quote.
- [ ] All routes, responsive layouts, keyboard paths, images and external links are tested.
- [ ] Automated tests and production build pass.
- [ ] Preview deployment is accessible to the intended reviewer; SSO restrictions are documented rather than bypassed.

### Client launch
- [ ] All client information and assets are approved.
- [ ] Backend, database, admin authentication/authorization, notifications and operational workflows are implemented and tested where required.
- [ ] Privacy, retention, deletion, backup and recovery controls are reviewed.
- [ ] Delivery/pickup and order acceptance rules are implemented and tested.
- [ ] Reservation capacity and confirmation workflow are implemented before enabling submissions.
- [ ] Payment provider, refunds and reconciliation are implemented only if explicitly in scope.
- [ ] Domain, DNS, SEO canonical URLs, sitemap and monitoring are updated.
- [ ] Client signs off on content, policies, QA and handover.

## Engineering safeguards

- Work on feature branches and submit changes through pull requests.
- Keep Production deployment separate from Preview validation.
- Require CI checks and independent review before merging when repository permissions/settings allow.
- Never bypass Vercel Preview SSO or weaken access controls to make a QA result appear green.
- Never enable reservations by changing flags alone; the database, privacy, staff access, notifications, capacity and recovery workflow must first be ready.
- Never claim a deployment, route, image, security header, backup or workflow passed unless the relevant fresh evidence exists.

## Known implementation scope at this baseline

The repository includes a React/Vite frontend, local menu data, cart utilities, a reservation API and SQL schema, validation/rate-limit guards, and automated Node tests. The README remains the source for setup commands and the detailed current limitations. This document defines the reusable-template product boundary; it does not certify the application as production-ready for a client.
