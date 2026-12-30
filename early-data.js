/* Starts the public reads while the rest of the page is still downloading.
   supabase-db.js uses the result once; any failure falls back to its own reads. */
(() => {
  const config = window.SUPABASE_CONFIG;
  const route = window.PublicRoutes?.resolve(window.location);
  if (!config?.url || !config.publishableKey || route === "admin" || typeof fetch !== "function") return;
  const reads = {
    artists: "artists?select=*",
    events: "events?select=*",
    award_sections: "award_sections?select=*",
    awards: "awards?select=*",
    award_section_assignments: "award_section_assignments?select=*",
    presenters: "presenters?select=*",
    videos: "videos?select=*",
    event_types: "event_types?select=*&order=sort_order.asc",
    series: "series?select=*&order=name.asc",
    homepage: "site_settings?select=settings&id=eq.homepage",
    event_orders: `site_settings?select=id,settings&id=like.${encodeURIComponent("event-order:%")}`,
  };
  window.earlyPublicData = Promise.all(
    Object.entries(reads).map(async ([key, path]) => {
      const response = await fetch(`${config.url}/rest/v1/${path}`, {
        headers: { apikey: config.publishableKey },
      });
      if (!response.ok) throw new Error(`${key}: ${response.status}`);
      const rows = await response.json();
      return [key, { data: key === "homepage" ? rows[0] || null : rows, error: null }];
    }),
  ).then(Object.fromEntries, () => null);
})();
