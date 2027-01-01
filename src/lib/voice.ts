// What was said into the microphone at the desk, split into a patient's name and mobile number.

const DIGIT: Record<string, string> = { zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };
const TIMES: Record<string, number> = { double: 2, triple: 3 };
/** words people say around the details, which are not part of a name */
const FILLER = new Set(["name", "is", "mobile", "number", "phone", "and"]);

export function parseVoice(said: string): { name: string; mobile: string } {
  const words: string[] = [];
  let digits = "";
  let times = 1;
  for (const w of said.replace(/[^A-Za-z0-9.' ]+/g, " ").split(/\s+/).filter(Boolean)) {
    const low = w.toLowerCase().replace(/\.$/, "");
    if (TIMES[low]) {
      times = TIMES[low];
      continue;
    }
    const d = /^\d+$/.test(low) ? low : DIGIT[low];
    if (d !== undefined) digits += d[0].repeat(times - 1) + d;
    else if (!FILLER.has(low)) words.push(w.replace(/\.$/, ""));
    times = 1;
  }
  // "+91" said in front of the ten digits
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  return { name: words.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ").slice(0, 40), mobile: digits.slice(0, 10) };
}
