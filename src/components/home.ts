// Which clinic this phone belongs to, so that logout and reopening the installed app land on that clinic.
import { translate } from "@/lib/i18n";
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

export interface Brand { slug: string; name: string; logo: string }

export function clinicBrand(): Brand | null {
  try {
    return JSON.parse(localStorage.getItem("ct_brand") ?? "null");
  } catch {
    return null;
  }
}

/** The clinic's name and logo, kept on the phone: the opening screen and the top bar show them instead of ours. */
async function keepBrand(slug: string): Promise<void> {
  const r = await api<{ name: string; appName?: string; logoVersion: number }>(`/api/public/clinic/${slug}`);
  if (!r.ok) return;
  const logo = r.data.logoVersion > 0 ? `/api/public/clinic/${slug}/logo?v=${r.data.logoVersion}` : "";
  try {
    localStorage.setItem("ct_brand", JSON.stringify({ slug, name: r.data.appName || r.data.name, logo }));
    window.dispatchEvent(new Event("ct-brand"));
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

/** A loader over the whole screen. A modal dialog, so it also covers an open bottom sheet. */
function coverScreen(): void {
  const d = document.createElement("dialog");
  d.className = "leaving";
  d.setAttribute("aria-busy", "true");
  d.setAttribute("aria-label", translate("logout"));
  d.addEventListener("cancel", (e) => e.preventDefault()); // Escape / back key must not close it
  d.append(document.createElement("i"));
  document.body.append(d);
  d.showModal();
}

/**
 * Every Logout button: the loader, the logout, then a fresh load of the next page. The fresh load also forgets
 * what the screens remembered about the person who just left.
 */
export async function leave(clinicSlug?: string): Promise<void> {
  coverScreen();
  window.location.replace(await logoutHome(clinicSlug));
}
