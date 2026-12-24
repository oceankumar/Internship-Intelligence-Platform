import { NextRequest, NextResponse } from "next/server";
import { markDown, provider, stream, TASKS, type Task, usable } from "../../../lib/llm";
import { caller, sameOrigin } from "../../../lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const hits = new Map<string, number[]>();
const LIMIT = 8, WINDOW = 60_000;

export async function GET(request: NextRequest) {
  const p = provider(request.headers.get("x-vercel-oidc-token"));
  const available = p ? await usable(p) : false;
  return NextResponse.json({ available, name: available ? p?.name : null }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Requests from other sites aren't allowed." }, { status: 403 });
  const p = provider(request.headers.get("x-vercel-oidc-token"));
  if (!p) return NextResponse.json({ error: "Writing help isn't switched on for this site." }, { status: 503 });
  const who = caller(request), now = Date.now(), recent = (hits.get(who) || []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) return NextResponse.json({ error: "That's a lot of drafts. Wait a minute and try again." }, { status: 429 });
  if (hits.size > 2000) hits.clear();
  hits.set(who, [...recent, now]);
  const body = await request.json().catch(() => null) as { task?: string; resume?: string; posting?: string; bullet?: string } | null;
  if (!body?.task || !(body.task in TASKS)) return NextResponse.json({ error: "Unknown request." }, { status: 422 });
  const cut = (text: unknown, n: number) => (typeof text === "string" ? text.slice(0, n) : "");
  const input = [`RESUME\n${cut(body.resume, 9000)}`, body.posting && `POSTING\n${cut(body.posting, 6000)}`, body.bullet && `BULLET\n${cut(body.bullet, 600)}`].filter(Boolean).join("\n\n");
  try {
    return new Response(await stream(p, body.task as Task, input, AbortSignal.any([request.signal, AbortSignal.timeout(50_000)])), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) {
    markDown();
    console.error("ai", error instanceof Error ? error.message : "failed");
    return NextResponse.json({ error: "The free writing model is busy or out of quota. The draft below still works." }, { status: 503 });
  }
}
