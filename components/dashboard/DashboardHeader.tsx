"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Menu, Settings, X } from "lucide-react";
import { useState } from "react";
import { BrandLink } from "@/components/common/BrandLink";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { isHostOwner } from "@/lib/host";

/*
 * Every destination is a real route. "Learning world" is an anchor on the
 * dashboard (the 3D campus lives there now) rather than the old landing-page
 * section link.
 */
const navItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard#learning-world", label: "Learning world" },
  { href: "/studio", label: "Studios" },
  { href: "/studio?tab=chat", label: "Tutor" },
  { href: "/studio?tab=tools", label: "Tools" },
  { href: "/review", label: "Revision" },
  { href: "/schedule", label: "Schedule" },
  { href: "/settings", label: "Settings" }
] as const;

function navActive(pathname: string, href: string, currentTab: string | null): boolean {
  if (href.includes("#")) return false;
  const [path, query] = href.split("?");
  if (query) {
    if (pathname !== path && !pathname.startsWith(`${path}/`)) return false;
    const tab = new URLSearchParams(query).get("tab");
    return currentTab === tab;
  }
  if (path === "/studio") {
    return (pathname === "/studio" || pathname.startsWith("/studio/")) && !currentTab;
  }
  if (href === "/dashboard") return pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function DashboardHeader({
  email,
  firstName,
  mobileNavigation = "menu"
}: {
  email?: string;
  firstName?: string;
  /** "none" hides the mobile hamburger where a bottom nav already exists. */
  mobileNavigation?: "menu" | "none";
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams?.get("tab") ?? null;
  const ownerHostShortcut = isHostOwner(email);
  const displayName = firstName?.trim();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const initial = (displayName || email || "S").slice(0, 1).toUpperCase();

  return (
    <header className="relative z-30 px-3 pt-3 sm:px-5 lg:px-8 lg:pt-5">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 rounded-[22px] border border-[color:var(--surface-border)] bg-[rgba(8,13,18,0.78)] px-3 py-2.5 backdrop-blur-md sm:px-4">
        <BrandLink href="/dashboard" subtitle="Your learning world" allowMobileHostShortcut={ownerHostShortcut} />

        <nav aria-label="Dashboard sections" className="hidden items-center gap-0.5 xl:flex">
          {navItems.map((item) => {
            const active = navActive(pathname, item.href, currentTab);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-full px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-[rgba(243,240,233,0.14)] text-[color:var(--text-1)]"
                    : "text-[color:var(--text-3)] hover:bg-white/8 hover:text-[color:var(--text-1)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <Link
            href="/settings"
            className="hidden min-h-10 items-center gap-2 rounded-full border border-[color:var(--surface-border)] px-3 text-xs text-[color:var(--text-2)] transition-colors hover:border-[rgba(243,240,233,0.26)] hover:text-[color:var(--text-1)] sm:inline-flex"
            aria-label="Open settings"
          >
            <span className="max-w-32 truncate">{displayName ? `Hi, ${displayName}` : email || "Account"}</span>
          </Link>
          <Link
            href="/settings"
            aria-label="Account settings"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[rgba(233,206,154,0.4)] bg-[rgba(233,206,154,0.14)] text-xs font-semibold text-[color:var(--accent-gold)] transition-colors hover:bg-[rgba(233,206,154,0.22)]"
          >
            {initial}
          </Link>
          {mobileNavigation === "menu" ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((current) => !current)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/8 transition hover:bg-white/14 xl:hidden"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          ) : null}
        </div>
      </div>

      {mobileNavigation === "menu" && mobileMenuOpen ? (
        <nav
          aria-label="Dashboard sections"
          className="absolute left-3 right-3 top-[calc(100%+0.5rem)] z-40 grid gap-1 rounded-[22px] border border-[color:var(--surface-border)] bg-[rgba(10,17,24,0.96)] p-2 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-md sm:left-5 sm:right-5 xl:hidden"
        >
          {navItems.map((item) => {
            const active = navActive(pathname, item.href, currentTab);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex min-h-11 items-center justify-between rounded-[14px] px-4 text-sm font-medium transition ${
                  active ? "bg-[rgba(243,240,233,0.14)] text-[color:var(--text-1)]" : "text-[color:var(--text-2)] hover:bg-white/8"
                }`}
              >
                {item.label}
                {item.href === "/settings" ? <Settings className="h-3.5 w-3.5 opacity-60" aria-hidden="true" /> : null}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </header>
  );
}
