// Which clinic this phone belongs to, so that logout and reopening the installed app land on that clinic.
import { api } from "./client";

const KEY = "ct_home";

export function rememberClinic(slug: string): void {
  try {
    localStorage.setItem(KEY, slug);
  } catch {
    /* storage blocked */
  }
  void keepBrand(slug);
}

/** The clinic's name and logo, for the opening screen of the installed app (which shows before anything is loaded). */
async function keepBrand(slug: string): Promise<void> {
  const r = await api<{ name: string; appName?: string; logoVersion: number }>(`/api/public/clinic/${slug}`);
  if (!r.ok) return;
  const logo = r.data.logoVersion > 0 ? `/api/public/clinic/${slug}/logo?v=${r.data.logoVersion}` : "";
  try {
    localStorage.setItem("ct_brand", JSON.stringify({ name: r.data.appName || r.data.name, logo }));
  } catch {
    /* storage blocked */
  }
}

export function homeClinic(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export const ADMIN_LOGIN = "/admin";

/**
 * Logs out and says where to go next. From a clinic's screen: that clinic's page before login.
 * Otherwise the super admin goes to the admin login, and others to their own clinic page or the front page.
 */
export async function logoutHome(clinicSlug?: string): Promise<string> {
  const me = await api<{ isSuper?: boolean; clinics?: { slug: string }[] }>("/api/me");
  await api("/api/auth/logout", "POST");
  if (clinicSlug) return `/c/${clinicSlug}`;
  if (me.data.isSuper) return ADMIN_LOGIN;
  const saved = homeClinic();
  const slug = me.data.clinics?.find((c) => c.slug === saved)?.slug ?? me.data.clinics?.[0]?.slug ?? saved;
  return slug ? `/c/${slug}` : "/";
}
