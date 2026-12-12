# ERROR_LOG: wang-chungs

## 2026-12-11: export failed, "Could not find Authorization token in page HTML"
- **Symptom:** `node scripts/export-songlist.mjs` stopped at the token step; the songs page loaded (HTTP 200).
- **Root cause:** Wix stopped inlining the visitor `"Authorization"` token in the page HTML. The page now fetches
  app instances from `GET https://www.wangchungs.com/_api/v1/access-tokens`.
- **Fix:** the script keeps the HTML scrape and falls back to that endpoint, taking the first app's `instance`;
  the data query accepts it with the same `x-wix-grid-app-id` header. Verified: 47,529 rows pulled.
- **Keywords:** wix, access-tokens, instance, cloud-data, items/query, token scrape
