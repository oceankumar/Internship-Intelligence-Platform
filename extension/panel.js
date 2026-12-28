(async () => {
  document.getElementById("internai-copilot")?.remove();
  const host = document.createElement("div"); host.id = "internai-copilot"; host.dataset.internai = "1"; host.style.cssText = "all:initial;position:fixed;top:16px;right:16px;z-index:2147483647"; const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}.p{width:316px;background:#fff;color:#141618;border:1px solid #d3d7d0;border-radius:16px;box-shadow:0 18px 50px -18px rgba(20,22,24,.4);padding:16px;font-size:14px;line-height:1.45}.h{display:flex;align-items:center;justify-content:space-between;font-weight:800;font-size:16px}.h i{font-style:normal;background:#e5fd4f;border-radius:3px 6px 2px 5px;padding:0 3px}h2{font-size:21px;line-height:1.15;margin:14px 0 4px;letter-spacing:-.02em}p{margin:4px 0;color:#494e53}button{font:600 14px system-ui;border-radius:999px;border:1px solid #d3d7d0;background:#fff;color:#141618;min-height:38px;padding:0 14px;cursor:pointer}button.k{background:#141618;border-color:#141618;color:#fff;width:100%;min-height:44px;margin-top:12px}button.x{border:0;min-height:28px;padding:0 6px;font-size:18px}button:focus-visible{outline:2px solid #1f45e0;outline-offset:2px}ul{list-style:none;margin:10px 0 0;padding:0;max-height:190px;overflow:auto}li button{width:100%;text-align:left;border-radius:9px;margin-top:5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}select{width:100%;margin-top:4px;padding:8px;border:1px solid #d3d7d0;border-radius:9px;font-size:14px;background:#fff;color:#141618}label{display:block;margin-top:10px;font-weight:600}.n{font-size:12.5px;color:#646a70;margin-top:12px}</style><div class="p" role="dialog" aria-label="InternAI Copilot"><div class="h"><span>Intern<i>AI</i> Copilot</span><button class="x" aria-label="Close">×</button></div><div id="b" aria-live="polite"></div></div>`;
  document.documentElement.append(host);
  const body = root.getElementById("b"), F = globalThis.InternAIFill, esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  root.querySelector(".x").onclick = () => host.remove();
  const store = await chrome.storage.local.get(["me", "files", "learned"]); store.learned ||= {};
  const ours = /(^|\.)internai-xi\.vercel\.app$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);

  if (/(^|\.)linkedin\.com$/.test(location.hostname)) { body.innerHTML = `<h2>Not on LinkedIn</h2><p>LinkedIn doesn't allow tools that act on its pages, and can restrict accounts for it. Use Apply to open the company's own form, then click me there.</p>`; return; }

  const raw = ours ? localStorage.getItem("internai.v4") : null;
  if (ours && !document.querySelector("form[data-demo]")) {
    const state = raw && JSON.parse(raw).state, r = state?.profile;
    if (!r) { body.innerHTML = `<h2>Add your resume first</h2><p>Upload it on this site, then click me again.</p>`; return; }
    body.innerHTML = `<h2>Connecting…</h2>`;
    const c = r.contact, job = r.experience[0] || {}, edu = r.education[0] || {}, [first, ...rest] = (c.name || "").split(" ");
    const me = { name: c.name, first, last: rest.join(" "), email: c.email, phone: c.phone, linkedin: c.linkedin, github: c.github, site: c.links?.[0], city: c.city, country: c.country ? new Intl.DisplayNames(["en"], { type: "region" }).of(c.country) : "", company: job.org, title: job.title, school: edu.school, degree: edu.degree, grad: r.grad_year, years: String(Math.floor((r.months || 0) / 12)), skills: r.skills.slice(0, 15).map((s) => s.name).join(", ") };
    const word = async (name, text, label) => { const q = await fetch("/api/docx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }); if (!q.ok) return null; const b = new Uint8Array(await q.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { label, name, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", data: btoa(s) }; };
    const slug = (c.name || "My").replace(/\s+/g, "_"), sent = Object.values(state.tracked || {}).filter((t) => t.version).sort((a, b) => b.version.saved - a.version.saved).slice(0, 5);
    const files = (await Promise.all([word(`${slug}_Resume.docx`, r.text, "My resume"), ...sent.map((t) => word(t.version.name, t.version.text, `For ${t.job.company}: ${t.job.title}`))])).filter(Boolean);
    await chrome.storage.local.set({ me, files });
    body.innerHTML = `<h2>Connected</h2><p>${esc(c.name || "Your resume")} and ${files.length} resume ${files.length === 1 ? "file" : "files"} are ready.</p><p>Now open any job application and click me again.</p><p class="n">Kept in this browser only. Click me here after you change your resume.</p>`; return;
  }
  if (!store.me) { body.innerHTML = `<h2>Connect me first</h2><p>Open InternAI, upload your resume, and click me once there.</p><button class="k">Open InternAI</button>`; body.querySelector("button").onclick = () => window.open("https://internai-xi.vercel.app/start"); return; }

  const frame = [...document.querySelectorAll("iframe")].find((f) => /greenhouse\.io|lever\.co|ashbyhq|workable|smartrecruiters|icims/i.test(f.src));
  const count = F.fields().filter((f) => f.type !== "checkbox").length;
  if (count < 2) { body.innerHTML = frame ? `<h2>The form is in a frame</h2><p>Open it in its own tab and click me there.</p><button class="k">Open the form</button>` : `<h2>No form here yet</h2><p>Press Apply on the page first, then click me again. On multi-page forms, click me on each page.</p>`; const b = body.querySelector("button"); if (b) b.onclick = () => window.open(frame.src); return; }

  const start = () => {
    body.innerHTML = `<h2>${count} fields to fill</h2><p>From your resume${Object.keys(store.learned).length ? ` and ${Object.keys(store.learned).length} answers you've given before` : ""}.</p>${store.files?.length ? `<label>Resume to attach<select>${store.files.map((f, i) => `<option value="${i}">${esc(f.label)}</option>`).join("")}</select></label>` : ""}<button class="k">Fill this form</button><p class="n">You check it and press submit. I never do.</p>`;
    body.querySelector(".k").onclick = async () => {
      const file = store.files?.[Number(body.querySelector("select")?.value || 0)], t = performance.now();
      const { done, left } = await F.fill({ ...store.me, file, learned: store.learned }, (f, n) => { body.innerHTML = `<h2>${n} filled</h2><p>${esc(f.label.slice(0, 60))}</p>`; f.el.style.boxShadow = "inset 0 -3px 0 #e5fd4f"; });
      const s = ((performance.now() - t) / 1000).toFixed(1); host.dataset.seconds = s; host.dataset.filled = done.length;
      const need = left.filter((f) => f.label);
      body.innerHTML = `<h2>${done.length} filled in ${s} s</h2><p>${need.length ? `${need.length} need you:` : "Ready to send. Check it, then press submit."}</p><ul>${need.map((f, i) => `<li><button data-i="${i}">${esc(f.label.slice(0, 80))}</button></li>`).join("")}</ul><p class="n">I'll remember what you type here for next time, except pay and personal details.</p>`;
      body.querySelectorAll("[data-i]").forEach((b) => { b.onclick = () => { const e = need[b.dataset.i].el; e.scrollIntoView({ block: "center", behavior: "smooth" }); e.focus({ preventScroll: true }); }; });
      for (const f of left.filter(F.learnable)) for (const el of f.options || [f.el]) el.addEventListener("change", async () => { const v = F.readBack(f); if (!v || v.length > 1500) return; store.learned[f.label.slice(0, 200)] = v; await chrome.storage.local.set({ learned: store.learned }); const b = [...body.querySelectorAll("[data-i]")].find((x) => need[x.dataset.i] === f); b?.parentElement.remove(); });
    };
  };
  start();
})();
