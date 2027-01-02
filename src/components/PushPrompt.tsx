"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card } from "./ui";
import { enablePush, pushActive, pushSupported, type PushResult } from "./pushClient";

/** iPhone / iPad allows web push only from the Home Screen icon, over https. (iPadOS calls itself a Mac.) */
const iosInBrowser = () =>
  window.isSecureContext &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) &&
  (navigator as unknown as { standalone?: boolean }).standalone !== true;

const installedApp = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

// "Later" keeps the box away for a while; closing the app forgets it, so the next opening reminds again.
const SNOOZE_KEY = "ct_push_later";
const SNOOZE_MS = 30 * 60000;
const snoozed = () => {
  try {
    return Date.now() - Number(sessionStorage.getItem(SNOOZE_KEY) ?? 0) < SNOOZE_MS;
  } catch {
    return false;
  }
};

/**
 * "Get alerts on this phone" for a logged-in patient. Renders nothing when it is not useful.
 * In the installed app a box in the middle of the screen explains why and keeps reminding until notifications are on.
 */
export default function PushPrompt() {
  const { t } = useApp();
  const [show, setShow] = useState(false);
  const [res, setRes] = useState<PushResult | null>(null);
  const [needsHomeScreen, setNeedsHomeScreen] = useState(false);
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState(false); // registering the phone takes a few seconds
  const box = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const check = async () => {
      const me = await api<{ mobile: string | null }>("/api/me");
      const key = await api<{ key: string | null }>("/api/push/key");
      if (!me.ok || !me.data.mobile || !key.data.key) return;
      if (pushSupported()) {
        const on = await pushActive();
        setShow(!on);
        // blocked earlier: the browser will not ask again, so the box explains how to switch it on in the settings
        setRes(!on && Notification.permission === "denied" ? "denied" : null);
        setModal(!on && installedApp() && !snoozed());
      } else if (iosInBrowser()) {
        setNeedsHomeScreen(true);
        setShow(true);
      }
    };
    void check();
    // coming back to the app (for example from the phone's settings) checks again
    const back = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  useEffect(() => {
    const d = box.current;
    if (modal && d && !d.open) d.showModal();
  }, [modal]);

  async function allow() {
    setBusy(true);
    const r = await enablePush();
    setBusy(false);
    setRes(r);
    if (r === "ok") {
      setModal(false);
      setShow(false);
    }
  }

  function later() {
    try {
      sessionStorage.setItem(SNOOZE_KEY, String(Date.now()));
    } catch {
      /* storage blocked */
    }
    setModal(false);
  }

  if (!show) return null;
  const blocked = res === "denied";
  const label = (idle: string) => (busy ? <><i className="spin" aria-hidden="true" />{t("pushWait")}</> : idle);
  return (
    <>
      <Card tone="info">
        <p>{t("pushAsk")}</p>
        {needsHomeScreen ? (
          <p className="hint">{t("push_unsupported")}</p>
        ) : (
          <button className="btn full" onClick={allow} disabled={busy}>
            {label(t("pushEnable"))}
          </button>
        )}
        {res && res !== "ok" && <p className="err">{t("push_" + res)}</p>}
      </Card>
      {modal && (
        // closes with the Android back key too, which counts as "Later"
        <dialog ref={box} className="ask" aria-labelledby="push-title" onClose={later}>
          <div className="ask-icon" aria-hidden="true">🔔</div>
          <p id="push-title">{t("pushTitle")}</p>
          <ul className="push-why">
            <li>{t("pushWhy1")}</li>
            <li>{t("pushWhy2")}</li>
            <li>{t("pushWhy3")}</li>
          </ul>
          <p className="hint">{t(blocked ? "pushBlockedSteps" : "pushHow")}</p>
          {res && res !== "ok" && !blocked && <p className="err">{t("push_" + res)}</p>}
          <div className="ask-row">
            <button type="button" className="btn ghost" onClick={later} disabled={busy}>{t("pushLater")}</button>
            {!blocked && <button type="button" className="btn" onClick={allow} disabled={busy}>{label(t("pushAllow"))}</button>}
          </div>
        </dialog>
      )}
    </>
  );
}
