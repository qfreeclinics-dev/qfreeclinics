import { tokenNo } from "./numbering.ts";
import { to12 } from "./time12.ts";
import en from "../messages/en.json";

const DICT: Record<string, string> = en;

export function translate(key: string, vars?: Record<string, string | number>): string {
  const s = DICT[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => k === "n" && typeof vars[k] === "number" ? String(tokenNo(vars[k])) : to12(String(vars[k] ?? ""))) : s;
}
