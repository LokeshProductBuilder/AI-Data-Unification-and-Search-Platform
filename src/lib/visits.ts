const PAGES = new Set(["site", "demo"]);

export type VisitPage = "site" | "demo";

export interface VisitInput {
  page: VisitPage;
  referrer: string | null;
  country: string | null;
  city: string | null;
}

/** Hostname the visit came from, or null when there isn't a usable one. */
export function referrerHost(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 500) return null;
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/\.$/, "");
    return host && host.length <= 200 ? host : null;
  } catch {
    return null;
  }
}

export function isBot(userAgent: string | null): boolean {
  return /bot|crawl|spider|preview|slurp|facebookexternalhit|wget|curl/i.test(userAgent ?? "");
}

function cleanPlace(value: string | null): string | null {
  if (!value) return null;
  let text = value;
  try {
    text = decodeURIComponent(value);
  } catch {
    // Keep the raw header if it isn't encoded.
  }
  text = text.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80);
  return text || null;
}

function countryCode(value: string | null): string | null {
  const code = value?.trim().toUpperCase() ?? "";
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

/**
 * Read a visit from the website. Null when it shouldn't be saved.
 * The IP address is never part of the result.
 */
export function visitFrom(body: unknown, headers: Headers): VisitInput | null {
  if (isBot(headers.get("user-agent"))) return null;
  if (!body || typeof body !== "object") return null;
  const page = (body as { page?: unknown }).page;
  if (typeof page !== "string" || !PAGES.has(page)) return null;
  return {
    page: page as VisitPage,
    referrer: referrerHost((body as { referrer?: unknown }).referrer),
    country: countryCode(headers.get("x-vercel-ip-country")),
    city: cleanPlace(headers.get("x-vercel-ip-city")),
  };
}

const regions = new Intl.DisplayNames(["en"], { type: "region" });

/** City and country for the activity page. */
export function placeLabel(city: string | null | undefined, country: string | null | undefined): string {
  let name = country ?? null;
  if (country && /^[A-Z]{2}$/.test(country)) {
    try {
      name = regions.of(country) ?? country;
    } catch {
      name = country;
    }
  }
  return [city, name].filter(Boolean).join(", ") || "Unknown";
}

/** Where a visit came from, in plain words. */
export function cameFrom(host: string | null): string {
  if (!host) return "Typed the address, or opened a private link";
  if (host === "lokeshproductbuilder.github.io" || host.endsWith(".github.io")) {
    return "Another page of the website";
  }
  if (host === "unify-inbox.vercel.app") return "The app";
  if (host === "lnkd.in" || host.endsWith("linkedin.com")) return "LinkedIn";
  return host;
}
