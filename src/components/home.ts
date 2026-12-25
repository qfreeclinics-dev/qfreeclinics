// Which clinic this phone belongs to, so that logout and reopening the installed app land on that clinic.
import { api } from "./client";

const KEY = "ct_home";

export function rememberClinic(slug: string): void {
  try {
    localStorage.setItem(KEY, slug);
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

/** Logs out and says where to go next: the person's clinic page, or the front page. */
export async function logoutHome(): Promise<string> {
  const me = await api<{ isSuper?: boolean; clinics?: { slug: string }[] }>("/api/me");
  await api("/api/auth/logout", "POST");
  if (me.data.isSuper) return "/";
  const saved = homeClinic();
  const slug = me.data.clinics?.find((c) => c.slug === saved)?.slug ?? me.data.clinics?.[0]?.slug ?? saved;
  return slug ? `/c/${slug}` : "/";
}
