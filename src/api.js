// Same-origin by default: Vite proxies /api to Express during dev/preview.
// Set a public API origin explicitly when hosting with your own same-site API.
const base = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
export const apiUrl = path => `${base}${path}`;
