/**
 * "Open your email" support.
 *
 * The destination is resolved by matching the address's domain against a fixed
 * allowlist of public webmail providers. Nothing from the address itself is
 * ever interpolated into a URL, and an unrecognised domain returns `null` so
 * the UI shows a plain instruction instead of guessing a provider.
 *
 * This is presentation only: the verification link itself always goes to the
 * user's real inbox, never through us.
 */

type WebmailProvider = {
  label: string;
  domains: readonly string[];
  inboxUrl: string;
  /** Providers that need the address in the URL to sign the user in. */
  requiresAddress?: boolean;
};

const PROVIDERS: readonly WebmailProvider[] = [
  { label: "Gmail", domains: ["gmail.com", "googlemail.com"], inboxUrl: "https://mail.google.com/mail/u/0/#inbox" },
  {
    label: "Outlook",
    domains: ["outlook.com", "hotmail.com", "live.com", "msn.com"],
    inboxUrl: "https://outlook.live.com/mail/0/inbox"
  },
  { label: "Yahoo Mail", domains: ["yahoo.com", "yahoo.co.uk", "ymail.com"], inboxUrl: "https://mail.yahoo.com/" },
  { label: "iCloud Mail", domains: ["icloud.com", "me.com", "mac.com"], inboxUrl: "https://www.icloud.com/mail" },
  { label: "Proton Mail", domains: ["proton.me", "protonmail.com", "pm.me"], inboxUrl: "https://mail.proton.me/u/0/inbox" },
  { label: "AOL Mail", domains: ["aol.com"], inboxUrl: "https://mail.aol.com/" },
  { label: "Zoho Mail", domains: ["zoho.com", "zohomail.com"], inboxUrl: "https://mail.zoho.com/" },
  { label: "GMX", domains: ["gmx.com", "gmx.net", "gmx.co.uk"], inboxUrl: "https://www.gmx.com/" },
  { label: "Yandex Mail", domains: ["yandex.com", "yandex.ru"], inboxUrl: "https://mail.yandex.com/" },
  { label: "Fastmail", domains: ["fastmail.com", "fastmail.fm"], inboxUrl: "https://app.fastmail.com/mail/Inbox" }
];

const DOMAIN_PATTERN = /^[a-z0-9.-]+$/;

function domainOf(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  const domain = email.slice(at + 1).trim().toLowerCase();
  if (!DOMAIN_PATTERN.test(domain)) return null;
  return domain;
}

/**
 * The provider's inbox, or `null` when the domain is not one we know.
 * Callers must handle `null` — never fall back to a guessed URL.
 */
export function getWebmailInbox(email: string): { label: string; url: string } | null {
  const domain = domainOf(email);
  if (!domain) return null;

  const provider = PROVIDERS.find((candidate) => candidate.domains.includes(domain));
  if (!provider) return null;

  return { label: provider.label, url: provider.inboxUrl };
}

/** Spam-folder guidance that names the provider where we can. */
export function spamFolderHint(email: string): string {
  const provider = getWebmailInbox(email);
  return provider
    ? `If it has not arrived in a couple of minutes, check your ${provider.label} spam folder.`
    : "If it has not arrived in a couple of minutes, check your spam or junk folder.";
}
