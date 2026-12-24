# Test checklist (do on your Mac)

- [ ] `npm install`, `npm test` (64 tests (v2.11 plan/state; v2.10 short break; v2.9: leave, booking window, check the leave flow by hand; v2.8: tab bar, doctor login status, slot counts – check manually on a phone)), `npm run build` (paste any error to Claude)
- [ ] Admin: create clinic (owner mobile, 2 doctors, 1 nurse). Owner can log in.
- [ ] Owner adds 2 doctors; a 3rd is refused ("plan limit"). Admin lowers doctors to 1 -> last-added doctor shows Inactive and cannot be booked; raise it again -> active.
- [ ] Same for nurses: inactive nurse cannot open the dashboard.
- [ ] Doctor: change minutes per patient -> slots change. Weekly hours with two windows (morning/evening).
- [ ] Calendar: leave a day -> patient sees no slots; special hours for one date; reset.
- [ ] Nurse books a slot -> patient (same mobile) can log in and see it in /my
- [ ] Same slot booked from two phones at once -> only one succeeds
- [ ] Patient books herself/himself; cancel from the token page frees the slot
- [ ] Push: allow notifications; with 6+ booked patients, call next and see alerts at 5, 3, 1 and "your turn"
- [ ] No push (denied / not set): alert still appears under Notifications in /my
- [ ] History: finished visits move to History
- [ ] Walk-in token + print slip; Break/Closed blocks walk-ins only
- [ ] TV screen shows each doctor; QR poster scans on 2 phones
- [ ] Every screen, small phone width
- [ ] Real SMS provider + DLT, then OTP_MODE=sms; HTTPS site for push
- [ ] Admin: Link and QR shows a short link /c/xxxxxx; WhatsApp button opens a message to the owner; Download QR works; the QR scans
- [ ] Upload a logo (png/jpg) in Admin and in Settings; it shows on the clinic page; svg is refused
- [ ] Clinic page: address, doctors with qualification / experience / fee / languages / timetable; login box works for patient, nurse, doctor
- [ ] Doctor login number: that doctor sees only their own queue, cannot open Doctors/Settings
- [ ] Nurse/owner/doctor see "Open screen" button on the clinic page after login
- [ ] Settings: switch "Patient login" off -> clinic page shows NO login box, only doctor list + guest booking (name + mobile); staff use "Staff login" link
- [ ] Patient login on -> login box AND "book without login" both work on the same page
- [ ] Guest booking: token page says Guest; no Cancel / "Move my turn back"; phone vibrates + banner at 5, 3, 1 ahead and on your turn (Android Chrome, page open)
- [ ] Logged-in patient: Cancel works; "Move my turn back": pick N, new place + wait shown, order changes, max 2 moves, last patient cannot move
- [ ] After moving back, the alerts for the new place come again (not for the places already passed)
- [ ] Install: Android Chrome shows "Install this clinic as an app" (clinic name + logo on the home screen); iPhone shows the Share > Add to Home Screen hint
- [ ] A guest with someone else's number cannot block that person's own booking (same doctor, same day)
- [ ] Settings > Nurses: Add nurse with All doctors, and another with one doctor; the second nurse logs in and sees only that doctor (queue, appointments); trying another doctor id by API is refused
- [ ] A doctor with no nurse shows the warning; assigning a nurse removes it
- [ ] Design: clinic page banner, doctor avatars, slots, buttons look right on a small phone
- [ ] Owner: clinic screen > Nurses page opens; add nurse; Assign works; Doctor edit screen shows "Nurses for this doctor" and unticking the last doctor of a nurse is refused
- [ ] Doctor login: clinic screen > My timetable and leave. Change morning end time, add evening window: patient page shows no slots in the gap. Mark a leave day: patient page says on leave, no slots
- [ ] Doctor cannot open /clinic/<id>/doctors (list), cannot change another doctor, cannot change name/fee/login number
- [ ] Owner: Stats page shows numbers for 7 and 30 days after some tokens are done
- [ ] Owner: edit address and logo in Settings; remove a doctor without bookings and a nurse
- [ ] Install on Android Chrome: home-screen icon is the clinic logo and the name is the clinic name. iPhone: Add to Home Screen shows logo and name

## v2.9 manual checks
- [ ] Doctor login: Leave tab, pick 3 dates, reason, send. Owner phone shows the badge and the notification.
- [ ] Owner approves a doctor request that has bookings: the patients' tokens show Cancelled and they get the message.
- [ ] Doctor cancels the approved leave: the days show slots again.
- [ ] Nurse sends leave, owner rejects with a note: nurse sees the note.
- [ ] Settings: set pre-booking days to 2. Clinic page shows only today and the next 2 days, and a manual API call for day 5 is refused.
- [ ] A doctor cannot mark leave on his own timetable calendar (needs the request).

## v2.10 manual checks
- [ ] Doctor sets a 20 minute break with a reason: the next 3 patients' phones get the message; their token pages show the banner and the wait grows by 20.
- [ ] A patient 5th in line also sees the banner and longer wait, but is not buzzed.
- [ ] "End break now": the 3 patients get the "back" message, the banner goes.
- [ ] A nurse of that doctor can set it, a nurse of another doctor cannot.

## v2.11 manual checks (super admin + holidays + photo)
- [ ] Re-run `supabase/schema.sql` (adds clinics.valid_from/plan/deleted_at, doctors.photo_version, doctor_photos, clinic_closed_days)
- [ ] `/admin`: tiles (All/Active/Demo/On hold/Expired/Deleted) match the list; tap a tile to filter
- [ ] `/admin/new`: create a Paid and a Demo clinic (demo needs from + to dates)
- [ ] `/admin/clinic/<id>`: change owner number; old number loses owner access, new one logs in by OTP
- [ ] Demo with future from date -> patients get "not started"; after the to date -> clinic stops by itself
- [ ] Hold -> patient page shows not taking bookings; Resume works
- [ ] Delete -> hidden everywhere; open the Deleted tile -> Restore works
- [ ] Doctor adds/removes own photo; owner can too; patient page shows it
- [ ] Owner: Leave tab -> Clinic holidays: pick dates, save; open tokens cancelled + patients notified; patient sees lock on those days; Open again works
- [ ] Not verified on real Supabase/PostgREST, real SMS/push
- [ ] Clinic address now has State (dropdown) + District + Address; required when super admin creates a clinic

## v2.12 subscription and payments
- [ ] Re-run `supabase/schema.sql` (clinics.billing_type/billing_rate, clinic_payments table, token_counts function)
- [ ] Admin clinic page -> Subscription: set Standard (monthly amount) or Per token (rate); save
- [ ] Record a payment: month, discount, amount paid, mode, reference, date; part payments allowed; balance updates
- [ ] Per token: skipped and cancelled tokens are not counted (month = 1st to last day)
- [ ] Owner: Settings -> Subscription shows plan, month by month, payments (read only, no delete)
- [ ] Wrong entry: super admin removes it with ✕
- [ ] Not verified on real Supabase/PostgREST

## v2.13 expected time on the token page
- [ ] Token page (waiting, today): "Expected around HH:MM", minutes wait, and "running about N min behind your slot" when 5+ min late
- [ ] After 3 visits finish the line says the average is today's real average; before that it says clinic setting
- [ ] Finish a visit slowly/quickly and watch the time move on the next refresh

## v2.14 done confirmation and skipped list
- [ ] Doctor and nurse: Done, and "Done & call next" ask "Mark token N (name) as done?" before acting
- [ ] Skipped list shows Call now / Put back in line / Delete (Delete cancels the token after a confirm)
- [ ] Nurse sees the same buttons as the doctor (same screen)

## v2.15 extra token when full
- [ ] Re-run schema (issue_token gets p_force; old 9-argument version is dropped)
- [ ] Patient: day with no free slot shows "No slots available, please call" + Call button
- [ ] Nurse/doctor/owner: Add walk-in when the day is full or queue closed -> "Add extra token anyway" -> confirm -> token goes to the end of today's line
- [ ] Extra token never works for a clinic on hold, deleted, expired or closed for a holiday

## v2.16 clinic contact numbers
- [ ] Re-run schema (clinics.phone2, landline, landline2)
- [ ] Super admin create: Mobile 1 required; Mobile 2, Landline 1, Landline 2 optional
- [ ] Owner Settings and admin clinic page: same four fields; Mobile 1 cannot be emptied
- [ ] Patient clinic page shows every number as a tap-to-call link
- [ ] Existing clinics with no number: owner must add Mobile 1 the next time they save Settings

## v2.17 scale checks (on your Mac, with your own Supabase test project)
1. Run `supabase/schema.sql` again. An old clinic that had a logo still shows it (it moved to `clinic_logos`).
2. Super admin: tiles filter the list; typing in search waits a moment then filters; "Show more" appears only with more than 30 clinics.
3. Owner > Stats: numbers look the same as before for the last 7 and 30 days.
4. Patient > My appointments: first page shows 20 history rows; "Show more" adds the next 20.
5. Open a slow-network view (browser dev tools > Slow 3G): grey placeholder rows show while pages load.
6. Run `select purge_old_rows();` in the SQL editor: it returns three counts and does not fail.
7. Run `explain analyze` on `select * from admin_page_counts(array[1,2,3], current_date, date_trunc('month', now()));` after you have real data.
