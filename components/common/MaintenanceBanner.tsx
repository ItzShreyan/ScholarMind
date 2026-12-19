import { getCachedPublicBanner } from "@/lib/site-settings";
import { createClient } from "@/lib/supabase/server";
import { DismissibleBannerClient } from "@/components/common/DismissibleBannerClient";

/**
 * Streams independently so root HTML never blocks on settings.
 * Displays ONLY an intentional, active announcement/maintenance notice
 * configured in the Host Panel. Never displays legacy operational copy.
 */
export async function MaintenanceBanner() {
  const banner = await getCachedPublicBanner();
  if (!banner || !banner.text.trim()) return null;

  let isSignedIn = false;
  if (banner.audience !== "all") {
    try {
      const supabase = await createClient();
      const {
        data: { user }
      } = await supabase.auth.getUser();
      isSignedIn = Boolean(user);
    } catch {
      isSignedIn = false;
    }
  }

  return <DismissibleBannerClient banner={banner} isSignedIn={isSignedIn} />;
}
