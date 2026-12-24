"use client";
import { useEffect } from "react";

/**
 * Required fields are highlighted only after a save is tried with something missing.
 * Inside a <form> the browser does the checking itself. A button outside a form carries `data-check`:
 * the fields of its card are checked first, and the click goes no further while one is not filled.
 */
export function useMissingFields() {
  useEffect(() => {
    const mark = (e: Event) => (e.target as HTMLElement).setAttribute("data-missing", "");
    const check = (e: MouseEvent) => {
      const button = (e.target as Element).closest("[data-check]");
      const box = button?.closest("form, .card");
      if (!box) return;
      const bad = [...box.querySelectorAll<HTMLInputElement>("input, select, textarea")].filter((f) => !f.checkValidity());
      if (!bad.length) return;
      e.preventDefault();
      e.stopPropagation();
      bad[0].reportValidity();
    };
    document.addEventListener("invalid", mark, true);
    document.addEventListener("click", check, true);
    return () => {
      document.removeEventListener("invalid", mark, true);
      document.removeEventListener("click", check, true);
    };
  }, []);
}
