"use client";
import { translate } from "@/lib/i18n";

/**
 * The app's own "are you sure?" box, instead of the browser's confirm(). Resolves true only for the yes button.
 * A native <dialog>: it keeps the focus inside, closes with Escape / the Android back key, and needs no library.
 */
export function ask(message: string, opts: { yes?: string; danger?: boolean } = {}): Promise<boolean> {
  if (document.querySelector("dialog[data-question]")) return Promise.resolve(false); // one question at a time
  const d = document.createElement("dialog");
  d.className = "ask" + (opts.danger ? " danger" : "");
  d.dataset.question = "";
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text: string) => {
    const x = document.createElement(tag);
    x.className = cls;
    x.textContent = text; // never HTML: the message can carry a patient's name
    return x;
  };
  const no = el("button", "btn ghost", translate("askNo"));
  const yes = el("button", "btn ask-yes", opts.yes ?? translate("askYes"));
  const row = el("div", "ask-row", "");
  no.type = yes.type = "button";
  row.append(no, yes);
  d.append(el("div", "ask-icon", opts.danger ? "!" : "?"), el("p", "", message), row);
  document.body.append(d);
  return new Promise((done) => {
    d.addEventListener("close", () => {
      d.remove();
      done(d.returnValue === "yes");
    });
    no.onclick = () => d.close("no");
    yes.onclick = () => d.close("yes");
    d.onclick = (e) => e.target === d && d.close("no"); // tap outside
    d.showModal();
    no.focus(); // Enter does not confirm by accident
  });
}
