"use client";
import { ClipboardCheck, FileText, KanbanSquare, ListChecks } from "lucide-react";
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
  return <button className="hover:text-ink" onClick={() => { document.documentElement.dataset.theme = next; try { localStorage.setItem("internai.theme", next); } catch { /* private mode */ } setTheme(next); }}>{next === "dark" ? "Dark" : "Light"} theme</button>;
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
          <nav aria-label="Main" className="hidden gap-7 md:flex">{NAV.map(({ href, label }) => <Link key={href} href={href} aria-current={here(href)} className="word flex items-center !text-[15px]">{label}</Link>)}</nav>
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="mx-auto flex w-full max-w-[1240px] flex-wrap gap-x-6 gap-y-2 px-5 pb-28 pt-14 text-[14px] text-ink-3 sm:px-8 md:pb-10">
        <Link className="hover:text-ink" href="/market">Market</Link><Link className="hover:text-ink" href="/how-it-works">How it works</Link>
        <a className="hover:text-ink" href="https://github.com/oceankumar/Internship-Intelligence-Platform" target="_blank" rel="noopener">Source code</a><Theme />
      </footer>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={here(href)} className="flex flex-col items-center gap-1 py-2.5 text-[12px] font-medium text-ink-3 aria-[current]:text-ink"><Icon size={20} strokeWidth={path === href ? 2.3 : 1.7} />{label.replace(" a job", "")}</Link>)}
      </nav>
    </div>
  );
}
