export function venueMapUrl({ mapQuery }) {
  if (typeof mapQuery !== "string" || !mapQuery.trim()) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery.trim())}`;
}
