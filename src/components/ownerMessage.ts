/** WhatsApp link that sends a clinic's owner what they need: how to log in, and the page for patients. */
export function ownerWhatsApp(t: (key: string, vars?: Record<string, string | number>) => string, name: string, patientLink: string, ownerMobile: string): string {
  // the patient link is built from APP_URL, so the login page is on the same address
  const login = new URL("/login", patientLink).href;
  return `https://wa.me/91${ownerMobile}?text=${encodeURIComponent(t("waOwner", { name, login, mobile: ownerMobile, link: patientLink }))}`;
}
