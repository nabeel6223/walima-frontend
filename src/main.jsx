import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { venueMapUrl } from "./location.js";
import MediaUpload from "./MediaUpload.jsx";
import AdminApp from "./AdminApp.jsx";
import PublicLeaderboard from "./PublicLeaderboard.jsx";

function Ornament({ small = false }) {
  return (
    <svg
      className={small ? "ornament small" : "ornament"}
      viewBox="0 0 240 40"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M0 20h73m94 0h73M80 20c18 0 25-18 40-18-5 8-5 14 0 18 5-4 5-10 0-18 15 0 22 18 40 18-18 0-25 18-40 18 5-8 5-14 0-18-5 4-5 10 0 18-15 0-22-18-40-18Z"
        stroke="currentColor"
      />
      <path d="m120 13 7 7-7 7-7-7Z" fill="currentColor" />
    </svg>
  );
}
function Arch({ className = "" }) {
  return (
    <svg
      viewBox="0 0 500 620"
      preserveAspectRatio="none"
      className={`arch ${className}`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 620V260C12 130 165 70 250 12c85 58 238 118 238 248v360M25 620V262C25 139 169 84 250 29c81 55 225 110 225 233v358"
        stroke="currentColor"
      />
      <path
        d="M50 620V270c0-110 130-164 200-211 70 47 200 101 200 211v350"
        stroke="currentColor"
        strokeDasharray="2 7"
      />
    </svg>
  );
}
function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="5" width="16" height="16" rx="2" />
      <path d="M8 3v5m8-5v5M4 11h16m-12 5h3" />
    </svg>
  );
}
function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M19 10c0 6-7 11-7 11S5 16 5 10a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}
function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="6" width="18" height="15" rx="2" />
      <path d="m8 6 2-3h4l2 3" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function saveCalendar(c) {
  const stamp = (value) =>
    new Date(value)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");
  const escape = (value) =>
    value
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Royal Walima//Invitation//EN",
    "BEGIN:VEVENT",
    `UID:walima-${stamp(c.event.start)}@wedding.local`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(c.event.start)}`,
    `DTEND:${stamp(c.event.end)}`,
    `SUMMARY:${escape(`${c.groom.name} & ${c.bride.name} — Walima`)}`,
    `LOCATION:${escape([c.venue.name, ...c.venue.addressLines].join(", "))}`,
    `DESCRIPTION:${escape(c.event.calendarDescription)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const encoder = new TextEncoder();
  const folded = lines.map((line) => {
    let parts = [],
      part = "",
      size = 0;
    for (const char of line) {
      const n = encoder.encode(char).length;
      if (size + n > 73) {
        parts.push(part);
        part = " ";
        size = 1;
      }
      part += char;
      size += n;
    }
    return [...parts, part].join("\r\n");
  });
  const url = URL.createObjectURL(
    new Blob([folded.join("\r\n") + "\r\n"], {
      type: "text/calendar;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "walima.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function App({ config: c }) {
  const [uploadInView, setUploadInView] = useState(false);
  useEffect(() => {
    const section = document.getElementById("memories");
    const observer =
      "IntersectionObserver" in window
        ? new IntersectionObserver(
            ([entry]) => setUploadInView(entry.isIntersecting),
            { rootMargin: "0px 0px -80px 0px" },
          )
        : null;
    if (section) observer?.observe(section);
    // The config loads asynchronously, so a QR hash target may not exist at the first page load.
    const frame = requestAnimationFrame(() => {
      const id = window.location.hash.slice(1);
      if (!["home", "celebration", "venue", "memories"].includes(id)) return;
      const target = document.getElementById(id);
      target
        ?.querySelectorAll(".reveal-pending")
        .forEach((node) => node.classList.remove("reveal-pending"));
      target?.scrollIntoView({ behavior: "instant", block: "start" });
    });
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [c]);
  useEffect(() => {
    document.title = c.siteTitle;
    document.documentElement.lang = c.language;
    Object.entries(c.theme).forEach(([key, value]) =>
      document.documentElement.style.setProperty(`--${key}`, value),
    );
  }, [c]);
  useEffect(() => {
    const root = document.documentElement;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const duration = Math.min(
      1600,
      Math.max(200, Number(c.animations?.durationMs) || 900),
    );
    const stagger = Math.min(
      200,
      Math.max(0, Number(c.animations?.staggerMs) || 0),
    );
    root.style.setProperty("--motion-duration", `${duration}ms`);
    root.style.setProperty("--motion-stagger", `${stagger}ms`);
    const targets = [
      ...document.querySelectorAll(
        ".section > *, .families > div, .event-details > div, footer > *",
      ),
    ];
    let observer;
    const reset = () => {
      observer?.disconnect();
      delete root.dataset.motion;
      targets.forEach((node) =>
        node.classList.remove("reveal-pending", "is-revealed"),
      );
    };
    const setup = () => {
      reset();
      if (c.animations?.enabled === false || preference.matches) return;
      root.dataset.motion = "enabled";
      if (!("IntersectionObserver" in window)) return;
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach(({ target, isIntersecting }) => {
            if (!isIntersecting) return;
            target.classList.add("is-revealed");
            target.classList.remove("reveal-pending");
            observer.unobserve(target);
          });
        },
        { threshold: 0, rootMargin: "0px 0px -24px 0px" },
      );
      targets.forEach((node) => {
        // Keep deep links and content already on screen immediately readable.
        if (node.getBoundingClientRect().top < window.innerHeight - 24) return;
        node.classList.add("reveal-pending");
        observer.observe(node);
      });
    };
    setup();
    preference.addEventListener("change", setup);
    return () => {
      reset();
      preference.removeEventListener("change", setup);
    };
  }, [c]);
  const date = new Date(c.event.start);
  const dateFormat = (options) =>
    new Intl.DateTimeFormat(c.event.locale, {
      timeZone: c.event.timeZone,
      ...options,
    }).format(date);
  const maps = venueMapUrl(c.venue);
  return (
    <>
      <a className="skip" href="#celebration">
        Skip to celebration details
      </a>
      {c.isDemo && (
        <div className="demo-note">
          Sample invitation · Personalize your details in wedding.config.json
        </div>
      )}
      <header>
        <a className="monogram" href="#home" aria-label="Back to top">
          {c.monogram}
        </a>
        <nav aria-label="Main navigation">
          <a href="#celebration">{c.navigation.celebration}</a>
          <a href="#venue">{c.navigation.venue}</a>
          <a href="#memories">{c.navigation.memories}</a>
        </nav>
        <span className="header-date">
          {dateFormat({
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          }).replaceAll("/", " . ")}
        </span>
      </header>
      <main>
        <section className="hero" id="home">
          <div className="corner top-left" />
          <div className="corner top-right" />
          <div className="corner bottom-left" />
          <div className="corner bottom-right" />
          <Arch className="hero-arch" />
          <div className="hero-content">
            <p className="arabic" lang="ar" dir="rtl">
              {c.hero.arabic}
            </p>
            <p className="invocation">{c.hero.invocation}</p>
            <Ornament />
            <p className="eyebrow">{c.hero.eyebrow}</p>
            <h1>
              <span>{c.groom.name}</span>
              <em>&</em>
              <span>{c.bride.name}</span>
            </h1>
            <p className="invitation">{c.hero.invitation}</p>
            <div className="hero-upload-invite">
              <p className="hero-upload-title">{c.hero.uploadTitle}</p>
              <div className="hero-actions">
                <a className="button gold" href="#memories">
                  <UploadIcon />
                  {c.hero.uploadButton}
                </a>
                <a className="button hero-secondary" href="#celebration">
                  {c.hero.button}
                </a>
              </div>
              <p className="hero-upload-hint">{c.hero.uploadHint}</p>
            </div>
            <div className="hero-date">
              <span>{dateFormat({ weekday: "long" })}</span>
              <b>{dateFormat({ day: "2-digit" })}</b>
              <span>{dateFormat({ month: "long", year: "numeric" })}</span>
            </div>
            <p className="hero-message">{c.hero.message}</p>
          </div>
          <span className="vertical-note">A BEAUTIFUL BEGINNING</span>
          <span className="hero-bottom">
            LOVE · LAUGHTER · HAPPILY EVER AFTER
          </span>
        </section>
        <section className="celebration section" id="celebration">
          <p className="eyebrow">{c.event.eyebrow}</p>
          <h2>{c.event.title}</h2>
          <Ornament small />
          <p className="section-intro">{c.event.description}</p>
          <div className="families">
            <div>
              <p className="eyebrow">The groom</p>
              <h3>{c.groom.fullName}</h3>
              <p className="relation">{c.groom.relation}</p>
              <p>
                {c.groom.parents.map((name, i) => (
                  <React.Fragment key={name}>
                    {i > 0 && (
                      <>
                        <br />
                        <span className="parent-and">&</span>
                        <br />
                      </>
                    )}
                    {name}
                  </React.Fragment>
                ))}
              </p>
            </div>
            <span className="family-flower" aria-hidden="true">
              ✧
            </span>
            <div>
              <p className="eyebrow">The bride</p>
              <h3>{c.bride.fullName}</h3>
              <p className="relation">{c.bride.relation}</p>
              <p>
                {c.bride.parents.map((name, i) => (
                  <React.Fragment key={name}>
                    {i > 0 && (
                      <>
                        <br />
                        <span className="parent-and">&</span>
                        <br />
                      </>
                    )}
                    {name}
                  </React.Fragment>
                ))}
              </p>
            </div>
          </div>
          <div className="event-details">
            <div>
              <CalendarIcon />
              <p className="eyebrow">{c.event.dateLabel}</p>
              <h3>
                {dateFormat({ day: "numeric", month: "long", year: "numeric" })}
              </h3>
              <p>{dateFormat({ weekday: "long" })}</p>
            </div>
            <div>
              <span className="detail-symbol" aria-hidden="true">
                ◷
              </span>
              <p className="eyebrow">{c.event.timeHeading}</p>
              <h3>{c.event.timeLabel}</h3>
              <p>{c.event.dressCode}</p>
            </div>
          </div>
          <button className="button outline" onClick={() => saveCalendar(c)}>
            <CalendarIcon />
            {c.event.calendarLabel}
          </button>
        </section>
        <section className="venue section" id="venue">
          <div className="venue-copy">
            <p className="eyebrow">{c.venue.eyebrow}</p>
            <h2>{c.venue.title}</h2>
            <Ornament small />
            <h3>{c.venue.name}</h3>
            <p className="room">{c.venue.room}</p>
            <address>
              {c.venue.addressLines.map((line) => (
                <React.Fragment key={line}>
                  {line}
                  <br />
                </React.Fragment>
              ))}
            </address>
            <a
              className="button wine"
              href={maps ?? undefined}
              role="link"
              aria-disabled={!maps}
              target="_blank"
              rel="noreferrer"
            >
              <PinIcon />
              {c.venue.directionsLabel}
            </a>
            <p className="venue-note">{c.venue.note}</p>
          </div>
          <div className="venue-art">
            <Arch />
            <div className="venue-art-inner">
              <div className="star-pattern" />
              <PinIcon />
              <p className="eyebrow">{c.venue.room}</p>
              <h3>{c.venue.name}</h3>
              <div className="art-line" />
              <p>{c.venue.addressLines.at(-1)}</p>
              <a
                href={maps ?? undefined}
                role="link"
                aria-disabled={!maps}
                target="_blank"
                rel="noreferrer"
              >
                {c.venue.directionsLabel}
              </a>
            </div>
          </div>
        </section>
        <section className="memories section" id="memories">
          <a className="wedding-details-link" href="#home">
            {c.memories.detailsLink}
          </a>
          <div className="memory-icon" aria-hidden="true">
            <svg viewBox="0 0 50 45" fill="none">
              <rect x="5" y="10" width="40" height="29" rx="3" />
              <path d="m15 10 3-6h14l3 6" />
              <circle cx="25" cy="24" r="8" />
              <path d="M37 16h2" />
            </svg>
          </div>
          <p className="eyebrow">{c.memories.eyebrow}</p>
          <h2>{c.memories.title}</h2>
          <p className="section-intro">{c.memories.description}</p>
          <MediaUpload copy={c.uploads} />
        </section>
      </main>
      <a
        className={`mobile-upload-button button gold${uploadInView ? " is-hidden" : ""}`}
        href="#memories"
        aria-hidden={uploadInView}
        tabIndex={uploadInView ? -1 : 0}
      >
        <UploadIcon />
        {c.hero.stickyUploadLabel}
      </a>
      <footer>
        <Ornament />
        <p>{c.footer.message}</p>
        <span>{c.footer.signOff}</span>
        <h2>
          {c.groom.name} <i>&</i> {c.bride.name}
        </h2>
        <small>{c.footer.copyright}</small>
        <a className="footer-admin-link" href="/admin">
          {c.footer.adminLinkLabel || "Admin login"}
        </a>
      </footer>
    </>
  );
}
function Bootstrap() {
  const [config, setConfig] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}wedding.config.json`)
      .then((r) => {
        if (!r.ok) throw new Error("Configuration unavailable");
        return r.json();
      })
      .then((c) => {
        if (
          !c.event ||
          !Number.isFinite(Date.parse(c.event.start)) ||
          !Number.isFinite(Date.parse(c.event.end)) ||
          Date.parse(c.event.end) <= Date.parse(c.event.start) ||
          !c.groom ||
          !c.bride ||
          !c.venue
        )
          throw new Error("Invalid wedding configuration");
        new Intl.DateTimeFormat(c.event.locale, { timeZone: c.event.timeZone });
        setConfig(c);
      })
      .catch(() => setError(true));
  }, []);
  if (error)
    return (
      <div className="loading" role="alert">
        <h1>Our invitation will be back soon.</h1>
        <p>
          Please check that wedding.config.json contains valid wedding details.
        </p>
      </div>
    );
  return config ? (
    <App config={config} />
  ) : (
    <div className="loading" role="status">
      Preparing your invitation…
    </div>
  );
}
const adminRoute = window.location.pathname.replace(/\/+$/, "") === "/admin";
createRoot(document.getElementById("root")).render(
  adminRoute ? <AdminApp /> : window.location.pathname.replace(/\/+$/, "") === "/leaderboard" ? <PublicLeaderboard /> : <Bootstrap />,
);
