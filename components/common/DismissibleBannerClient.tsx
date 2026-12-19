"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, Wrench, X } from "lucide-react";
import type { BannerType, PublicBanner } from "@/lib/site-settings";

const DISMISS_KEY = "scholarmind_dismissed_banner_rev";

const TYPE_STYLES: Record<BannerType, string> = {
  info: "border-sky-500/25 bg-sky-500/12 text-[color:var(--text-1)]",
  maintenance: "border-amber-500/30 bg-amber-500/14 text-[color:var(--text-1)]",
  warning: "border-rose-500/30 bg-rose-500/12 text-[color:var(--text-1)]",
  success: "border-emerald-500/30 bg-emerald-500/12 text-[color:var(--text-1)]"
};

function BannerIcon({ type }: { type: BannerType }) {
  if (type === "maintenance") return <Wrench className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />;
  if (type === "warning") return <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />;
  if (type === "success") return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />;
  return <Info className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />;
}

export function DismissibleBannerClient({
  banner,
  isSignedIn
}: {
  banner: PublicBanner;
  isSignedIn: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [hidden, setHidden] = useState(false);

  const audienceMatch =
    banner.audience === "all" ||
    (banner.audience === "signed_in" && isSignedIn) ||
    (banner.audience === "signed_out" && !isSignedIn);

  useEffect(() => {
    if (!banner.dismissible) {
      setHidden(false);
      return;
    }
    try {
      const savedRev = Number(localStorage.getItem(DISMISS_KEY) || "0");
      if (savedRev === banner.revision) {
        setHidden(true);
        document.documentElement.style.setProperty("--banner-offset", "0px");
        return;
      }
    } catch {
      // Ignore storage access errors.
    }
    setHidden(false);
  }, [banner.dismissible, banner.revision]);

  useEffect(() => {
    if (!banner.endsAt) return;
    const msLeft = Date.parse(banner.endsAt) - Date.now();
    if (!Number.isFinite(msLeft)) return;
    if (msLeft <= 0) {
      setHidden(true);
      document.documentElement.style.setProperty("--banner-offset", "0px");
      return;
    }
    const timer = window.setTimeout(() => {
      setHidden(true);
      document.documentElement.style.setProperty("--banner-offset", "0px");
    }, Math.min(msLeft, 2_147_000_000));
    return () => window.clearTimeout(timer);
  }, [banner.endsAt]);

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(banner.revision));
    } catch {
      // Ignore storage errors.
    }
    document.documentElement.style.setProperty("--banner-offset", "0px");
  };

  if (!audienceMatch || !banner.text.trim()) return null;

  return (
    <AnimatePresence>
      {!hidden ? (
        <m.div
          key={`banner-${banner.revision}`}
          data-site-banner
          role={banner.type === "warning" ? "alert" : "status"}
          initial={prefersReducedMotion ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className={`relative flex items-center justify-center gap-2.5 border-b px-4 py-2.5 text-center text-xs font-medium backdrop-blur sm:text-sm ${TYPE_STYLES[banner.type]}`}
        >
          <BannerIcon type={banner.type} />
          <span className="max-w-4xl leading-snug">{banner.text}</span>
          {banner.dismissible ? (
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss announcement"
              className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[color:var(--text-2)] transition hover:bg-black/15 hover:text-[color:var(--text-1)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
