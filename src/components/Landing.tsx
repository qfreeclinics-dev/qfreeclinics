"use client";
import Link from "next/link";
import { Bar } from "./ui";
import { useApp } from "./AppProvider";
import BrandLogo from "./BrandLogo";
import DemoForm from "./DemoForm";

const PATIENT = ["📅", "⏱️", "🔔", "👨‍👩‍👧", "↩️", "💬", "🗂️", "🔐"];
const CLINIC = ["🎫", "📋", "🔳", "🗓️", "☕", "🏖️", "📊", "⏳", "➕", "📺"];
const ROLES = ["owner", "doctor", "nurse", "patient"];
const STEPS = [1, 2, 3, 4];
const FAQ = [1, 2, 3, 4, 5, 6, 7];

/** The product home page: what the app is and how it works. Clinics are added by the super admin at /admin. */
export default function Landing() {
  const { t } = useApp();
  const tiles = (prefix: string, icons: string[]) => (
    <div className="lp-tiles">
      {icons.map((icon, i) => (
        <div className="lp-tile" key={icon}>
          <span aria-hidden="true">{icon}</span>
          <h3>{t(`${prefix}${i + 1}_t`)}</h3>
          <p>{t(`${prefix}${i + 1}_b`)}</p>
        </div>
      ))}
    </div>
  );
  return (
    <>
      <Bar title={t("appName")} />
      <main className="lp">
        <section className="lp-hero">
          <div className="lp-in lp-two">
            <div>
              <h2>{t("lp_h1")}</h2>
              <p>{t("lp_sub")}</p>
              <DemoForm />
            </div>
            {/* the same card a patient sees on the token page */}
            <div className="lp-token" aria-hidden="true">
              <small>{t("lp_demo")}</small>
              <section className="min is-waiting">
                <header>
                  <p className="min-doc">Dr. Kumar<small> · General</small></p>
                  <p className="min-sub">{t("lp_demoDay")}</p>
                </header>
                <p className="min-lab">{t("yourToken")}</p>
                <div className="min-no">12</div>
                <p className="min-name">Priya</p>
                <div className="min-tear" />
                <div className="min-two">
                  <div><b>9</b><span>{t("nowServing")}</span></div>
                  <div><b>2</b><span>{t("aheadShort")}</span></div>
                  <div><b>18</b><span>{t("minsWaitShort")}</span></div>
                </div>
                <div className="min-when">
                  <p><span>{t("bookedTime")}</span><b>6:30 PM</b></p>
                  <p className="go"><span>{t("comeNow")}</span><b>6:30 PM</b></p>
                </div>
                <p className="min-tip">🔔 {t("alertSlot")}</p>
              </section>
            </div>
          </div>
        </section>

        <section className="lp-sec">
          <div className="lp-in lp-two">
            <BrandLogo />
            <div>
              <h2>{t("lp_about_t")}</h2>
              <p>{t("lp_about_1")}</p>
              <p>{t("lp_about_2")}</p>
            </div>
          </div>
        </section>

        <section className="lp-sec alt">
          <div className="lp-in">
            <h2>{t("lp_how")}</h2>
            <ol className="lp-steps">
              {STEPS.map((n) => (
                <li key={n}><b>{n}</b><p>{t(`lp_s${n}`)}</p></li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-sec">
          <div className="lp-in">
            <h2>{t("lp_patients")}</h2>
            {tiles("lp_p", PATIENT)}
          </div>
        </section>

        <section className="lp-sec alt">
          <div className="lp-in">
            <h2>{t("lp_clinics_t")}</h2>
            <p className="lp-lead">{t("lp_clinics_b")}</p>
            {tiles("lp_c", CLINIC)}
          </div>
        </section>

        <section className="lp-sec">
          <div className="lp-in">
            <h2>{t("lp_who")}</h2>
            <div className="lp-tiles">
              {ROLES.map((r) => (
                <div className="lp-tile" key={r}>
                  <h3>{t(`lp_r_${r}_t`)}</h3>
                  <p>{t(`lp_r_${r}_b`)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-sec alt">
          <div className="lp-in lp-faq">
            <h2>{t("lp_faq")}</h2>
            {FAQ.map((n) => (
              <details key={n}>
                <summary>{t(`lp_q${n}`)}</summary>
                <p>{t(`lp_a${n}`)}</p>
              </details>
            ))}
          </div>
        </section>

        <footer className="lp-foot">
          <p><b>{t("appName")}</b> · {t("lp_h1")}</p>
          <p>{t("contactUs")}: <a href="mailto:qfreeclinics@gmail.com">qfreeclinics@gmail.com</a></p>
          <p><Link href="/privacy">{t("privacy")}</Link></p>
        </footer>
      </main>
    </>
  );
}
