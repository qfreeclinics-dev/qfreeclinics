import { qrMatrix } from "@/lib/qr";

/** The Android app's own share function (android/.../MainActivity.java). A WebView cannot share files by itself. */
type AndroidApp = { shareImage: (base64Png: string, text: string) => void };

/** Our icon from the brand folder. null when it cannot be loaded: the poster is then drawn without it. */
async function loadMark(): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.src = "/brand/icon.svg";
  return img.decode().then(() => img, () => null);
}

function drawPoster(name: string, link: string, icon: HTMLImageElement | null): HTMLCanvasElement {
  const m = qrMatrix(link);
  const size = 1000;
  const cell = Math.floor(880 / m.length);
  const left = Math.floor((size - cell * m.length) / 2);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = 1200;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#000";
  g.textAlign = "center";
  g.font = "bold 52px sans-serif";
  g.fillText(name, size / 2, 90, 940);
  m.forEach((row, y) => row.forEach((dark, x) => dark && g.fillRect(left + x * cell, 150 + y * cell, cell, cell)));
  g.font = "36px sans-serif";
  g.fillText("Scan with your phone and take a token", size / 2, 1100, 940);
  g.font = "28px sans-serif";
  g.fillText(link, size / 2, 1140, 940);
  g.fillStyle = "#0d5c63";
  g.font = "bold 26px sans-serif";
  const brand = "Powered by QFree Clinics";
  const mark = 36;
  const gap = icon ? mark + 10 : 0;
  const width = gap + g.measureText(brand).width;
  if (icon) g.drawImage(icon, (size - width) / 2, 1156, mark, mark);
  g.fillStyle = "#0d5c63";
  g.textAlign = "left";
  g.fillText(brand, (size - width) / 2 + gap, 1183);
  return c;
}

/**
 * Downloads the QR poster as a picture. The Android app's WebView cannot download, so there the picture goes to the
 * phone's share screen, from where it can be saved.
 */
export async function downloadQr(name: string, link: string, text: string): Promise<void> {
  const url = drawPoster(name, link, await loadMark()).toDataURL("image/png");
  const app = (window as unknown as { ClinicApp?: AndroidApp }).ClinicApp;
  if (app) {
    app.shareImage(url.slice(url.indexOf(",") + 1), text);
    return;
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/[^A-Za-z0-9]+/g, "-")}-qr.png`;
  a.click();
}
