"use client";
import { useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { Card } from "./ui";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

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
    link.href = `/api/public/clinic/${slug}/manifest?v=${logoVersion}`;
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
    <Card tone="info">
      <p><b>📲 {t("installApp")}</b></p>
      <p className="hint">{t("installHint")}</p>
      <button
        className="btn full"
        aria-expanded={steps}
        onClick={async () => {
          // the browser's own install box where it offers one (needs https); otherwise say how to do it by hand
          if (!ev) return setSteps((x) => !x);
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
  );
}
