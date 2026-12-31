// The tokens this phone knows at a clinic, shown on the clinic page (and so in the installed app).
const todayIST = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
export interface Saved { code: string; n: number; name?: string; day: string }
export const savedTokens = (slug: string): Saved[] => {
  try {
    const v = JSON.parse(localStorage.getItem("ct_last_" + slug) ?? "[]") as Saved | Saved[] | null;
    return (Array.isArray(v) ? v : v ? [v] : []).filter((x) => x.code && x.day >= todayIST());
  } catch {
    return []; // storage blocked
  }
};

/** Keeps a token opened from its link, so that the installed app shows it too. */
export function keepToken(slug: string, token: Saved): void {
  const others = savedTokens(slug).filter((x) => x.code !== token.code);
  try {
    localStorage.setItem("ct_last_" + slug, JSON.stringify([...others, token].slice(-6)));
  } catch {
    /* storage blocked */
  }
}
