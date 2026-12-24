# QFree Clinics (v2: doctors, appointments, patient accounts, alerts)

Clinics with several doctors. Patients book a time slot with a doctor, get alerts when 5, 3 and 1 patient is ahead of them, and can see all their visits later. Stack: Next.js 16 + TypeScript + Supabase (Postgres). One extra npm package: `web-push` (for push notifications).

## Who does what

- **Super admin** (`SUPER_ADMIN_MOBILES`, `/admin`): creates a clinic with the owner's mobile number, sets how many doctors and nurses it may have, plan end date, approve/suspend. Each clinic gets a **short link** (`/c/k7m2xq`, random 6 characters) and its **QR code**; from the admin screen you send it to the clinic by WhatsApp / the phone's share sheet, or download the QR. The admin (or owner) can also upload the clinic logo.
  If a limit is lowered, the **last-added** doctors/nurses become inactive (no bookings / no login). Raise the limit and they become active again.
- **Clinic page** (the short link / QR): logo, address, timings, every doctor with qualification, experience, fee, languages, weekly timetable and live queue, a **login box** (patients, nurses and doctors all log in here with mobile + OTP), and booking (pick doctor, see free times, book). Staff of the clinic get an "Open screen" button there.
- **Clinic owner** (`/clinic`): adds doctors (with profile and optionally the doctor's own login mobile: a doctor sees only their own queue) (minutes per patient, max patients per day, how many days ahead patients can book), weekly timetable (several windows per day), calendar (leave days, special hours for one date), adds nurses, edits clinic details.
- **Nurse** (front desk): dashboard per doctor (call next, skip, requeue), walk-in tokens + printed slip, appointment book (`Appointments`: tap a free slot, enter patient name + mobile; the patient gets an account automatically).
- **Patient** (no install): scans the clinic QR (`/c/<code>`), logs in with mobile + OTP, picks doctor, day and a free time. `/my` shows upcoming visits, history and notifications. Token page `/t/<code>` shows live position.
- **Waiting-room TV**: `/display/<code>` (one big card per doctor).

## Alerts to the patient

When 5, 3 and 1 patient is ahead (and when called) the patient gets: an in-app notification (always saved = history), a **web push** notification if they allowed it, and an **SMS only if push did not reach them** (and SMS is set up). If the line jumps, only the newest level is sent. Nurse-made bookings also send a confirmation SMS.
Web push works on Android Chrome and desktop browsers. On iPhone the patient must first add the site to the Home Screen.

## Guest booking, patient login, install (v2.2)
- **Settings > Patient login**: on = the clinic page shows the login box and a "book without login" option; off = only guest booking (staff use the small "Staff login" link).
- **Guest**: name + mobile, no OTP. The number is not verified, so a guest gets the token link (kept on that phone), a vibration + banner at 5, 3, 1 ahead while the token page is open, and an SMS only when an SMS provider is set up. Whoever later logs in with that mobile number (OTP) sees the booking in "My appointments" and notifications, gets push, and can cancel or move it. So a guest who types a wrong number hands the booking to that number's owner.
- **Logged-in patient**: push alerts, cancel, history, and "Move my turn back": the patient picks how many patients to let go first (the recent average minutes per patient is shown with the new expected wait). At most 2 moves per token, only today, only if someone is waiting behind.
- **Install**: each clinic page serves its own manifest (clinic name + logo), so "Install" puts that clinic on the home screen. Needs https. iPhone: Share > Add to Home Screen.
- Vibration needs Android Chrome and the page open (iPhone Safari has no vibration API). Background alerts need login + push.
- Risk of unverified guest numbers: rate limits (6 per number/hour, 8 per phone/day per doctor) are in place, but if you switch on SMS, a guest could make the clinic text a stranger's number. Keep SMS for logged-in patients only if that worries you.

## Nurses and doctors (v2.4)
- **Where:** owner opens the clinic screen > **Nurses** (add nurse, choose All doctors or specific doctors, Assign later). From a doctor's Edit screen, "Nurses for this doctor" ticks which nurses handle that doctor.
- Each nurse is set to **All doctors** (one nurse can run the whole clinic) or to chosen doctors. A nurse sees and books only her doctors; the server refuses other doctors (`pickDoctor`).
- Settings shows a warning when an active doctor has no nurse. Change a nurse's doctors any time with **Assign**.
- Existing databases: re-run `supabase/schema.sql` (adds `clinic_staff.doctor_ids`; null = all doctors).

## Owner, doctor and the app icon (v2.6)
- **Owner** (clinic screen): Doctors (add, edit, remove), Nurses (add, assign, remove), Settings (name, address, phone, hours text, logo, patient login), **Stats** (7 or 30 days: tokens, seen, cancelled/skipped, average minutes, how patients booked, per day, per doctor). A doctor with patients still booked today cannot be removed.
- **Doctor login**: the clinic screen shows "My timetable and leave". The doctor sets weekly time windows (two windows = a break in between), minutes per patient, per-day limits, profile text and leave days. On leave days no slots are shown to patients. A doctor cannot change name, fee, login number or remove themselves (server-enforced).
- **App icon**: Install uses a per-clinic manifest (clinic name + logo as the icon). The logo is now saved as a 512 x 512 square (white padding) so it works as a home-screen icon; re-upload the logo for old clinics. iPhone gets apple-touch-icon + title tags.

## Setup (one time)

1. Create a Supabase project (use a **separate test project**). SQL Editor -> paste all of `supabase/schema.sql` -> Run. This version replaces the old schema: use a fresh project, or drop the old tables first.
2. `cp .env.example .env.local` and fill it in:
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (secret key, server only, never in chat or an app)
   - `SESSION_SECRET` (`openssl rand -hex 32`)
   - testing: `OTP_MODE=fixed`, `FIXED_OTP=123456`
   - push: `npx web-push generate-vapid-keys` and put the two keys in `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`
3. `npm install`, `npm test`, `npm run dev`

## First run

1. `/login` with `8015559213` / `123456` -> `/admin` -> Create clinic (use another number you have as owner, e.g. 2 doctors, 1 nurse). Open "Link and QR code" and send it (WhatsApp / Share / Download).
2. Log out, log in as the owner number -> add a doctor, check the timetable, mark a leave on the calendar.
3. Settings -> add a nurse number. Log in as the nurse -> Appointments -> book a slot.
4. Open the patient link (`/c/<code>`) on a phone, log in with a patient number, book, press "Turn on notifications".
5. As nurse, call patients and watch the alerts arrive at 5, 3, 1.

## Before real users

- **`OTP_MODE=fixed` is test only** (anyone can log in as anyone incl. super admin). Use `OTP_MODE=sms` and finish `src/lib/sms.ts` (DLT templates needed in India; kinds: otp, booked, near, called).
- Change `SUPER_ADMIN_MOBILES`, set `APP_URL` to the real https address (push needs https).
- Replace the privacy text with one a lawyer checked (India DPDP Act). Stored: name + mobile + appointment history, no medical data.
- The in-memory rate limiter is per server instance.

## How the rules are kept

Booking, calling and cancelling are single database functions that lock the doctor's row; a unique index makes double-booking a slot impossible even under a race. Limits are enforced by `enforce_limits()`. Public pages never show patient names or mobiles; one mobile can hold one active token per doctor per day.

## v2.8 – app-like feel + doctor self-service

- Bottom tab bar for staff (owner: Queue, Appointments, Doctors, Nurses, Stats; doctor: Queue, My timetable; nurse: Queue, Appointments). Safe-area padding and bigger tap targets for phones.
- Owner creates a doctor login by entering the doctor's mobile in the doctor editor; the Doctors list shows "Login: <mobile>" or "No login yet".
- A doctor who logs in sets per-weekday windows, break, leave; the editor shows slot count per day.
- Not verified: `npm run build`, real phone behaviour of the tab bar. Run `npm install && npm test && npm run build` first.

## v2.9 – leave requests and booking window

- **Leave for doctors and nurses:** `/clinic/<id>/leave`. Pick many dates on a calendar, add a reason, send. Up to 31 dates, up to 120 days ahead, at most 5 waiting requests, no repeating a date that is already waiting or approved. The request can be cancelled (waiting or approved).
- **Owner:** gets an in-app notification (and web push if allowed) and a red badge on the Leave tab. Approve or reject with an optional note. A doctor's pending request shows how many booked patients it would cancel.
- **On approval of a doctor's leave:** those dates become leave days (no slots), the doctor's open tokens on them are cancelled and each patient gets the in-app notice, push or SMS (`SMS_TEMPLATE_LEAVE`). A nurse's approved leave is a record only. If a doctor cancels an approved leave, the days still ahead are freed (patients already cancelled stay cancelled).
- A doctor can no longer mark leave directly. The day API answers `USE_LEAVE_REQUEST`. The owner can still mark a doctor's day off directly (it does not cancel bookings).
- **Pre-booking window:** Settings > "How many days ahead can patients book?" (0 to 60, default 14) is now one clinic-wide setting and applies to patient, guest and nurse booking. The old per-doctor field is no longer used.
- Database: re-run `supabase/schema.sql` (adds `clinics.advance_days` and the `leave_requests` table). New SMS template name: `LEAVE`.
- Not verified: the leave API routes against a real Supabase, push/SMS delivery, `npm run build`.

## v2.10 – doctor short break

- On the queue screen, the doctor (or the owner, or a nurse who handles that doctor) can set a **short break today**: from (empty = now), to, optional reason; quick buttons for 10, 20, 30 minutes. Longest 4 hours, same day only. Ending early is one tap ("End break now" / "Cancel break").
- Effect: every wait estimate (token page, clinic page) grows by the break length that is still to come. The **next 3 waiting patients** get an in-app notice, web push and SMS fallback (`SMS_TEMPLATE_BREAK`, `SMS_TEMPLATE_RESUME`), and their token page shows a banner and vibrates while the page is open (guests too). When the break ends early, the same 3 are told the queue moves again. When it simply runs out the banner goes away by itself (no message).
- The doctor can still call patients during a break; the break only moves the estimates and informs patients.
- Limit: 8 breaks per doctor per hour. Database: re-run `supabase/schema.sql` (adds `doctors.break_from/break_until/break_reason`).
- Nurses, doctors and the owner all use the same queue buttons: "Done & call next" finishes the patient inside and calls the next one in one tap; "Done" and "No-show" are separate. A nurse works only on the doctors assigned to her.
- Not verified: the break API against a real Supabase, push/SMS delivery, vibration on real phones, `npm run build`.

## v2.11 – super admin dashboard, plans, holidays, photos
- Super admin home: client counts by status (active, demo, on hold, expired, deleted), filter and search, "ending in 7 days".
- Separate create page (`/admin/new`) with limits and plan: Paid or Demo (from and to dates).
- Clinic page (`/admin/clinic/<id>`): edit details, change owner number, plan dates (+7/14/30 days, +1 year), limits, Hold/Resume, Delete/Restore. Delete is a soft delete: data stays and can be restored; there is deliberately no permanent purge button.
- Clinic status is worked out from flags and dates (`src/lib/plan.ts`): deleted > hold > not started > expired > demo > active.
- Doctors (and the owner) can set a profile photo; shown on the patient clinic page.
- Owner can mark clinic holidays on the Leave tab: open tokens on those days are cancelled and patients are told; booking and walk-in are refused on closed days.
- SMS template env `SMS_TEMPLATE_CLOSED` added.

## v2.12 – subscription and payment tracking
- Per clinic the super admin sets a plan: **Standard** (fixed amount per month) or **Per token** (rate x tokens). Subscription month = 1st to last day.
- Per token counts every token except **skipped** and **cancelled**. The amount due is always worked out on the server.
- Payments are recorded per month: discount, amount paid, mode (UPI/cash/bank/card/cheque/other), reference, date, note. Part payments are fine; the month shows Paid / Part paid / Unpaid and the balance.
- A month that is over keeps the amount first recorded, so a later rate change does not rewrite old months.
- The clinic owner sees plan, months and payments in Settings (read only). Payments are manual records; there is no online payment gateway.

## v2.17: ready for millions of rows

What changed, and why:

- **Counting happens in the database.** The super admin list, the owner's stats and the billing counts used to download rows and count them in JavaScript (and silently stopped at 50,000 / 20,000 rows). They now use SQL functions (`admin_page_counts`, `stats_rows`, `token_counts`) that return a handful of numbers.
- **Lists are paged.** Super admin list: server-side filter, search and "Show more" (30 at a time). Patient history: 20 at a time. The clinic list no longer stops at 1000.
- **Indexes** for every hot query and every foreign key (see the "v2.17" block at the end of `supabase/schema.sql`).
- **Logo moved** to its own table `clinic_logos` (like doctor photos), so the clinics table stays small. The schema migrates existing logos by itself.
- **Loaders and lazy loading.** Grey placeholder rows (`Skeleton`) instead of blank screens, a `loading.tsx` for every page, doctor photos load only when scrolled into view, and heavy parts (billing, QR/share, logo upload) are loaded only when that screen opens.
- **Patients far from the front of the line ask the server less often** (every 30 s when 20+ are ahead, every 5 s when close). With thousands waiting at once this is what protects the server.
- **Old rows are cleaned**: run `select purge_old_rows();` once a day. In Supabase: Database > Extensions > enable `pg_cron`, then in the SQL editor:
  `select cron.schedule('purge-old-rows', '30 21 * * *', 'select purge_old_rows()');` (21:30 UTC = 3:00 AM IST). It deletes notifications older than 90 days, SMS log older than 400 days and expired OTPs. Tokens and payments are never deleted.

Tested on a local Postgres 16 with 3.2 million tokens (3000 clinics, 6000 doctors, 45 days): the super admin page counts take about 9 ms, a clinic's 30-day stats 2 ms, a patient's history page 1 ms, a doctor's queue under 1 ms. (The old "tokens today" download alone was 72,000 rows, already past its 50,000 limit.)

When you grow further:
1. Pick a Supabase compute size that matches the load (the free tier is for testing). Use the **pooler** connection if you ever add direct Postgres connections; the app uses the REST API, which is already pooled.
2. Past roughly 100 million tokens, partition `tokens` by month (or move tokens older than 2 years to an archive table). Not needed before that.
3. If tens of thousands of patients wait at the same moment, replace polling with Supabase Realtime or Server-Sent Events.
4. Put the site behind a CDN (Vercel already does). Logos and photos are cached for a year per version.
