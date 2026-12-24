"use client";
import { ClipboardCheck, FileText, KanbanSquare, ListChecks, Moon, Sun, TrendingUp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { hydrate, useSaved } from "../lib/store";

const NAV = [
  { href: "/matches", label: "Matches", icon: ListChecks },
  { href: "/check", label: "Check a job", short: "Check", icon: ClipboardCheck },
  { href: "/tracker", label: "Tracker", icon: KanbanSquare },
  { href: "/resume", label: "Résumé", icon: FileText },
  { href: "/market", label: "Market", icon: TrendingUp },
];

export function Logo() {
  return <Link href="/" className="text-[19px] font-extrabold tracking-tight" aria-label="InternAI home">Intern<span className="hl">AI</span></Link>;
}

function ThemeToggle() {
  const [theme, setTheme] = useState<string>();
  useEffect(() => setTheme(document.documentElement.dataset.theme), []);
  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("internai.theme", next); } catch { /* private mode */ }
    setTheme(next);
  };
  return <button className="btn btn-quiet !px-2.5" onClick={flip} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}</button>;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  useEffect(() => { hydrate(); }, []);
  const tracked = useSaved((s) => (s.ready ? Object.keys(s.tracked).length : 0));
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="btn btn-ink fixed left-3 top-3 z-50 -translate-y-20 focus:translate-y-0">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-1 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Main" className="ml-8 hidden items-center gap-1 md:flex">
            {NAV.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="flex h-14 items-center border-b-2 border-transparent px-3 text-[14.5px] font-medium text-ink-2 hover:text-ink aria-[current]:border-ink aria-[current]:font-semibold aria-[current]:text-ink">
                {label}{href === "/tracker" && tracked > 0 && <span className="ml-1.5 text-ink-3 tabular-nums">{tracked}</span>}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Link href="/how-it-works" className="btn btn-quiet" aria-current={path === "/how-it-works" ? "page" : undefined}>How it works</Link>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="flex-1 pb-20 md:pb-0">{children}</main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-sheet pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map(({ href, label, short, icon: Icon }) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="flex flex-col items-center gap-0.5 py-2 text-[11.5px] font-medium text-ink-3 aria-[current]:text-ink">
            <Icon size={20} strokeWidth={path === href ? 2.4 : 1.8} />{short || label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
