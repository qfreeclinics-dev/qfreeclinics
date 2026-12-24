import en from "../messages/en.json";

const DICT: Record<string, string> = en;

export function translate(key: string, vars?: Record<string, string | number>): string {
  const s = DICT[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? "")) : s;
}
