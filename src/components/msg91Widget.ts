// Loads the MSG91 OTP widget with its own screen switched off (exposeMethods), so our login form stays.
type Done = (data: unknown) => void;
type Widget = {
  initSendOTP?: (config: object) => void;
  sendOtp?: (identifier: string, ok: Done, fail: Done) => void;
  verifyOtp?: (otp: string, ok: Done, fail: Done) => void;
};

const SCRIPTS = ["https://verify.msg91.com/otp-provider.js", "https://verify.phone91.com/otp-provider.js"];
const w = () => window as unknown as Widget;
let loading: Promise<void> | null = null;

function loadScript(i = 0): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPTS[i];
    s.onload = () => resolve();
    s.onerror = () => (i + 1 < SCRIPTS.length ? loadScript(i + 1).then(resolve, reject) : reject(new Error("MSG91 script did not load")));
    document.head.appendChild(s);
  });
}

async function start(config: { widgetId: string; tokenAuth: string }) {
  await loadScript();
  // The widget refuses to start without these two callbacks.
  w().initSendOTP?.({ ...config, exposeMethods: true, success: () => {}, failure: () => {} });
  // sendOtp appears a moment after start.
  for (let i = 0; i < 50 && !w().sendOtp; i++) await new Promise((r) => setTimeout(r, 100));
  if (!w().sendOtp) throw new Error("MSG91 widget did not start");
}

export async function widgetSend(config: { widgetId: string; tokenAuth: string }, mobile: string): Promise<void> {
  loading ??= start(config).catch((e) => {
    loading = null;
    throw e;
  });
  await loading;
  await new Promise((resolve, reject) => w().sendOtp!("91" + mobile, resolve, reject));
}

/** Gives back the access token that the server checks. */
export async function widgetVerify(code: string): Promise<string> {
  const data = await new Promise((resolve, reject) => {
    if (w().verifyOtp) w().verifyOtp!(code, resolve, reject);
    else reject(new Error("MSG91 widget did not start"));
  });
  return String((data as { message?: unknown } | null)?.message ?? "");
}
