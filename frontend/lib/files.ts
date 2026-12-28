"use client";
/** The original Word file, kept in this browser so a tailored copy can keep its design. */
export interface Original { name: string; bytes: ArrayBuffer }

function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => { const r = indexedDB.open("internai", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T | null> {
  try { const d = await db(); return await new Promise((ok, no) => { const r = f(d.transaction("files", mode).objectStore("files")); r.onsuccess = () => ok(r.result ?? null); r.onerror = () => no(r.error); }); } catch { return null; }
}
export const keepOriginal = (file: Original) => run("readwrite", (s) => s.put(file, "original"));
export const getOriginal = () => run<Original>("readonly", (s) => s.get("original"));
export const dropOriginal = () => run("readwrite", (s) => s.delete("original"));

export function save(name: string, data: BlobPart, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const isWord = (o: Original | null): o is Original => Boolean(o && /\.docx$/i.test(o.name));

async function wordFile(original: Original, edits: { before: string; after: string }[]): Promise<ArrayBuffer> {
  let raw = ""; const b = new Uint8Array(original.bytes); for (let i = 0; i < b.length; i += 8192) raw += String.fromCharCode(...b.subarray(i, i + 8192));
  return ask({ file: btoa(raw), edits: edits.map(({ before, after }) => ({ before, after })) });
}
async function ask(body: unknown): Promise<ArrayBuffer> {
  const r = await fetch("/api/docx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || "The file couldn't be made. Try again.");
  return r.arrayBuffer();
}
/** Accepted fixes go into the stored Word file too, so later downloads include them. */
export async function fixOriginal(edits: { before: string; after: string }[]) {
  const original = await getOriginal(); if (isWord(original)) await keepOriginal({ name: original.name, bytes: await wordFile(original, edits) });
}

/** Word download: their own file with only the words changed when we have it, a clean one otherwise. */
export async function downloadWord(name: string, text: string, edits: { before: string; after: string }[], original: Original | null) {
  save(name, isWord(original) ? await wordFile(original, edits) : await ask({ text }), WORD);
}
