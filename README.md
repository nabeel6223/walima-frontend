# Royal Walima frontend

React + Vite wedding invitation and photo/video upload UI. The API is now an independent Node.js repository at `../walima-backend`; no backend source, credentials, or server dependencies remain in this project.

Development is local only. Do not synchronize or publish unless explicitly requested. Stop servers and watchers started for a task when finished.

## Run

In this frontend repository:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

The frontend runs on port 5173 under nodemon. Start the backend separately by running `npm run dev` from `../walima-backend`. See the [backend setup guide](../walima-backend/README.md) for GCP configuration and credentials. The invitation still works if the API is unavailable; the upload section shows a connection message.

`npm run dev:watch` is an alias for `npm run dev`. React and CSS use Vite hot refresh. Nodemon restarts Vite when development settings or the wedding config change. Ctrl+C stops the frontend watcher.

## API connection

- `DEV_PORT`: frontend port, default 5173.
- `VITE_API_BASE_URL`: keep empty for local development or a single frontend ngrok tunnel. The browser requests same-origin `/api`, and Vite dev/preview forwards it to the API target. This keeps admin cookies on the frontend's site and avoids cross-site-cookie login failures. A non-empty public API origin still supports separate hosting; it is included at build time and must never contain credentials.
- `API_PROXY_TARGET`: Vite dev/preview target, default `http://127.0.0.1:9090`. To use a deployed backend from local frontend development, set this to its HTTPS origin and keep `VITE_API_BASE_URL=` empty. Add `http://localhost:5173` (or the exact origin you open) to `APP_ORIGINS` on the deployed backend and redeploy it. Restart Vite after changing these variables. Browser API requests should then point at `http://localhost:5173/api/...`, not directly at the deployed origin. HTTPS certificate verification to the upstream stays enabled; no production cookie or CORS protections are disabled.

For an API on another origin, configure the backend's `APP_ORIGINS` to include the exact frontend browser origin. Upload configuration and files both use this API base URL. The backend supports the required CORS preflights. There are no GCP secrets in the frontend environment template.

## Build and verify

For Vercel, use this frontend repository as the project root. The root `vercel.json` declares Vite, the `npm run build` command, and the `dist` output directory. `/api/:path*` forwards to `https://walima-backend.vercel.app/api/:path*`, using the backend origin already configured locally. Keep `VITE_API_BASE_URL` empty in the deployed frontend environment and rebuild so API calls and admin cookies use the frontend's origin. The deployed backend's `APP_ORIGINS` must include `https://nabeel-saniya-walima.vercel.app` (and any local origins you use). `API_PROXY_TARGET` only configures Vite dev/preview, not Vercel production routing; update `vercel.json` if the deployed backend address changes. Explicit page rewrites serve `index.html` for direct `/admin` and `/leaderboard` navigation and refreshes. Assets are not rewritten. Apply the file through your normal commit/push and frontend redeploy workflow; local edits alone do not change the live site.

`npm run build` creates `dist`. Vite dev and `npm run preview` both forward `/api` to Express on port 9090. Add your exact browser origin (ngrok URL or preview origin) to the backend's `APP_ORIGINS`. The existing ngrok hostname is retained in Vite's `allowedHosts`; update both dev/preview allowlists when it changes. Keep `VITE_API_BASE_URL=` empty and restart Vite after editing `.env`; rebuild when serving a production bundle. Static hosting still needs its own `/api` reverse proxy or a same-site public API origin; Vite's proxy runs only in dev/preview. No hosting is configured or started automatically.

Run `npm test` here for the same-origin proxy regression test (a fake API verifies that login cookies and authenticated requests are forwarded). Backend API tests run with `npm test` in the backend repository. Test servers automatically close. Real GCP uploads require the backend's bucket and credentials.

## Public leaderboard

Anyone can visit `/leaderboard` without login, or use **View public leaderboard** in the upload section before/after entering their details. It shows only uploader names and completed-upload counts, with 10 entries per page, refresh, and a link back to sharing memories. It never requests admin data or displays guest relations, identifiers, media or download links. Applying a static SPA deployment later requires an `index.html` fallback for `/leaderboard`, as for `/admin`.

Customize its title/labels under `publicLeaderboard`, and the upload-section link under `uploads.leaderboardTitle` / `uploads.leaderboardLabel`. The form and upload privacy copy explain that names and counts are public; relations/photos/videos remain private. Navigating away via the leaderboard link is disabled during form submission or active uploads to avoid interrupting a transfer. The public endpoint is paginated and rate limited server-side.

## Admin area

Open `/admin` or the footer's **Admin login** link to access the private leaderboard and media gallery. Login credentials are configured only in the backend; see its [admin setup instructions](../walima-backend/README.md). With an empty API base, the browser uses one frontend origin for the app and admin cookies, locally or through ngrok. Login checks `/api/admin/session` before opening the dashboard; a rejected cookie produces a visible error instead of silently returning to login. Admin API calls include cookies, and media previews/downloads use the protected backend stream. An expired session returns to login and clears loaded data. Sessions persist across refresh until expiration/logout. No wedding-config fetch is required for login.

The dashboard has uploader and inclusive IST date filters, completed-upload totals, a paginated leaderboard, photo/video previews, and per-file downloads. Downloads are initiated only when clicked. The dashboard does not alter guest uploads. For static hosting later, configure an SPA fallback to `index.html` for `/admin`. The current Vite dev/preview servers support this route. The footer label can be changed via `footer.adminLinkLabel`.

## Customize

After the introduction is saved, choosing or dropping valid files immediately starts the upload queue; there is no separate Share button. Supported photos are optimized first, then files upload sequentially. Cancellation pauses the remaining batch, and failures or cancelled files can be restarted with Retry remaining files. Adding another batch starts only those new files, without silently retrying earlier failures. Duplicate/rejected files do not trigger uploads. Customize the explanatory copy with `uploads.autoUploadHint`.

Photo compression is enabled under `uploads.compression` with `quality: 0.7`. Before sending supported still JPEG/PNG/WebP images, the browser attempts encoding at 70% quality, retaining pixel dimensions and using the smaller result only. JPEG stays JPEG; PNG/WebP uses WebP to retain transparency. The filename and MIME type sent to the backend match the encoded file. The queue shows an optimizing state and original → upload size when reduced. Prepared files are reused on retry to avoid repeated lossy encoding. Guests' original files are never modified.

Quality 0.7 is an encoder setting, not a guarantee of 30% size reduction. Animated GIF/APNG/WebP, HEIC/HEIF, videos, unsupported browsers, decoding failures, files over 32 MiB, and images over 32 megapixels retain their originals. Canvas encoding generally discards EXIF/camera metadata while using decoded orientation. Originals already smaller than the encoded result are retained. The existing 250 MB selection/upload limit remains unchanged. Set `uploads.compression.enabled` to false to disable this optimization. Compression unit tests use mocked browser image APIs; they verify the quality/format, fallback, and cancellation behavior without asserting visual fidelity.

The hero offers a primary **Upload photos & videos** action and a secondary **Explore the celebration** action while retaining the invitation and all wedding details. A mobile upload button stays visible outside the upload section. For venue posters, use your eventual website URL with `/#memories` in the QR code to open the upload introduction directly; the section includes **View wedding details** to return to the top. Initial hash navigation is handled after the config loads. All new wording is editable in `hero`, `navigation`, and `memories` in the config. No QR code or hosted URL is generated automatically.

Guests first enter their name (required, up to 100 characters) and relation to Nabeel (optional, up to 120 characters). Continue submits the form to `POST /api/guests`, which saves it in PostgreSQL. The uploader opens only after the API confirms the save. A private upload token and guest UUID remain in browser memory, not localStorage, and accompany each upload so the backend can link the file to the saved form. Guests see a saving state and inline errors without losing typed details. When configured, the guest code is required at this first step. Editing/resubmitting creates a new form submission; already-uploaded files retain their original association. PostgreSQL configuration and migrations belong exclusively in the backend repository.

Customize the introduction under `uploads.guestForm`, and the personal-wishes card under `uploads.wishes` in `public/wedding.config.json`. `uploads.wishes.phoneNumber` is currently empty: the link opens WhatsApp's recipient picker with the configured message. For a direct chat, enter a real WhatsApp number with its country code. The link only opens a composer; the guest chooses whether to send. Guest names and relations are not inserted into the WhatsApp URL.

Edit **public/wedding.config.json**. This is loaded at runtime, so the deployed `wedding.config.json` can also be replaced without rebuilding JavaScript.

- Set `isDemo` to `false` once all sample details have been replaced.
- Update bride/groom names and the `parents` arrays (any number of names).
- Change hero wording, section titles, navigation labels, venue address, and footer copy.
- Set `event.start` and `event.end` to ISO timestamps with an explicit UTC offset. Set `timeZone` to an IANA timezone such as `Asia/Kolkata`, and `locale` to the desired date format locale. `timeLabel` is separate display copy: keep it consistent with the actual start time. These settings also power the calendar download.
- Set `venue.mapQuery` to the venue name and full address, or a coordinate string such as `"26.4825182,80.3288018"`. Both directions links open this query in Google Maps. Missing, blank, or non-string queries disable directions.
- Set `venue.note` to guest information, or an empty string to hide its copy.
- Change the six `theme` colors to personalize the palette.
- Set `animations.enabled` to `false` to disable entrance and scroll animations. `durationMs` controls the reveal duration (200–1600ms); `staggerMs` controls the hero sequence spacing (0–200ms). System reduced-motion preferences always take priority, including changes made while the page is open. Scroll reveals play once per visit and observers are cleaned up on unmount.
- All guest-facing invitation copy is in the config. Basic accessibility labels and fallback/error messages are in `src/main.jsx`.

Guest-facing upload labels are customizable in `uploads` in the wedding config. Size limits, bucket identity, origin allowlist, and the optional guest code belong in the separate backend repository's `.env`.

Google Fonts are used with local Georgia and sans-serif fallbacks.
