"use client";
import { useState } from "react";
import { MODES, number, plural } from "../lib/format";
import { useApi } from "../lib/hooks";
import type { Insights, Options, Pay } from "../lib/types";
import { Bars, Weeks } from "./bars";
import { Notice, Page } from "./ui";

const money = (p: Pay) => new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency, maximumFractionDigits: 0 }).format(p.median);

export function Market() {
  const [role, setRole] = useState(""), [country, setCountry] = useState(""), [type, setType] = useState("internship");
  const { data: options } = useApi<Options>("options");
  const { data, error } = useApi<Insights>(`insights?${new URLSearchParams({ role, country, type })}`);
  const remote = data ? Math.round((100 * (data.modes.remote || 0)) / Math.max(data.total, 1)) : 0, pay = data && (type === "internship" ? data.intern_pay : data.pay);
  const facts = data ? [[number(data.total), "open roles"], [number(data.companies), "employers hiring"], [`${remote}%`, "remote"], ...(pay ? [[money(pay), `median per ${pay.period}, where stated`]] : [])] : [];
  const pick = (kind: "role" | "country") => (label: string) => { if (kind === "role") { const id = options?.roles.find((r) => r.name === label)?.id || ""; setRole(role === id ? "" : id); } else { const code = options?.countries.find((c) => c.name === label)?.code || ""; setCountry(country === code ? "" : code); } };
  return (
    <Page title="What employers are asking for" lead="Counted from the roles open right now, not from a survey.">
      <div className="flex flex-wrap gap-3">
        <Select label="Type" value={type} onChange={setType} options={[["", "All types"], ["internship", "Internships"], ["full-time", "Full-time jobs"]]} />
        <Select label="Role" value={role} onChange={setRole} options={[["", "All roles"], ...((options?.roles || []).map((r) => [r.id, r.name]) as [string, string][])]} />
        <Select label="Country" value={country} onChange={setCountry} options={[["", "All countries"], ...((options?.countries || []).map((c) => [c.code, c.name]) as [string, string][])]} />
      </div>
      {error ? <div className="mt-8"><Notice tone="bad">{error}</Notice></div> : !data ? <div className="mt-8 grid gap-6 md:grid-cols-2"><div className="skeleton h-72" /><div className="skeleton h-72" /></div> : !data.total ? <div className="mt-8"><Notice>No open roles for that combination right now. Try a wider one.</Notice></div> : (
        <>
          <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-5">{facts.map(([value, label]) => <div key={label} className="flex flex-col-reverse"><dt className="text-ink-2">{label}</dt><dd className="text-[32px] font-bold leading-tight tracking-tight">{value}</dd></div>)}</dl>
          <div className="mt-10 grid gap-x-14 gap-y-12 md:grid-cols-2">
            <Bars title="Most requested skills" note={`Share of the ${plural(data.described, "posting")} that spell out requirements`} unit="%" rows={data.skills.slice(0, 14).map((s) => ({ label: s.name, value: s.share, hint: `${s.name}: ${number(s.count)} postings` }))} />
            <div className="grid content-start gap-12"><Weeks values={data.weeks} />{!role ? <Bars title="Roles with the most openings" note="Select one to focus on it" rows={data.roles.slice(0, 9).map((r) => ({ label: r.name, value: r.count }))} onPick={pick("role")} /> : <Bars title="Employers with the most openings" rows={data.companies_top.slice(0, 9).map((c) => ({ label: c.name, value: c.count }))} />}</div>
            {!country && <Bars title="Where they are" note="Select one to focus on it" rows={data.countries.map((c) => ({ label: c.name, value: c.count }))} onPick={pick("country")} />}
            <Bars title="Work setup" rows={Object.entries(data.modes).sort((a, b) => b[1] - a[1]).map(([m, n]) => ({ label: MODES[m], value: n }))} />
          </div>
          <p className="mt-10 max-w-[70ch] text-[14px] text-ink-3">These numbers describe the boards this site reads, which lean towards technology companies and the United States. Pay is stated in {Math.round((100 * data.with_pay) / data.total)}% of these postings.</p>
        </>
      )}
    </Page>
  );
}
function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return <label className="grid gap-1.5 text-[14px] font-semibold">{label}<select className="field min-w-44 !py-2 font-normal" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>;
}
