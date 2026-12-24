import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

export const backendUrl = () => (process.env.BACKEND_URL || process.env.API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

/** Browsers always send Origin on cross-site writes; anything that names another host is refused. */
export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.method === "GET" || request.headers.get("sec-fetch-site") !== "cross-site";
  try { return new URL(origin).host === request.headers.get("host"); } catch { return false; }
}

/** A one-way token for rate limiting, so no IP address is passed on or stored. */
export function caller(request: NextRequest): string {
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  return createHash("sha256").update(`${ip}${process.env.API_TOKEN || ""}`).digest("hex").slice(0, 16);
}
