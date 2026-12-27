/** Address of the World Atlas, opened on one location. */
export const atlasLink = (siteId: string) => `/maps?site=${encodeURIComponent(siteId)}`;

/** The location an atlas link opens, or "". Saved links may still use the old /map address. */
export const atlasLinkSite = (url: string) => url.match(/\/maps?\?site=([a-z0-9_-]+)/i)?.[1] ?? "";
