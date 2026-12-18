import "server-only";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { log } from "@/server/lib/log";
import { DEFAULT_SETTINGS, getPublicConfig, toPublicConfig, type PublicConfig } from "@/server/services/settings";

/**
 * Prices, USSD code and helpline for the landing page, read once per request (layout and
 * page share it). If the database is down the page still renders, with the defaults.
 */
export const getLandingConfig = cache(async (): Promise<PublicConfig> => {
  try {
    return await getPublicConfig();
  } catch (err) {
    unstable_rethrow(err);
    log.warn("landing.config_fallback", { err: err instanceof Error ? err.message : String(err) });
    return toPublicConfig(DEFAULT_SETTINGS);
  }
});
