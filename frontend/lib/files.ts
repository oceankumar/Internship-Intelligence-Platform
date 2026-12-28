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

/** Word download: their own file with only the words changed when we have it, a clean one otherwise. */
export async function downloadWord(name: string, text: string, edits: { before: string; after: string }[], original: Original | null) {
  let file = "";
  if (isWord(original)) { let s = ""; const b = new Uint8Array(original.bytes); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); file = btoa(s); }
  const r = await fetch("/api/docx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(file ? { file, edits: edits.map(({ before, after }) => ({ before, after })) } : { text }) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || "The file couldn't be made. Try again.");
  save(name, await r.arrayBuffer(), WORD);
}
