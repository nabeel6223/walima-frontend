# Royal Walima

A responsive React + Vite wedding invitation in burgundy, ivory, and antique gold. Media uploads are intentionally reserved for the next stage.

## Run

```sh
npm install
npm run dev
```

Build with `npm run build`; preview the production output with `npm run preview`.

## Customize

Edit **public/wedding.config.json**. This is loaded at runtime, so the deployed `wedding.config.json` can also be replaced without rebuilding JavaScript.

- Set `isDemo` to `false` once all sample details have been replaced.
- Update bride/groom names and the `parents` arrays (any number of names).
- Change hero wording, section titles, navigation labels, venue address, and footer copy.
- Set `event.start` and `event.end` to ISO timestamps with an explicit UTC offset. Set `timeZone` to an IANA timezone such as `Asia/Kolkata`, and `locale` to the desired date format locale. `timeLabel` is separate display copy: keep it consistent with the actual start time. These settings also power the calendar download.
- Set `venue.latitude` and `venue.longitude` to numeric decimal degrees (not strings). Latitude must be between -90 and 90; longitude between -180 and 180. Both start as `null`: enter your actual venue coordinates to enable the Google Maps directions links. Missing or invalid coordinates disable directions; `0` is a valid coordinate. Update `venue.note` after adding the location.
- Set `venue.note` to guest information, or an empty string to hide its copy.
- Change the six `theme` colors to personalize the palette.
- Set `animations.enabled` to `false` to disable entrance and scroll animations. `durationMs` controls the reveal duration (200–1600ms); `staggerMs` controls the hero sequence spacing (0–200ms). System reduced-motion preferences always take priority, including changes made while the page is open. Scroll reveals play once per visit and observers are cleaned up on unmount.
- All guest-facing invitation copy is in the config. Basic accessibility labels and fallback/error messages are in `src/main.jsx`.

Google Fonts are used with local Georgia and sans-serif fallbacks. No guest media is collected or stored yet. The album section is an informational placeholder, not an upload control.
