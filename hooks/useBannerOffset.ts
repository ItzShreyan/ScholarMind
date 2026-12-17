"use client";

import { useEffect } from "react";

/**
 * Publishes the height of the site announcement banner as `--banner-offset` on
 * <html>.
 *
 * `MaintenanceBanner` streams in above `{children}` in the root layout, so any
 * composition sized to a plain `100svh` actually starts that far down the
 * document and pushes its own foot under the fold. Pages that fill exactly one
 * viewport subtract this measured value instead.
 *
 * The banner is its own Suspense boundary, so it may not exist yet when this
 * effect runs — a missing banner is waited for rather than assumed absent.
 * With no banner at all the variable is never set and the 0px fallback applies.
 */
const BANNER_SELECTOR = "[data-site-banner]";

export function useBannerOffset() {
  useEffect(() => {
    const root = document.documentElement;

    let tracked: HTMLElement | null = null;
    let resize: ResizeObserver | null = null;
    let watch: MutationObserver | null = null;

    const apply = () => {
      if (!tracked) return;
      root.style.setProperty("--banner-offset", `${tracked.getBoundingClientRect().height}px`);
    };

    const track = (banner: HTMLElement) => {
      tracked = banner;
      apply();
      resize = new ResizeObserver(apply);
      resize.observe(banner);
    };

    const existing = document.querySelector(BANNER_SELECTOR);
    if (existing instanceof HTMLElement) {
      track(existing);
    } else {
      watch = new MutationObserver(() => {
        const banner = document.querySelector(BANNER_SELECTOR);
        if (banner instanceof HTMLElement) {
          watch?.disconnect();
          watch = null;
          track(banner);
        }
      });
      watch.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      watch?.disconnect();
      resize?.disconnect();
      root.style.removeProperty("--banner-offset");
    };
  }, []);
}
