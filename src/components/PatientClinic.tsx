"use client";
import { tokenNo } from "@/lib/numbering";
import { to12 } from "@/lib/time12";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, dayLabel, usePoll } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr, Skeleton, DayNote, Notice } from "./ui";
import { savedTokens, type Saved } from "./savedTokens";
import InstallApp from "./InstallApp";
import LoginBox from "./LoginBox";
import PushPrompt from "./PushPrompt";
import ClinicSkeleton from "./ClinicSkeleton";
import Timings from "./Timings";
import PatientNextVisits from "./PatientNextVisits";
import PoweredBy from "./PoweredBy";
import { NoticeBell, PatientTabs } from "./PatientNav";
import { rememberClinic } from "./home";
import type { ClinicView, DoctorView, Slot } from "@/lib/types";
import { mobileInput } from "@/lib/validate";

interface SlotsRes { stopped?: boolean; paused?: boolean; day: string; kind: string; slots: Slot[]; closed?: boolean; reason?: string | null; queue?: { from: string; ahead: number; eta: string } | null }
interface Me { mobile: string | null; name?: string | null; isSuper?: boolean; clinics?: { id: number; slug: string; role: string }[] }

const todayIST = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const plus = (day: string, n: number) => new Date(new Date(day + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);

/**
 * The clinic's own page (the QR / short link): logo, address, doctors with their details and timetable, a login box,
 * and booking. A patient picks a doctor, a day and a free time. Staff of this clinic get a button to their screens.
 */
export default function PatientClinic({ slug }: { slug: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [ms, setMs] = useState(20000);
  const { data, error } = usePoll<ClinicView>(`/api/public/clinic/${slug}`, ms);
  useEffect(() => {
    if (data?.refreshSec) setMs(data.refreshSec * 1000);
  }, [data?.refreshSec]);
  const [me, setMe] = useState<Me | null>(null);
  const [did, setDid] = useState<number | null>(null);
  const [day, setDay] = useState(todayIST());
  const [slots, setSlots] = useState<SlotsRes | null>(null);
  const [at, setAt] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [consent, setConsent] = useState(false);
  const [last, setLast] = useState<Saved[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const jump = useRef(false); // came from "Book" on the Next visit page

  const loadMe = useCallback(async () => {
    const r = await api<Me>(`/api/me?clinic=${slug}`);
    setMe(r.data);
    if (r.data.name) setName((n) => n || (r.data.name as string));
  }, [slug]);
  useEffect(() => { void loadMe(); }, [loadMe]);
  useEffect(() => rememberClinic(slug), [slug]);
  // the installed app opens here: staff of this clinic go on to their own screen
  useEffect(() => {
    const mine = me?.clinics?.find((c) => c.slug === slug);
    if (mine && new URLSearchParams(window.location.search).get("home") === "1") router.replace(`/clinic/${mine.id}`);
  }, [me, slug, router]);
  // the tokens this phone booked at this clinic (a guest has no "my appointments" list)
  // a cancelled one is not shown, and is forgotten
  useEffect(() => {
    void (async () => {
      const saved = savedTokens(slug);
      const cancelled = new Set<string>();
      await Promise.all(saved.map(async (x) => {
        const r = await api<{ status?: string }>(`/api/public/token/${x.code}`);
        if (r.ok && r.data.status === "cancelled") cancelled.add(x.code);
      }));
      const live = saved.filter((x) => !cancelled.has(x.code));
      setLast(live);
      if (!cancelled.size) return;
      try {
        localStorage.setItem("ct_last_" + slug, JSON.stringify(live));
      } catch {
        /* storage blocked */
      }
    })();
  }, [slug]);

  const loadSlots = useCallback(async () => {
    if (!did) return;
    const r = await api<SlotsRes>(`/api/public/doctor/${did}/slots?day=${day}`);
    if (r.ok) setSlots(r.data);
    else setMsg(err(r.error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [did, day]);
  useEffect(() => {
    setSlots(null);
    setAt(null);
    void loadSlots();
  }, [loadSlots]);

  // "Book appointment" on a doctor's profile comes back here with that doctor picked
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const id = Number(q.get("doctor"));
    if (id > 0) setDid(id);
    // "Book" on the Next visit page also brings the date and the patient's name
    const on = q.get("day") ?? "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(on) && on >= todayIST()) {
      setDay(on);
      jump.current = true;
    }
    if (q.get("name")) setName(q.get("name")!.slice(0, 40));
  }, []);

  // bring the free times into view once a doctor is picked
  useEffect(() => {
    if (did) document.getElementById("times")?.scrollIntoView({ behavior: "smooth" });
  }, [did, data !== null]);

  // the page grows while it loads, so the calendar is brought to the top once more when everything is in
  useEffect(() => {
    if (!jump.current || !data || !me || !slots) return;
    jump.current = false;
    setTimeout(() => document.getElementById("times")?.scrollIntoView({ behavior: "smooth" }), 300);
  }, [data, me, slots]);

  // a day picked for them (from "Next visit") can be far along the strip: slide it into view
  useEffect(() => {
    const chip = document.querySelector<HTMLElement>(".pr-days [aria-selected=true]");
    const strip = chip?.parentElement;
    if (chip && strip) strip.scrollLeft += chip.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - chip.clientWidth) / 2;
  }, [day, did, data !== null]);

  // after a time is tapped, take the patient to the name and mobile boxes (the form appears on the next frame)
  function toForm() {
    requestAnimationFrame(() => {
      const form = document.getElementById("confirm");
      if (!form) return;
      form.scrollIntoView({ behavior: "smooth" });
      Array.from(form.querySelectorAll<HTMLInputElement>("input:not([type=checkbox])")).find((i) => !i.value)?.focus({ preventScroll: true });
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api<{ code?: string; number?: number }>(
      loggedIn ? "/api/book" : "/api/public/book",
      "POST",
      loggedIn ? { doctorId: did, slotAt: pick, name, consent } : { doctorId: did, slotAt: pick, name, mobile, consent },
    );
    if (r.ok && r.data.code) {
      try {
        localStorage.setItem("ct_last_" + slug, JSON.stringify([...savedTokens(slug), { code: r.data.code, n: r.data.number ?? 0, name, day: pick?.slice(0, 10) ?? todayIST() }].slice(-6)));
      } catch {
        /* storage blocked */
      }
      router.replace("/t/" + r.data.code);
      return;
    }
    setBusy(false);
    setMsg(err(r.error));
    if (r.error === "LOGIN_REQUIRED") void loadMe(); // the login ran out: show the login boxes again
    void loadSlots();
  }

  if (!data) {
    return <Page title={t("appName")}>{error ? <Card><Msg text={err(error)} /></Card> : <ClinicSkeleton />}</Page>;
  }
  const doc: DoctorView | null = data.doctors.find((d) => d.id === did) ?? null;
  const dayList = doc ? Array.from({ length: doc.advanceDays + 1 }, (_, i) => plus(todayIST(), i)).slice(0, 15) : [];
  const loggedIn = Boolean(me?.mobile);
  const staff = me?.clinics?.find((c) => c.slug === slug);
  // no time picked today = next in the line
  const queue = slots && slots.day === todayIST() && slots.day === day ? slots.queue ?? null : null;
  const hm = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60000).toISOString().slice(11, 16);
  const nextAt = queue ? hm(queue.from) : "";
  const late = queue && new Date(queue.eta).getTime() - new Date(queue.from).getTime() >= 5 * 60000 ? hm(queue.eta) : "";

  // Some clinics let the patient choose only the day: the time is then the next place in the line, or that day's first free one.
  const direct = Boolean(data.directBooking);
  const pick = !direct ? at : !queue && slots?.day === day ? slots.slots.find((s) => s.free)?.at ?? null : null;
  const whenTime = pick ? to12(hm(pick)) : t("cp_nextAbout", { time: nextAt });

  const phones = [...new Set([data.phone, data.phone2, data.landline, data.landline2].filter((x): x is string => Boolean(x)))];
  const place = [data.address, data.district, data.state].filter(Boolean).join(", ") + (data.pincode ? ` - ${data.pincode}` : "");

  const initials = data.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  // the owner has switched online booking off: say so, and give the way to still get a token
  const offNote = (
    <Notice icon="📵" title={t("onlineStopped")} text={t("onlineStoppedText")}>
      {phones[0] && <a className="note-link" href={`tel:${phones[0]}`}>📞 {t("callClinic")}</a>}
    </Notice>
  );
  const dayTabs = (
    <div className="pr-days">
      {dayList.map((d) => {
        const [week, ...date] = dayLabel(d).split(" ");
        const closed = data.closed.some((c) => c.day === d);
        return (
          <button key={d} type="button" className={"tab" + (closed ? " off" : "")} aria-selected={day === d} aria-label={dayLabel(d)} onClick={() => setDay(d)}>
            <small>{week}</small>
            <b>{Number(d.slice(8))}</b>
            <small>{closed ? "🔒" : new Date(d + "T00:00:00Z").toLocaleString("en-IN", { month: "short", timeZone: "UTC" })}</small>
          </button>
        );
      })}
    </div>
  );
  // only the free times are shown, under the part of the day they fall in
  const free = slots?.slots.filter((s) => s.free) ?? [];
  const parts = ([["morning", "00:00", "12:00"], ["afternoon", "12:00", "16:00"], ["evening", "16:00", "24:00"]] as const)
    .map(([key, from, to]) => ({ key, list: free.filter((s) => s.time >= from && s.time < to) }))
    .filter((p) => p.list.length > 0);
  // why nothing can be booked on the chosen day (full, leave, clinic closed)
  const dayStatus = (
    <>
      {!queue && slots !== null && !slots.paused && !slots.closed && slots.kind !== "leave" && !slots.slots.some((s) => s.free) && (
        <div className="callbox">
          <p><b>{t("noSlotsCall")}</b></p>
          {data.phone && <a className="btn full" href={`tel:${data.phone}`}>📞 {t("callClinic")} {data.phone}</a>}
        </div>
      )}
      {slots === null ? <Skeleton kind="slots" /> : slots.slots.length === 0 ? (queue ? null :
        <DayNote icon={slots.paused ? "⏸" : slots.closed ? "🏥" : slots.kind === "leave" ? "🏖" : "🕒"} title={t(slots.stopped ? "onlineStopped" : slots.paused ? "onlinePaused" : slots.closed ? "clinicClosedDay" : slots.kind === "leave" ? "onLeave" : "noSlots")} text={slots.closed ? slots.reason : null} />
      ) : null}
    </>
  );
  const fields = (
    <>
      <label>{t("patientName")}<input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={40} autoComplete="name" required /></label>
      <p className="hint">{t("familyHint")}</p>
      {!loggedIn && (
        <label>{t("yourMobile")}<input value={mobile} onChange={(e) => setMobile(mobileInput(e.target.value))} minLength={10} inputMode="numeric" autoComplete="tel"  required /></label>
      )}
      {!loggedIn && <p className="hint">{t("guestBadge")}: {t("guestHint")}</p>}
      <label className="check">
        <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>{t("consent")} <Link href="/privacy">{t("privacy")}</Link></span>
      </label>
      <Msg text={msg} />
      <button className="btn full big" disabled={busy}>{t("getToken")}</button>
    </>
  );

  return (
    <Page title={t("appName")} right={loggedIn ? <NoticeBell /> : undefined} bottom={loggedIn ? <PatientTabs slug={slug} on="home" /> : undefined}>
      <div className="cp-hero prem">
        {data.logoVersion > 0 ? <img className="cp-logo" src={`/api/public/clinic/${slug}/logo?v=${data.logoVersion}`} alt="" /> : <div className="cp-logo mono" aria-hidden="true">{initials}</div>}
        <h2>{data.name}</h2>
        {place && <p className="pr-place">{place}</p>}
        {(data.specialities?.length ?? 0) > 0 && (
          <div className="cp-specs" role="list" aria-label={t("specialitiesTitle")}>
            {data.specialities!.map((s) => <span role="listitem" key={s}>{s}</span>)}
          </div>
        )}
        {data.hours && <p className="cp-chip cp-hours">{data.hours.split(/;\s*|,\s*(?=\d)/).map((x, i) => <span key={x}>{i === 0 && "🕒 "}{x}</span>)}</p>}
        <div className="cp-actions">
          <button className="btn big" onClick={() => document.getElementById("doctors")?.scrollIntoView({ behavior: "smooth" })}>{t("cp_book")}</button>
          {!loggedIn && <Link className="btn cp-login" href={`/c/${slug}/login`}>{t("login")}</Link>}
        </div>
      </div>

      <div className="pr-quick">
        {phones.map((n) => (
          <a key={n} href={`tel:${n}`}><i aria-hidden="true">📞</i><span><small>{t("callClinic")}</small><b>{n.replace(/^([6-9]\d{4})(\d{5})$/, "$1 $2")}</b></span></a>
        ))}
        {place && (
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.name + ", " + place)}`} target="_blank" rel="noreferrer">
            <i aria-hidden="true">📍</i><span><small>{t("findUs")}</small><b>{t("directions")}</b></span>
          </a>
        )}
      </div>

      {!data.accepting && <Notice icon="🚫" title={t("notAccepting")} />}

      {data.onlineStopped && offNote}

      {loggedIn && staff && <Link className="btn full" href={`/clinic/${staff.id}`}>{t("openStaff", { role: t("role_" + staff.role) })}</Link>}

      {loggedIn && <PushPrompt />}

      {loggedIn && !staff && (
        <PatientNextVisits slug={slug} doctors={data.doctors}
          onBook={(v) => {
            setDid(v.doctorId);
            setDay(v.dueOn);
            setName(v.name);
            setMsg(null);
            // the same doctor may already be open: bring the times into view all the same
            requestAnimationFrame(() => document.getElementById("times")?.scrollIntoView({ behavior: "smooth" }));
          }} />
      )}

      <ol className="cp-steps">
        <li><b>1</b>{t("cp_step1")}</li>
        <li><b>2</b>{t("cp_step2")}</li>
        <li><b>3</b>{t("cp_step3")}</li>
      </ol>

      {/* a guest has no "My appointments", so this is their way back to the token */}
      {me && !loggedIn && last.length > 0 && (
        <Card tone="ok">
          {last.map((x) => (
            <p key={x.code} className="mytk">
              <span>{t("myLastToken", { n: x.n })}{x.name ? ` · ${x.name}` : ""}{x.day > todayIST() ? ` · ${dayLabel(x.day)}` : ""}</span>
              <Link className="btn sm" href={`/t/${x.code}`}>{t("openToken")}</Link>
            </p>
          ))}
        </Card>
      )}

      <div id="doctors" className="cp-anchor pr-docs">
        <h2 className="pr-title">{t("chooseDoctor")}</h2>
        {data.doctors.length === 0 && <p className="muted">{t("noDoctorsNurse")}</p>}
        {data.doctors.map((d) => (
          <article key={d.id} className={"pr-doc" + (did === d.id ? " on" : "")}>
            <div className="dhead">
              <div className="avatar" aria-hidden="true">{d.photoVersion > 0 ? <img loading="lazy" decoding="async" src={`/api/public/doctor/${d.id}/photo?v=${d.photoVersion}`} alt="" /> : d.name.replace(/^dr\.?\s*/i, "").trim().slice(0, 1).toUpperCase()}</div>
              <div>
                <h3>{d.name}</h3>
                <p>{[d.speciality, d.qualification].filter(Boolean).join(" · ")}</p>
                <Link className="dp-link" href={`/c/${slug}/d/${d.id}`}>{t("dp_view")} ›</Link>
              </div>
            </div>
            <div className={"pr-live " + d.state}>
              <span>{d.state !== "open" ? t("state_" + d.state) : d.serving === null && !d.waiting ? t("noQueueNow") : t("liveNow", { s: d.serving === null ? "–" : d.servingExtra ? `${tokenNo(d.serving)} (${t("extraPill")})` : tokenNo(d.serving), w: d.waiting })}</span>
              {d.accepting && !d.onlineStopped && !d.full && !!d.left && <b>{t("nLeft", { n: d.left })}</b>}
            </div>
            <dl className="pr-stats">
              {d.experienceYears !== null && <div><dt>{t("statExp")}</dt><dd>{t("statYears", { n: d.experienceYears })}</dd></div>}
              {d.fee !== null && <div><dt>{t("statFee")}</dt><dd>₹{d.fee}</dd></div>}
              <div><dt>{t("statVisit")}</dt><dd>{d.consultMinutes} {t("minShort")}</dd></div>
            </dl>
            {d.hours && <Timings text={d.hours} />}
            {d.onlinePaused && <Notice icon="⏸" title={t("onlinePaused")} text={t("onlineStoppedText")} />}
            {d.shortBreak && <Notice icon="☕" title={d.shortBreak.active ? t("breakBannerNow", { until: d.shortBreak.until }) : t("breakBannerLater", { from: d.shortBreak.from, until: d.shortBreak.until })} />}
            {d.onlineStopped ? offNote : <button className="btn full" disabled={!data.accepting || !d.accepting} onClick={() => { setDid(d.id); setMsg(null); }}>{t(data.directBooking ? "cp_book" : "checkSlots")}</button>}
          </article>
        ))}
      </div>

      <InstallApp slug={slug} logoVersion={data.logoVersion} name={data.appName || data.name} />

      {doc && direct && (
        // date, name and mobile in one card; the time is chosen for the patient
        <div id="times" className="cp-anchor">
          <Card title={`${t("confirmBooking")} · ${doc.name}`}>
            <p className="hint">{t("chooseDay")}</p>
            {dayTabs}
            {dayStatus}
            {me && !loggedIn && data.patientLogin ? (
              // the login boxes are a form of their own, so they stay outside the booking form
              <>
                <p className="hint">{t("loginToBookHint")}</p>
                <LoginBox onDone={() => void loadMe()} clinic={slug} />
              </>
            ) : me && (pick || queue) ? (
              <form onSubmit={submit}>{fields}</form>
            ) : (
              <Msg text={msg} />
            )}
          </Card>
        </div>
      )}

      {doc && !direct && (
        <div id="times" className="cp-anchor">
        <Card title={`${t("chooseDay")} · ${doc.name}`}>
          {dayTabs}
          {queue && (
            <button type="button" className="cp-next" aria-pressed={!at} onClick={() => { setAt(null); toForm(); }}>
              <b>{t("cp_joinNext")}</b>
              <span>{t("cp_joinInfo", { time: nextAt, n: queue.ahead })}</span>
              {late && <span>{t("cp_joinLate", { time: late })}</span>}
            </button>
          )}
          {queue && slots?.slots.some((s) => s.free) && <p className="hint">{t("cp_orPick")}</p>}
          {dayStatus}
          {parts.map((p) => (
            <section key={p.key} className="pr-part">
              <h4>{t("part_" + p.key)}<span>{p.list.length}</span></h4>
              <div className="slots">
                {p.list.map((s) => (
                  <button key={s.at} type="button" className="sl" aria-pressed={at === s.at} onClick={() => { setAt(s.at); toForm(); }}>{to12(s.time)}</button>
                ))}
              </div>
            </section>
          ))}
        </Card>
        </div>
      )}

      {doc && !direct && (pick || queue) && me && (
        <div id="confirm" className="cp-anchor">
          {!loggedIn && data.patientLogin ? (
            // booking needs a login; the picked doctor and time stay while the patient logs in right here
            <Card title={t("loginToBook")}>
              <p><b>{doc.name}</b> · {dayLabel(day)} · {whenTime}</p>
              <p className="hint">{t("loginToBookHint")}</p>
              <LoginBox onDone={() => void loadMe()} clinic={slug} />
            </Card>
          ) : (
            <>
              <form onSubmit={submit}>
                <Card title={t("confirmBooking")}>
                  <p><b>{doc.name}</b> · {dayLabel(day)} · {whenTime}</p>
                  {fields}
                </Card>
              </form>
            </>
          )}
        </div>
      )}
      {!direct && !pick && !queue && <Msg text={msg} />}
      <p className="foot"><Link href="/privacy">{t("privacy")}</Link></p>
      <PoweredBy />
    </Page>
  );
}
