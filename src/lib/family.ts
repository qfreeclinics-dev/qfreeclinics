// One mobile number may hold a token for each person in the family: patient, mother, child and so on.
export const FAMILY_LIMIT = 4;

const key = (name: string) => name.toLowerCase().replace(/[\s.]+/g, "");

/** `open` = names already waiting on this number with this doctor today. The same person may not take a second token. */
export function canAddFamily(open: string[], name: string): boolean {
  return open.length < FAMILY_LIMIT && !open.some((n) => key(n) === key(name));
}
