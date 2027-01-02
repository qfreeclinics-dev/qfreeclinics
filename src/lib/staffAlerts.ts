// "New booking" and "booking cancelled" push for the owner, the doctor who was booked and the nurses who handle that doctor. Each can switch it off.
import { tokenNo } from "./numbering.ts";
import { to12 } from "./time12.ts";
import { after } from "next/server";
import { addNotification, deleteSub, staffOfClinic, subsOfMobile, type StaffRow } from "./db.ts";
import { clinicIcon, pushConfigured, sendPush } from "./push.ts";
import { staffToAlert } from "./staffToAlert.ts";
import { istParts } from "./slots.ts";
import { dmy } from "./time.ts";
import type { ClinicRow, DoctorRow, TokenRow } from "./types.ts";

type StaffNews = "booked" | "cancelled";

async function alertStaff(c: ClinicRow, d: DoctorRow, t: TokenRow, by: string | null, what: StaffNews): Promise<void> {
  const staff: StaffRow[] = await staffOfClinic(c.id);
  const when = t.slot_at ? `${dmy(t.day)}, ${to12(istParts(t.slot_at).time)}` : dmy(t.day);
  const payload = { title: `${what === "booked" ? "New booking" : "Booking cancelled"}: token ${tokenNo(t.number)}`, body: `${t.name} · ${d.name} · ${when}`, url: `/clinic/${c.id}`, tag: `staff-${what}-t${t.id}`, icon: clinicIcon(c) };
  for (const s of staffToAlert(staff, d.id, by)) {
    // kept for the bell, also when this phone gets no push
    await addNotification({ mobile: s.mobile, token_id: t.id, kind: `staff_${what}`, title: payload.title, body: `${payload.title} · ${payload.body}`, url: payload.url }).catch((e) => console.error("staff notification save failed", e));
    if (!pushConfigured()) continue;
    for (const sub of await subsOfMobile(s.mobile)) {
      if ((await sendPush(sub, payload)) === "gone") await deleteSub(sub.endpoint);
    }
  }
}

/** Runs after the reply is sent; a problem here never affects the booking. `by` = the logged-in number that booked, null for a guest. */
export function scheduleStaffAlert(c: ClinicRow, d: DoctorRow, t: TokenRow, by: string | null = null, what: StaffNews = "booked"): void {
  after(() => alertStaff(c, d, t, by, what).catch((e) => console.error("staff alert failed", e)));
}
