"use client";
import { ClipboardCheck, FileText, Github, Heart, KanbanSquare, ListChecks, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { hydrate } from "../lib/store";

const NAV = [
  { href: "/matches", label: "Matches", icon: ListChecks }, { href: "/check", label: "Check a job", icon: ClipboardCheck },
  { href: "/tracker", label: "Tracker", icon: KanbanSquare }, { href: "/resume", label: "Résumé", icon: FileText },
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
          <div className="flex items-center gap-7">
            <nav aria-label="Main" className="hidden gap-7 md:flex">{NAV.map(({ href, label }) => <Link key={href} href={href} aria-current={here(href)} className="word flex items-center !text-[15px]">{label}</Link>)}</nav>
            <Theme />
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className={`mt-24 px-5 pb-28 text-center md:pb-12 ${path === "/matches" ? "lg:hidden" : ""}`}>
        <div className="mx-auto max-w-[656px] border-t border-line pt-12">
          <p className="flex items-center justify-center gap-[0.3em] text-[21px] font-bold tracking-[-0.02em]">Made with <Heart size={19} fill="currentColor" className="text-miss" aria-label="love" role="img" /> by <a href="https://github.com/oceankumar" target="_blank" rel="noopener"><span className="hl">Ocean</span></a></p>
          <p className="mt-2 text-ink-3">For anyone tired of applying to jobs that never fit.</p>
          <nav aria-label="Footer" className="mt-7 flex flex-wrap justify-center gap-x-6 gap-y-2">{[...NAV, { href: "/market", label: "Market" }, { href: "/how-it-works", label: "How it works" }].map(({ href, label }) => <Link key={href} href={href} className="text-ink-2 hover:text-ink">{label}</Link>)}</nav>
          <a href="https://github.com/oceankumar/Internship-Intelligence-Platform" target="_blank" rel="noopener" className="btn btn-line btn-sm mt-10"><Github size={16} />InternAI is open source</a>
        </div>
      </footer>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={here(href)} className="flex flex-col items-center gap-1 py-2.5 text-[12px] font-medium text-ink-3 aria-[current]:text-ink"><Icon size={20} strokeWidth={path === href ? 2.3 : 1.7} />{label.replace(" a job", "")}</Link>)}
      </nav>
    </div>
  );
}
