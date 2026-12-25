"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "./client";
import { homeClinic } from "./home";

/** When the installed app is opened on the front page, go to the person's own screen. Browsers keep the front page. */
export default function AppStart() {
  const router = useRouter();
  useEffect(() => {
    const installed = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true || "ClinicApp" in window;
    if (!installed) return;
    void (async () => {
      const me = await api<{ mobile: string | null; isSuper?: boolean; clinics?: unknown[] }>("/api/me");
      const slug = homeClinic();
      if (me.data.isSuper) router.replace("/admin");
      else if (me.data.clinics?.length) router.replace("/clinic");
      else if (slug) router.replace(`/c/${slug}`);
      else if (me.data.mobile) router.replace("/my");
    })();
  }, [router]);
  return null;
}
