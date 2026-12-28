import { NextRequest, NextResponse } from "next/server";
import { backendUrl, caller, sameOrigin } from "../../../lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ROUTES = /^(status|options|insights|resume|match|live|check|kit|tailor|docx|build|verify|samples\/[a-z]+|jobs\/[a-z0-9]{1,16})$/;
const CACHED = /^(status|options|insights|samples\/)/;
const MAX_BODY = 4_000_000;

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  if (!ROUTES.test(path)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!sameOrigin(request)) return NextResponse.json({ error: "Requests from other sites aren't allowed." }, { status: 403 });
  let body: ArrayBuffer | undefined;
  if (request.method === "POST") {
    if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return NextResponse.json({ error: "That file is over 4 MB. Export a smaller PDF and try again." }, { status: 413 });
    body = await request.arrayBuffer();
  }
  const headers: Record<string, string> = { "x-client": caller(request) };
  const type = request.headers.get("content-type");
  if (type) headers["content-type"] = type;
  if (process.env.API_TOKEN) headers.authorization = `Bearer ${process.env.API_TOKEN}`;
  try {
    const response = await fetch(`${backendUrl()}/api/${path}${request.nextUrl.search}`, { method: request.method, headers, body, cache: "no-store", signal: AbortSignal.timeout(18_000) });
    const out = new Headers({ "content-type": response.headers.get("content-type") || "application/json" });
    const timing = response.headers.get("server-timing");
    if (timing) out.set("server-timing", timing);
    out.set("cache-control", response.ok && request.method === "GET" && CACHED.test(path) ? "public, max-age=60, s-maxage=300, stale-while-revalidate=3600" : "no-store");
    return new NextResponse(response.body, { status: response.status, headers: out });
  } catch {
    return NextResponse.json({ error: "The matching service didn't answer. Try again in a few seconds." }, { status: 502 });
  }
}
export { proxy as GET, proxy as POST };
