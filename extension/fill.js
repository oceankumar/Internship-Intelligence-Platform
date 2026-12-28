// Reads a form and fills it. No network, no page-specific scripts: it works from what each field says it is.
(() => {
  const clean = (s) => (s || "").replace(/\s+/g, " ").replace(/[*✱]|\((?:required|optional)\)/gi, "").trim();
  const visible = (el) => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return (r.width > 1 && r.height > 1 && c.visibility !== "hidden" && c.display !== "none") || el.type === "file"; };

  function label(el) {
    const byId = (ids) => clean((ids || "").split(/\s+/).map((i) => document.getElementById(i)?.innerText || "").join(" "));
    const own = byId(el.getAttribute("aria-labelledby")) || (el.id && clean(document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.innerText)) || clean(el.getAttribute("aria-label"));
    if (own) return own;
    const wrap = el.closest("label"); if (wrap && clean(wrap.innerText) && el.type !== "radio" && el.type !== "checkbox") return clean(wrap.innerText);
    for (let p = el.parentElement, n = 0; p && n < 4; p = p.parentElement, n++) {
      const l = p.querySelector("label, legend, [class*=label i], [class*=question i]"); if (l && !l.contains(el) && clean(l.innerText)) return clean(l.innerText).slice(0, 200);
    }
    return clean(el.placeholder) || clean((el.name || el.id || "").replace(/[_\-[\]]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2"));
  }
  const groupLabel = (el) => {
    const g = el.closest("fieldset, [role=radiogroup], [role=group]"), l = g?.querySelector("legend") || (g?.getAttribute("aria-labelledby") && document.getElementById(g.getAttribute("aria-labelledby").split(" ")[0]));
    if (l) return clean(l.innerText);
    for (let p = el.parentElement, n = 0; p && n < 6; p = p.parentElement, n++) { const many = p.querySelectorAll(`input[name="${CSS.escape(el.name)}"]`).length; if (many > 1) { const t = [...p.childNodes].concat([...(p.parentElement?.childNodes || [])]).find((x) => !(x.contains && x.contains(el)) && clean(x.innerText || x.textContent).length > 3); if (t) return clean(t.innerText || t.textContent).slice(0, 200); } }
    return "";
  };
  const optionText = (el) => clean((el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.innerText) || el.closest("label")?.innerText || el.value);

  function fields(root = document) {
    const out = [], seen = new Set();
    for (const el of root.querySelectorAll("input, textarea, select")) {
      const type = (el.type || "").toLowerCase();
      if (["hidden", "submit", "button", "reset", "image", "password", "search"].includes(type) || el.disabled || el.readOnly || !visible(el) || el.closest("[data-internai]")) continue;
      if (type === "radio") { if (!el.name || seen.has(el.name)) continue; seen.add(el.name); out.push({ el, type, label: groupLabel(el), options: [...document.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)] }); }
      else if (type === "checkbox") out.push({ el, type, label: optionText(el) });
      else out.push({ el, type: el.tagName === "SELECT" ? "select" : el.tagName === "TEXTAREA" ? "textarea" : type || "text", label: label(el) });
    }
    return out;
  }

  // Personal or per-job answers: never guessed, and pay is never carried from one job to the next.
  const PRIVATE = /\b(gender|sex|race|ethnic|disab|veteran|religio|caste|marital|pronoun|criminal|convict|date of birth|dob|aadhaar|aadhar|\bpan\b|passport|ssn|social security)\b/i;
  const PAY = /\b(salary|ctc|compensation|stipend|expected pay|pay expect|notice buyout)\b/i;
  const ONE_JOB = /why (do|are|would|this|our|us)|interest(s|ed)? (you|in)|cover letter|about (our|this) (company|role|team)|join (us|our)/i; // belongs to one application
  const RULES = [
    ["first", /^(legal )?(first|given|preferred first) ?name|^first$/i], ["last", /^(legal )?(last|family|sur) ?name|^surname|^last$/i], ["name", /(full|your|legal|candidate|applicant)? ?name$|^name\b/i],
    ["email", /e-?mail/i], ["phone", /phone|mobile|contact (number|no)|whatsapp/i], ["linkedin", /linked ?in/i], ["github", /git ?hub/i], ["site", /portfolio|website|personal (site|url)|other (link|url)/i],
    ["city", /^(current )?(city|location)|where are you (based|located)|current (city|location)/i], ["country", /^country|country of residence/i], ["company", /(current|latest|most recent|present) (company|employer|organi[sz]ation)|^company$|^employer$/i], ["title", /(current|latest|most recent|present) (job )?(title|role|position|designation)|^(job )?title$/i],
    ["school", /school|college|university|institut/i], ["degree", /degree|qualification/i], ["grad", /(graduat|passing|completion).{0,18}(year|date)|year of (graduation|passing)|batch/i], ["years", /(total|years of|how many years).{0,24}(experience|work)|^experience( \(?years)?/i], ["skills", /^(key |technical |relevant )?skills/i], ["letter", /cover letter|why (do you|are you|would you)|motivation|tell us about yourself|anything else/i],
  ];
  const STOP = new Set("the a an of to in for you your are is do does have has with and or what how please this our we be would will at on any".split(" "));
  const tokens = (s) => [...new Set(clean(s).toLowerCase().replace(/[^a-z0-9+#. ]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)))];
  function recall(question, learned) {
    const q = tokens(question); if (!q.length) return null; let best = null, top = 0;
    for (const [k, v] of Object.entries(learned || {})) { const t = tokens(k), both = t.filter((w) => q.includes(w)).length, score = both / (q.length + t.length - both || 1); if (score > top) { top = score; best = v; } }
    return top >= 0.7 ? best : null;
  }

  function answer(f, me) {
    const l = f.label; if (!l) return null;
    const known = PAY.test(l) || ONE_JOB.test(l) ? null : recall(l, me.learned); if (known) return { value: known, from: "learned" };
    if (PRIVATE.test(l) || PAY.test(l)) return null;
    const skill = l.match(/years.{0,30}(?:with|of|in|using)\s+([A-Za-z0-9+#. ]{2,24})/i); if (skill && !/experience|work/i.test(skill[1])) return null;
    if (f.type === "email" && me.email) return { value: me.email, from: "resume" };
    if (f.type === "tel" && me.phone) return { value: me.phone, from: "resume" };
    if (l.length > 90 && f.type !== "textarea") return null;
    const rule = RULES.find(([, r]) => r.test(l)); return rule && me[rule[0]] ? { value: String(me[rule[0]]), from: "resume" } : null;
  }

  const fire = (el, ...names) => names.forEach((n) => el.dispatchEvent(new Event(n, { bubbles: true })));
  function type(el, value) { // through the native setter, so React and Vue forms notice
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    el.focus(); Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value); fire(el, "input", "change"); el.blur();
  }
  const pick = (list, text, want) => { const w = want.toLowerCase().trim(); return list.find((o) => text(o).toLowerCase() === w) || list.find((o) => { const t = text(o).toLowerCase(); return t.length > 1 && (t.startsWith(w) || w.startsWith(t)); }) || (w.length > 3 ? list.find((o) => text(o).toLowerCase().includes(w)) : null); };

  function put(f, value) {
    const { el } = f;
    if (f.type === "select") { const o = pick([...el.options].filter((x) => x.value), (x) => clean(x.text), value); if (!o) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(el, o.value); fire(el, "input", "change"); return true; }
    if (f.type === "radio") { const o = pick(f.options, optionText, value); if (!o) return false; if (!o.checked) o.click(); return true; }
    if (f.type === "number") { const n = String(value).match(/\d+(\.\d+)?/); if (!n) return false; value = n[0]; }
    if (f.type === "url" && !/^https?:/.test(value)) value = "https://" + value;
    if (f.type === "date" || f.type === "month") return false;
    const max = Number(el.maxLength); type(el, max > 0 ? value.slice(0, max) : value); return Boolean(el.value);
  }
  function attach(el, file) {
    const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0)), t = new DataTransfer(); t.items.add(new File([bytes], file.name, { type: file.type }));
    el.files = t.files; fire(el, "input", "change"); return el.files.length === 1;
  }
  const empty = (f) => (f.type === "radio" ? !f.options.some((o) => o.checked) : f.type === "file" ? !f.el.files.length : f.type === "checkbox" ? false : !f.el.value);
  const required = (f) => f.el.required || f.el.getAttribute("aria-required") === "true" || f.options?.some((o) => o.required);

  async function fill(me, onStep = () => {}) {
    const all = fields(), done = [], left = []; let resume = false;
    for (const f of all) {
      if (f.type === "checkbox") { if (required(f) && !f.el.checked) left.push(f); continue; } // consent is the person's to give
      if (!empty(f)) continue;
      let ok = false, from = "";
      if (f.type === "file") { const what = f.label + " " + f.el.name + " " + f.el.id; if (me.file && !resume && !/cover|photo|transcript|portfolio/i.test(what)) { ok = resume = attach(f.el, me.file); from = "resume"; } }
      else { const a = answer(f, me); if (a) { ok = put(f, a.value); from = a.from; } }
      (ok ? done : left).push(Object.assign(f, { from })); if (ok) { onStep(f, done.length); await new Promise((r) => setTimeout(r, 45)); }
    }
    return { done, left };
  }
  const readBack = (f) => (f.type === "radio" ? optionText(f.options.find((o) => o.checked) || { value: "" }) : f.type === "select" ? clean(f.el.selectedOptions[0]?.text) : clean(f.el.value));
  const learnable = (f) => Boolean(f.label) && !PRIVATE.test(f.label) && !PAY.test(f.label) && !ONE_JOB.test(f.label) && !["file", "checkbox", "date"].includes(f.type) && !/password|otp|card|cvv|bank|captcha/i.test(f.label);
  globalThis.InternAIFill = { fields, answer, fill, readBack, learnable, recall, label };
})();
