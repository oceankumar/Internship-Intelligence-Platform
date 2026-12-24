"use client";
import { useState } from "react";
import { number, plural } from "../lib/format";
import { useApi } from "../lib/hooks";
import type { Insights, Options, Pay } from "../lib/types";
import { Bars } from "./bars";
import { Notice, Page } from "./ui";

const money = (p: Pay) => new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency, maximumFractionDigits: 0 }).format(p.median);

export function Market() {
  const [role, setRole] = useState(""), [country, setCountry] = useState(""), [type, setType] = useState("internship");
  const { data: options } = useApi<Options>("options"), { data, error } = useApi<Insights>(`insights?${new URLSearchParams({ role, country, type })}`);
  const pay = data && (type === "internship" ? data.intern_pay : data.pay), remote = data ? Math.round((100 * (data.modes.remote || 0)) / Math.max(data.total, 1)) : 0;
  return (
    <Page title="What employers ask for" lead="Counted from the roles open right now.">
      <div className="grid gap-6 sm:grid-cols-3">
        <Select label="Type" value={type} onChange={setType} options={[["", "All types"], ["internship", "Internships"], ["full-time", "Full-time jobs"]]} />
        <Select label="Role" value={role} onChange={setRole} options={[["", "All roles"], ...((options?.roles || []).map((r) => [r.id, r.name]) as [string, string][])]} />
        <Select label="Country" value={country} onChange={setCountry} options={[["", "All countries"], ...((options?.countries || []).map((c) => [c.code, c.name]) as [string, string][])]} />
      </div>
      {error ? <div className="mt-10"><Notice tone="bad">{error}</Notice></div> : !data ? <div className="skeleton mt-12 h-80" /> : !data.total ? <p className="mt-12 text-ink-2">No open roles for that combination. Try a wider one.</p> : (
        <div className="mt-12 grid gap-14">
          <p className="text-[21px] leading-[1.6]"><b className="font-bold">{number(data.total)}</b> open roles at <b className="font-bold">{number(data.companies)}</b> employers. <b className="font-bold">{remote}%</b> are remote{pay && <>, and the median pay is <b className="font-bold">{money(pay)}</b> per {pay.period} where it&rsquo;s stated</>}.</p>
          <Bars title="Skills" note={`Share of ${plural(data.described, "posting")} with stated requirements`} unit="%" rows={data.skills.slice(0, 12).map((s) => ({ label: s.name, value: s.share, hint: `${s.name}: ${number(s.count)} postings` }))} />
          {role ? <Bars title="Employers hiring most" rows={data.companies_top.slice(0, 8).map((c) => ({ label: c.name, value: c.count }))} /> : <Bars title="Roles with most openings" rows={data.roles.slice(0, 8).map((r) => ({ label: r.name, value: r.count }))} onPick={(label) => setRole(options?.roles.find((r) => r.name === label)?.id || "")} />}
          <p className="text-[14px] text-ink-3">These boards lean towards technology companies and the United States.</p>
        </div>
      )}
    </Page>
  );
}
function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return <label className="text-[14px] text-ink-3">{label}<select className="field font-medium text-ink" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>;
}
