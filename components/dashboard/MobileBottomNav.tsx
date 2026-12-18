"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Home, LibraryBig, MessageSquare, CalendarCheck2, BookOpenCheck } from "lucide-react";

/**
 * Fixed mobile navigation. Five destinations, each a real route or workspace
 * deep link, with the active one clearly marked. Sits above the home-indicator
 * safe area and the dashboard leaves matching bottom padding so nothing hides
 * behind it.
 */
const ITEMS = [
  { href: "/dashboard", label: "Home", Icon: Home },
  { href: "/studio", label: "Session", Icon: LibraryBig },
  { href: "/studio?tab=chat", label: "Tutor", Icon: MessageSquare },
  { href: "/studio?tab=tools", label: "Tools", Icon: BookOpenCheck },
  { href: "/review", label: "Review", Icon: CalendarCheck2 }
] as const;

function isActive(pathname: string, href: string, currentTab: string | null): boolean {
  const [path, query] = href.split("?");
  if (query) {
    if (pathname !== path && !pathname.startsWith(`${path}/`)) return false;
    const tab = new URLSearchParams(query).get("tab");
    // "/studio" alone is the Session entry; the query links own their tabs.
    return currentTab === tab;
  }
  if (path === "/studio") {
    return (pathname === "/studio" || pathname.startsWith("/studio/")) && !currentTab;
  }
  if (href === "/dashboard") {
    return pathname === "/dashboard" || pathname.startsWith("/dashboard/workspace");
  }
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[rgba(243,240,233,0.1)] bg-[rgba(8,13,18,0.92)] backdrop-blur-lg lg:hidden"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0px), 4px)" }}
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-between px-2 pb-1 pt-1.5">
        {ITEMS.map((item) => {
          const active = isActive(pathname, item.href, currentTab);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 py-1 text-[10px] font-medium transition-colors ${
                  active
                    ? "text-[color:var(--accent-gold)]"
                    : "text-[color:var(--text-3)] active:text-[color:var(--text-1)]"
                }`}
              >
                <span
                  className={`flex h-7 w-9 items-center justify-center rounded-full transition-colors ${
                    active ? "bg-[rgba(233,206,154,0.14)]" : ""
                  }`}
                >
                  <item.Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
