import { NextResponse } from "next/server";
import { hashToken } from "./hash.ts";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const fail = (error: string, status: number, extra: Record<string, unknown> = {}) => json({ error, ...extra }, status);

export const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();

/** A short one-way hash of the visitor's address, used only to stop one person from taking many tokens. */
export async function ipHash(req: Request): Promise<string> {
  return (await hashToken(`${process.env.SESSION_SECRET ?? "dev"}:ip:${clientIp(req)}`)).slice(0, 16);
}

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = await req.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
