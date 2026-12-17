import type { AdapterResult, SourceStatus } from "./types";

/**
 * TikTok product data — provider interface + disabled stub.
 *
 * There is no legitimate public TikTok API for market-wide trending
 * products / sales (Shop API is own-shop only, Research API excludes
 * commercial users, Creative Center has no public API). Scraping
 * violates TikTok's Terms and is NOT implemented here.
 *
 * A future licensed provider (e.g. FastMoss / EchoTik / Kalodata under
 * an explicit API/data licence with redistribution + AI-processing
 * rights) implements TikTokProvider and is selected via
 * TIKTOK_PROVIDER. Until then the only provider is "none", which
 * reports unavailable with a reason and returns no numbers.
 *
 * Env: TIKTOK_PROVIDER (default "none").
 */

export interface TikTokProvider {
  readonly name: string;
  status(): SourceStatus;
  trending(limit: number): Promise<AdapterResult>;
  search(keywords: string, limit: number): Promise<AdapterResult>;
}

export const TIKTOK_UNAVAILABLE_REASON =
  "No licensed TikTok data provider is configured. TikTok has no public API for trending products or sales; a licensed provider (TIKTOK_PROVIDER) is required. No TikTok numbers are estimated or scraped.";

export class DisabledTikTokProvider implements TikTokProvider {
  readonly name = "none";
  status(): SourceStatus {
    return { status: "unavailable", reason: TIKTOK_UNAVAILABLE_REASON };
  }
  async trending(): Promise<AdapterResult> {
    return { products: [], total: null };
  }
  async search(): Promise<AdapterResult> {
    return { products: [], total: null };
  }
}

export function tiktokProviderFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): TikTokProvider {
  const name = env["TIKTOK_PROVIDER"]?.trim().toLowerCase() || "none";
  // Only "none" exists today. Unknown values fall back to the disabled
  // stub rather than pretending a provider is connected; the status
  // reason names the misconfiguration.
  if (name !== "none") {
    return {
      name,
      status: () => ({
        status: "unavailable",
        reason: `TIKTOK_PROVIDER="${name}" is not implemented. ${TIKTOK_UNAVAILABLE_REASON}`,
      }),
      trending: async () => ({ products: [], total: null }),
      search: async () => ({ products: [], total: null }),
    };
  }
  return new DisabledTikTokProvider();
}
