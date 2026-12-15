# LeadHunter Corporate Services — Client Workspace Design

## Confirmed service scope
- Social media marketing
- Facebook / Instagram Ads
- Graphic design / Posters
- Complete company branding
- YouTube management

## Commercial model
Support both **Per Project** and **Monthly Retainer** contracts. Each project stores its agreed deliverable target, dates, agreed amount, advance and payment status. A mixed contract can include a one-time branding package plus recurring monthly marketing.

## Client dashboard
1. **Overview cards:** total deliverables, completed, in production, awaiting client review and pending.
2. **Progress bar:** completed deliverables / agreed target. Show counts and percentage; do not count pending approvals as completed.
3. **Project selector:** separate client projects and monthly periods.
4. **Approval inbox:** preview link, platform, due date, caption/copy, revision count, feedback history, Approve and Request Revision actions.
5. **Content calendar:** planned dates, channel, format and published URL.
6. **Reports:** deliverable totals and verified campaign metrics (views, reach, engagements, clicks), each with a source label and last-updated time.
7. **Billing:** agreed amount, advance, balance and payment state. Admin verifies transfers manually; never infer that a payment is complete.

## Admin / delivery team workspace
- Create a project and assign it to a client account.
- Set service scope, contract model, quantity, dates and commercial terms.
- Add deliverables and update status: Pending → In Production → In Review → Approved → Published / Delivered.
- Upload or paste preview/final asset links; record client revision requests and publish URLs.
- Enter campaign metrics only from platform analytics or client-supplied/verified reports.
- Add a period report summary and update invoice/payment state.

## Approval rules
- Clients can read only their own projects and deliverables.
- A client can submit an approval decision only for a deliverable currently in **In Review**.
- Client decisions are recorded in an append-only approval history; only admins update delivery status.
- Admins alone create projects, assign ownership, edit deliverables, enter metrics and publish reports.

## Supabase setup
Run `corporate-services-schema.sql` in the Supabase SQL Editor after the existing LeadHunter schema and public-forms migration. This creates the database foundation and row-level security. It does **not** by itself deploy a finished interactive dashboard; the app UI and storage/upload integration must be connected to these tables before clients can use the workflow.

## Asset handling
Use private Supabase Storage buckets for client previews and final files, with signed URLs and per-project access checks. Do not expose private raw storage paths publicly. External links may be used temporarily, but the client should be told where the file is hosted.

## Reporting caveat
Organic and paid metrics should be labelled by source (Meta/YouTube analytics, client supplied, or manually verified). Do not claim automatic platform integration until the relevant official APIs, app review and client permissions are configured. Ad spend is separate from LeadHunter service fees and must be itemized.
