"use client";
import { useEffect } from "react";
import { api } from "./client";

const SPLASH_MS = 1500;
const installed = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

/** What makes the installed app feel like an app: the opening screen, and a back button that does not close it. */
export default function AppShell() {
  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("splashing")) return;
    const id = setTimeout(() => {
      root.classList.remove("splashing");
      try {
        sessionStorage.setItem("splashed", "1");
      } catch {
        /* storage blocked */
      }
    }, SPLASH_MS);
    return () => clearTimeout(id);
  }, []);

  // once a day of use, the login's days start afresh (an installed app can stay open for days, so also on coming back)
  useEffect(() => {
    const renew = () => {
      const today = new Date().toDateString();
      try {
        if (document.visibilityState !== "visible" || localStorage.getItem("ct_renewed") === today) return;
      } catch {
        return; // storage blocked
      }
      void api("/api/auth/renew", "POST").then((r) => {
        // noted only when a login was renewed, so one made later today is renewed on the next opening
        if (r.ok && (r.data as { ok?: boolean }).ok) localStorage.setItem("ct_renewed", today);
      });
    };
    renew();
    document.addEventListener("visibilitychange", renew);
    return () => document.removeEventListener("visibilitychange", renew);
  }, []);

  useEffect(() => {
    if (!installed()) return;
    let armed = false;
    // One extra history entry above the first screen: "back" lands on the first screen, and we step forward again.
    // Added on a tap, because phones skip entries a page adds by itself. The spread keeps the router's own state.
    const arm = () => {
      if (armed) return;
      armed = true;
      history.replaceState({ ...history.state, qfBase: true }, "");
      history.pushState({ ...history.state, qfBase: false }, "");
    };
    const back = (e: PopStateEvent) => {
      if (e.state?.qfBase) history.pushState({ ...e.state, qfBase: false }, "");
    };
    window.addEventListener("pointerup", arm, true);
    window.addEventListener("keydown", arm, true);
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("pointerup", arm, true);
      window.removeEventListener("keydown", arm, true);
      window.removeEventListener("popstate", back);
    };
  }, []);

  return (
    <div className="splash" aria-hidden="true">
      <i />
      <b />
      <small><span className="by">Powered by </span>QFree Clinics</small>
    </div>
  );
}
