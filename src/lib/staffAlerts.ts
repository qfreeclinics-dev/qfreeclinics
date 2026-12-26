// "New booking" push for the doctor who was booked and the nurses who handle that doctor. Each can switch it off.
import { after } from "next/server";
import { deleteSub, staffOfClinic, subsOfMobile, type StaffRow } from "./db.ts";
import { pushConfigured, sendPush } from "./push.ts";
import { staffToAlert } from "./staffToAlert.ts";
import { istParts } from "./slots.ts";
import { dmy } from "./time.ts";
import type { ClinicRow, DoctorRow, TokenRow } from "./types.ts";

async function alertStaff(c: ClinicRow, d: DoctorRow, t: TokenRow, by: string | null): Promise<void> {
  const staff: StaffRow[] = await staffOfClinic(c.id);
  const when = t.slot_at ? `${dmy(t.day)}, ${istParts(t.slot_at).time}` : dmy(t.day);
  const payload = { title: `New booking: token ${t.number}`, body: `${t.name} · ${d.name} · ${when}`, url: `/clinic/${c.id}`, tag: `staff-t${t.id}` };
  for (const s of staffToAlert(staff, d.id, by)) {
    for (const sub of await subsOfMobile(s.mobile)) {
      if ((await sendPush(sub, payload)) === "gone") await deleteSub(sub.endpoint);
    }
  }
}

/** Runs after the reply is sent; a problem here never affects the booking. `by` = the logged-in number that booked, null for a guest. */
export function scheduleStaffAlert(c: ClinicRow, d: DoctorRow, t: TokenRow, by: string | null = null): void {
  if (!pushConfigured()) return;
  after(() => alertStaff(c, d, t, by).catch((e) => console.error("staff alert failed", e)));
}
