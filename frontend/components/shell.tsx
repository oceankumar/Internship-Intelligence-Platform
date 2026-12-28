"use client";
import { ClipboardCheck, FileText, Github, Heart, KanbanSquare, ListChecks, Moon, PenLine, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { hydrate } from "../lib/store";

const NAV = [
  { href: "/matches", label: "Find jobs", short: "Jobs", icon: ListChecks }, { href: "/tailor", label: "Tailor", short: "Tailor", icon: PenLine }, { href: "/copilot", label: "Auto apply", short: "Apply", icon: ClipboardCheck },
  { href: "/ats", label: "ATS score", short: "Score", icon: FileText }, { href: "/tracker", label: "Tracker", short: "Tracker", icon: KanbanSquare },
];

const FOOT: [string, [string, string][]][] = [
  ["Product", [["/matches", "Find jobs"], ["/tailor", "Tailor a resume"], ["/copilot", "Auto-apply copilot"], ["/ats", "ATS score"]]],
  ["Tools", [["/builder", "Resume builder"], ["/job-check", "Is this job real?"], ["/tracker", "Application tracker"], ["/market", "What employers ask for"]]],
  ["About", [["/how-it-works", "How it works"], ["/privacy", "Privacy"], ["/#faq", "Questions"]]],
];

function Theme() {
  const [theme, setTheme] = useState<string>();
  useEffect(() => setTheme(document.documentElement.dataset.theme), []);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button className="grid size-10 place-items-center rounded-full border border-line-2 hover:border-ink-3" aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}
      onClick={() => { document.documentElement.dataset.theme = next; try { localStorage.setItem("internai.theme", next); } catch { /* private mode */ } setTheme(next); }}>
      {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(), here = (href: string) => (path === href ? "page" : undefined);
  useEffect(() => { hydrate(); }, []);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="btn btn-ink fixed left-3 top-3 z-50 -translate-y-20 focus:translate-y-0">Skip to content</a>
      <header className="sticky top-0 z-30 bg-paper">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-5 sm:px-8">
          <Link href="/" className="text-[19px] font-extrabold tracking-tight" aria-label="InternAI home">Intern<span className="hl">AI</span></Link>
          <div className="flex items-center gap-4">
            <nav aria-label="Main" className="hidden gap-6 lg:flex">{NAV.map(({ href, label }) => <Link key={href} href={href} aria-current={here(href)} className="word flex items-center !text-[15px]">{label}</Link>)}</nav>
            <Theme />
            <Link href="/start" className="btn btn-ink btn-sm max-sm:hidden">Get started</Link>
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className={`mt-24 border-t border-line px-5 pb-28 pt-14 sm:px-8 lg:pb-12 ${path === "/matches" ? "lg:hidden" : ""}`}>
        <div className="mx-auto max-w-[1180px]">
          <div className="grid gap-10 sm:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <div><p className="text-[21px] font-extrabold tracking-tight">Intern<span className="hl">AI</span></p><p className="mt-2 max-w-[30ch] text-ink-3">Find the job, tailor the resume, fill the form.</p></div>
            {FOOT.map(([title, links]) => <nav key={title} aria-label={title}><p className="mb-3 font-semibold">{title}</p><ul className="grid gap-2">{links.map(([href, label]) => <li key={href}><Link className="text-ink-2 hover:text-ink" href={href}>{label}</Link></li>)}</ul></nav>)}
          </div>
          <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-7"><p className="flex items-center gap-[0.35em] font-semibold">Made with <Heart size={16} fill="currentColor" className="text-miss" aria-label="love" role="img" /> by <a href="https://github.com/oceankumar" target="_blank" rel="noopener"><span className="hl">Ocean</span></a></p><a href="https://github.com/oceankumar/Internship-Intelligence-Platform" target="_blank" rel="noopener" className="btn btn-line btn-sm"><Github size={16} />InternAI is open source</a></div>
        </div>
      </footer>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.map(({ href, short, icon: Icon }) => <Link key={href} href={href} aria-current={here(href)} className="flex flex-col items-center gap-1 py-2.5 text-[12px] font-medium text-ink-3 aria-[current]:text-ink"><Icon size={20} strokeWidth={path === href ? 2.3 : 1.7} />{short}</Link>)}
      </nav>
    </div>
  );
}
