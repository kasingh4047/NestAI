/**
 * Live online-store listings always come from the Spring Boot backend, which holds the partner API
 * credentials (Amazon Creators API, Flipkart Affiliate API). Works in mock and real mode: if the
 * backend isn't running or a store isn't configured, the app keeps showing clearly labelled sample prices.
 */
import { apiClient as http } from "./apiClient";

export const liveShopService = {
  /** [{ id, name, api, status: "live" | "not_configured", docsVerified }]; [] when the server is offline. */
  async platforms() {
    try {
      return await http.get("/ecommerce/live/platforms", { timeout: 4000 });
    } catch {
      return [];
    }
  },

  /** { query, results: [{ platformId, platformName, status: ok|error|not_configured, message, fetchedAt, listings }] } */
  search: (q, platforms = []) => http.get("/ecommerce/live/search", { params: { q, platforms: platforms.join(",") }, timeout: 30000 }),
};
