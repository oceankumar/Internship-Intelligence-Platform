import type { Edit } from "./types";

const HEAD = /^(professional |career |technical |work |academic |personal |key |relevant )*(summary|profile|objective|education|experience|work history|employment|internships?|projects?|skills?|technologies|certifications?|courses?|achievements?|awards?|honou?rs|leadership|activities|volunteering|publications?|positions? of responsibility|languages|interests|about( me)?)( (and|&) .{2,30})?:?$/i;
const MARK = /^[•●▪■◦‣·*–-]\s+/;
export interface Line { raw: string; text: string; kind: "name" | "contact" | "heading" | "bullet" | "text" }

export function lines(text: string): Line[] {
  const all = text.split("\n").filter((l) => l.trim());
  const first = all.findIndex((l) => HEAD.test(l.trim()));
  return all.map((raw, i) => {
    const t = raw.trim();
    if (HEAD.test(t)) return { raw, text: t, kind: "heading" };
    if (i === 0) return { raw, text: t, kind: "name" };
    if (first > 0 && i < first) return { raw, text: t, kind: "contact" };
    return MARK.test(t) ? { raw, text: t.replace(MARK, ""), kind: "bullet" } : { raw, text: t, kind: "text" };
  });
}

/** Word-level difference: what stays, what goes, what comes in. */
export function diff(before: string, after: string): [string, "same" | "out" | "in"][] {
  const a = before.split(/(\s+)/), b = after.split(/(\s+)/), n = a.length, m = b.length;
  const t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out: [string, "same" | "out" | "in"][] = [];
  const put = (s: string, k: "same" | "out" | "in") => { const last = out.at(-1); if (last && last[1] === k) last[0] += s; else out.push([s, k]); };
  let i = 0, j = 0;
  while (i < n || j < m) { if (i < n && j < m && a[i] === b[j]) { put(a[i], "same"); i++; j++; } else if (i < n && (j >= m || t[i + 1][j] >= t[i][j + 1])) put(a[i++], "out"); else put(b[j++], "in"); }
  return out;
}
export function applyEdits(text: string, edits: Edit[]): string {
  const all = text.split("\n");
  for (const e of edits) { const i = all.indexOf(e.before); if (i >= 0) all[i] = e.after; }
  return all.join("\n");
}

export const TEMPLATES = { classic: "Classic", modern: "Modern", compact: "Compact" } as const;
export type Template = keyof typeof TEMPLATES;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const STYLE: Record<Template, string> = {
  classic: "body{font:10.5pt/1.45 Georgia,serif}h1{text-align:center;font-size:22pt}.c{text-align:center}h2{border-bottom:1px solid #222;font-size:11pt;letter-spacing:.06em;text-transform:uppercase}",
  modern: "body{font:10.5pt/1.5 'Helvetica Neue',Arial,sans-serif}h1{font-size:24pt;letter-spacing:-.02em}h2{font-size:12.5pt;border-left:5px solid #141618;padding-left:8px}",
  compact: "body{font:9.5pt/1.35 Calibri,Arial,sans-serif}h1{font-size:18pt}h2{font-size:10.5pt;border-bottom:1px solid #bbb}ul{margin:2px 0}",
};

/** Real, selectable text in a one-column page, so hiring software can read the PDF. */
export function printPdf(text: string, template: Template = "classic") {
  let html = "", list = false;
  for (const l of lines(text)) {
    if (l.kind === "bullet") { if (!list) { html += "<ul>"; list = true; } html += `<li>${esc(l.text)}</li>`; continue; }
    if (list) { html += "</ul>"; list = false; }
    html += l.kind === "name" ? `<h1>${esc(l.text)}</h1>` : l.kind === "heading" ? `<h2>${esc(l.text)}</h2>` : `<p class="${l.kind === "contact" ? "c" : ""}">${esc(l.text)}</p>`;
  }
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0"; f.title = "Print preview"; document.body.append(f);
  const d = f.contentDocument!; d.open();
  d.write(`<!doctype html><title>${esc(text.split("\n")[0] || "Resume")}</title><style>@page{margin:15mm 16mm}body{color:#141618;margin:0}h1{margin:0 0 3px}h2{margin:13px 0 5px}p{margin:2px 0}ul{margin:3px 0 5px;padding-left:17px}li{margin:2px 0;break-inside:avoid}${STYLE[template]}</style>${html}${list ? "</ul>" : ""}`);
  d.close(); setTimeout(() => { f.contentWindow!.focus(); f.contentWindow!.print(); setTimeout(() => f.remove(), 1500); }, 150);
}
