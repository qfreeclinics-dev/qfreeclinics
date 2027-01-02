"use client";
import { useEffect, useRef, useState } from "react";
import { useApp } from "./AppProvider";
import { Card } from "./ui";

// once the box has been shown, it stays away for a week
const LATER_KEY = "ct_install_later";
const LATER_MS = 7 * 24 * 3600000;
const putOff = () => {
  try {
    return Date.now() - Number(localStorage.getItem(LATER_KEY) ?? 0) < LATER_MS;
  } catch {
    return false;
  }
};

const remember = () => {
  try {
    localStorage.setItem(LATER_KEY, String(Date.now()));
  } catch {
    /* storage blocked */
  }
};

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// The browser says "this can be installed" only once, and on the clinic's page that can be before the clinic has loaded and
// the button exists. So it is caught as soon as this file loads, and the button picks it up.
let held: InstallEvent | null = null;
if (typeof window !== "undefined")
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    held = e as InstallEvent;
  });

/**
 * "Install this clinic as an app" (PWA). The page gets its own manifest (clinic name + logo), so the home-screen icon is the clinic's.
 * Android/desktop Chrome gives an install event; iPhone has no such button, so we explain Share > Add to Home Screen.
 */
export default function InstallApp({ slug, logoVersion, name, compact }: { slug: string; logoVersion: number; name: string; compact?: boolean }) {
  const { t } = useApp();
  const [ev, setEv] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [steps, setSteps] = useState(false);
  const [standalone, setStandalone] = useState(true); // hidden until we know we are in a browser

  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]') ?? document.head.appendChild(Object.assign(document.createElement("link"), { rel: "manifest" }));
    const manifest = `/api/public/clinic/${slug}/manifest?v=${logoVersion}`;
    // what was caught belongs to the manifest of that moment: a changed one brings a new signal
    if (link.getAttribute("href") === manifest) setEv(held);
    else {
      held = null;
      link.href = manifest;
    }
    // iPhone ignores the manifest icon: it needs these tags to name the home-screen icon and to use the clinic logo.
    const setHead = (sel: string, make: () => HTMLElement, attr: string, value: string) => {
      const el = document.head.querySelector<HTMLElement>(sel) ?? document.head.appendChild(make());
      el.setAttribute(attr, value);
    };
    const tag = (name: string, rel?: string) => () => Object.assign(document.createElement(rel ? "link" : "meta"), rel ? { rel } : { name });
    setHead('meta[name="apple-mobile-web-app-title"]', tag("apple-mobile-web-app-title"), "content", name);
    setHead('meta[name="mobile-web-app-capable"]', tag("mobile-web-app-capable"), "content", "yes");
    setHead('meta[name="apple-mobile-web-app-capable"]', tag("apple-mobile-web-app-capable"), "content", "yes");
    if (logoVersion > 0) setHead('link[rel="apple-touch-icon"]', tag("", "apple-touch-icon"), "href", `/api/public/clinic/${slug}/icon?v=${logoVersion}&s=180`);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const isStandalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    // our own Android app (see shareQr.ts) is already an app
    setStandalone(Boolean(isStandalone) || "ClinicApp" in window);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEv(e as InstallEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [slug, logoVersion, name]);

  // on the clinic's page a box asks once a week; only where installing is possible (an install event, or an iPhone)
  const [asking, setAsking] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const canAsk = !compact && !standalone && !installed && (Boolean(ev) || ios);
  useEffect(() => {
    if (!canAsk || putOff()) return;
    // the page is seen first. Counted as asked the moment it shows: closing the page without answering is an answer too
    const timer = setTimeout(() => { remember(); setAsking(true); }, 1500);
    return () => clearTimeout(timer);
  }, [canAsk]);
  useEffect(() => {
    const d = box.current;
    if (asking && d && !d.open) d.showModal();
  }, [asking]);

  const later = () => setAsking(false);

  async function installNow() {
    if (!ev) return;
    held = null; // it can be used only once
          await ev.prompt();
    const c = await ev.userChoice;
    if (c.outcome === "accepted") setInstalled(true);
    else later();
    setAsking(false);
    setEv(null);
  }

  if (standalone) return null;
  if (installed) return <Card tone="ok"><p>✅ {t("installDone")}</p></Card>;
  // on the token page it is one button, with the steps only when asked
  if (compact)
    return (
      <div>
      <button
        className="btn full ghost"
        aria-expanded={steps}
        onClick={async () => {
          // the browser's own install box where it offers one (needs https); otherwise say how to do it by hand
          if (!ev) return setSteps((x) => !x);
          held = null; // it can be used only once
          await ev.prompt();
          const c = await ev.userChoice;
          if (c.outcome === "accepted") setInstalled(true);
          setEv(null);
        }}
      >
        📲 {t("installNow")}
      </button>
      {steps && !ev && (
        <ol className="steps">
          {(ios ? ["installIos1", "installIos2", "installIos3"] : ["installAnd1", "installAnd2", "installAnd3"]).map((k) => <li key={k}>{t(k)}</li>)}
        </ol>
      )}
      </div>
    );
  return (
    <>
    {asking && (
      // closes with the Android back key too, which counts as "Later"
      <dialog ref={box} className="ask" aria-labelledby="install-title" onClose={later}>
        {logoVersion > 0 ? <img className="ask-logo" src={`/api/public/clinic/${slug}/logo?v=${logoVersion}`} alt="" /> : <div className="ask-icon" aria-hidden="true">📲</div>}
        <p id="install-title">{t("installAsk", { name })}</p>
        {!ev && (
          <ol className="push-why">
            {["installIos1", "installIos2", "installIos3"].map((k) => <li key={k}>{t(k)}</li>)}
          </ol>
        )}
        <div className={ev ? "ask-row" : ""}>
          <button type="button" className={"btn ghost" + (ev ? "" : " full")} onClick={later}>{t("pushLater")}</button>
          {ev && <button type="button" className="btn" onClick={installNow}>{t("installNow")}</button>}
        </div>
      </dialog>
    )}
    <Card tone="info">
      <p><b>📲 {t("installApp")}</b></p>
      <button
        className="btn full"
        aria-expanded={steps}
        onClick={async () => {
          // the browser's own install box where it offers one (needs https); otherwise say how to do it by hand
          if (!ev) return setSteps((x) => !x);
          held = null; // it can be used only once
          await ev.prompt();
          const c = await ev.userChoice;
          if (c.outcome === "accepted") setInstalled(true);
          setEv(null);
        }}
      >
        {t("installNow")}
      </button>
      {steps && !ev && (
        <ol className="steps">
          {(ios ? ["installIos1", "installIos2", "installIos3"] : ["installAnd1", "installAnd2", "installAnd3"]).map((k) => <li key={k}>{t(k)}</li>)}
        </ol>
      )}
    </Card>
    </>
  );
}
