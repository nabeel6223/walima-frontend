import React, { useEffect, useRef, useState } from "react";
import { apiUrl } from "./api.js";
import { whatsappWishUrl } from "./wishes.js";
import { compressPhoto } from "./compress-photo.js";

const typesByExtension = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};
const formatSize = (size) =>
  size < 1024 * 1024
    ? `${Math.ceil(size / 1024)} KB`
    : `${(size / 1024 / 1024).toFixed(1)} MB`;

function sendFile(item, code, guest, requestRef, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    requestRef.current = xhr;
    xhr.open("POST", apiUrl("/api/uploads"));
    xhr.setRequestHeader("Content-Type", item.contentType);
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(item.file.name));
    xhr.setRequestHeader("X-Guest-Id", guest.id);
    xhr.setRequestHeader("X-Guest-Token", guest.uploadToken);
    if (code) xhr.setRequestHeader("X-Upload-Code", code);
    xhr.timeout = 30 * 60 * 1000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        onProgress(
          Math.min(99, Math.round((event.loaded / event.total) * 100)),
        );
    };
    xhr.onload = () => {
      let result;
      try {
        result = JSON.parse(xhr.responseText);
      } catch {
        /* Handle unavailable API. */
      }
      if (xhr.status === 201 && result?.id) resolve(result);
      else
        reject(
          Object.assign(
            new Error(
              result?.error || "We could not save this file. Please try again.",
            ),
            { status: xhr.status },
          ),
        );
    };
    xhr.onerror = () => reject(new Error("Connection lost. Please try again."));
    xhr.ontimeout = () =>
      reject(new Error("This upload timed out. Please try again."));
    xhr.onabort = () =>
      reject(
        Object.assign(new Error("Upload cancelled."), { cancelled: true }),
      );
    xhr.send(item.file);
  });
}

export default function MediaUpload({ copy = {} }) {
  const [settings, setSettings] = useState(null);
  const [connectionError, setConnectionError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [items, setItems] = useState([]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState("");
  const [guest, setGuest] = useState(null);
  const [guestName, setGuestName] = useState("");
  const [guestRelation, setGuestRelation] = useState("");
  const [guestError, setGuestError] = useState("");
  const [submittingGuest, setSubmittingGuest] = useState(false);
  const formRequest = useRef(null);
  const guestNameRef = useRef(null);
  const uploaderRef = useRef(null);
  const wishUrl = whatsappWishUrl(copy.wishes);
  const requestRef = useRef(null);
  const uploading = useRef(false);
  const stopped = useRef(false);
  const mounted = useRef(true);
  const previews = useRef(new Set());
  const compressionRequest = useRef(null);
  const preparedFiles = useRef(new Map());
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopped.current = true;
      requestRef.current?.abort();
      formRequest.current?.abort();
      compressionRequest.current?.abort();
      preparedFiles.current.clear();
      previews.current.forEach((url) => URL.revokeObjectURL(url));
      previews.current.clear();
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setConnectionError(false);
    fetch(apiUrl("/api/uploads/config"), { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unavailable");
        const value = await response.json();
        if (
          !Array.isArray(value.allowedTypes) ||
          !Number.isFinite(value.maxFileSizeBytes) ||
          !Number.isInteger(value.maxFiles)
        )
          throw new Error("Invalid upload settings");
        setSettings(value);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setConnectionError(true);
      });
    return () => controller.abort();
  }, [attempt]);
  const update = (id, change) => {
    if (mounted.current)
      setItems((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, ...change } : item,
        ),
      );
  };
  const available = settings?.available && !connectionError;
  useEffect(() => {
    if (guest) uploaderRef.current?.focus();
  }, [guest]);
  async function introduce(event) {
    event.preventDefault();
    if (formRequest.current) return;
    const name = guestName.trim();
    const relation = guestRelation.trim();
    if (
      !name ||
      name.length > 100 ||
      relation.length > 120 ||
      /[\x00-\x1f\x7f]/.test(name + relation)
    ) {
      setGuestError(
        copy.guestForm?.error ||
          "Please enter your name (up to 100 characters) and keep your relation under 120 characters.",
      );
      guestNameRef.current?.focus();
      return;
    }
    if (settings?.codeRequired && !code.trim()) {
      setGuestError("Please enter the guest upload code.");
      return;
    }
    const controller = new AbortController();
    formRequest.current = controller;
    setGuestError("");
    setSubmittingGuest(true);
    try {
      const response = await fetch(apiUrl("/api/guests"), {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(code ? { "X-Upload-Code": code } : {}),
        },
        body: JSON.stringify({ name, relation }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.id || !result?.uploadToken)
        throw new Error(
          result?.error || "We could not save your details. Please try again.",
        );
      if (mounted.current) setGuest(result);
    } catch (error) {
      if (mounted.current && error.name !== "AbortError")
        setGuestError(
          error.message === "Failed to fetch"
            ? "We could not connect. Please try again."
            : error.message,
        );
    } finally {
      formRequest.current = null;
      if (mounted.current) setSubmittingGuest(false);
    }
  }
  function selectFiles(files) {
    if (uploading.current || busy || !available || !guest) return;
    const next = [];
    const errors = [];
    for (const file of files) {
      if (items.length + next.length >= settings.maxFiles) {
        errors.push(
          `Choose up to ${settings.maxFiles} files at a time. Remove finished files to add more.`,
        );
        break;
      }
      const contentType =
        file.type ||
        typesByExtension[file.name.split(".").at(-1).toLowerCase()] ||
        "";
      if (!settings.allowedTypes.includes(contentType)) {
        errors.push(`${file.name}: unsupported format.`);
        continue;
      }
      if (!file.size || file.size > settings.maxFileSizeBytes) {
        errors.push(
          `${file.name}: choose a non-empty file no larger than ${formatSize(settings.maxFileSizeBytes)}.`,
        );
        continue;
      }
      if (
        [...items, ...next].some(
          (item) =>
            item.file.name === file.name &&
            item.file.size === file.size &&
            item.file.lastModified === file.lastModified,
        )
      )
        continue;
      const preview = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
      ].includes(contentType)
        ? URL.createObjectURL(file)
        : null;
      if (preview) previews.current.add(preview);
      next.push({
        id: crypto.randomUUID(),
        file,
        contentType,
        preview,
        status: "ready",
        progress: 0,
      });
    }
    setItems((previous) => [...previous, ...next]);
    setMessage(errors.join(" "));
    // Pass the newly accepted files directly; React state has not committed yet.
    if (next.length) void upload(next, { clearMessage: false });
  }
  function remove(id) {
    preparedFiles.current.delete(id);
    const item = items.find((entry) => entry.id === id);
    if (item?.preview) {
      URL.revokeObjectURL(item.preview);
      previews.current.delete(item.preview);
    }
    setItems((previous) => previous.filter((entry) => entry.id !== id));
  }
  async function upload(
    batch = items.filter((entry) => entry.status !== "success"),
    { clearMessage = true } = {},
  ) {
    if (uploading.current || busy || !available || !guest || !batch.length) return;
    if (settings.codeRequired && !code.trim()) {
      setMessage("Please enter the guest upload code.");
      return;
    }
    stopped.current = false;
    uploading.current = true;
    setBusy(true);
    if (clearMessage) setMessage("");
    try {
      for (const item of batch) {
        if (stopped.current) break;
        try {
          let file = preparedFiles.current.get(item.id);
          if (!file) {
            update(item.id, { status: "compressing", progress: 0, error: "" });
            const controller = new AbortController();
            compressionRequest.current = controller;
            file =
              copy.compression?.enabled === false
                ? item.file
                : await compressPhoto(item.file, {
                    quality: copy.compression?.quality ?? 0.7,
                    signal: controller.signal,
                  });
            if (stopped.current || !mounted.current)
              throw new DOMException("Compression cancelled", "AbortError");
            preparedFiles.current.set(item.id, file);
          }
          update(item.id, {
            status: "uploading",
            progress: 0,
            error: "",
            uploadSize: file.size,
            compressed: file !== item.file,
          });
          await sendFile(
            { ...item, file, contentType: file.type || item.contentType },
            code,
            guest,
            requestRef,
            (progress) => update(item.id, { progress }),
          );
          update(item.id, { status: "success", progress: 100 });
          preparedFiles.current.delete(item.id);
        } catch (error) {
          const cancelled = error.cancelled || error.name === "AbortError";
          update(item.id, {
            status: cancelled ? "cancelled" : "error",
            error: cancelled ? "Upload cancelled." : error.message,
          });
          if (cancelled || [401, 403, 429, 503].includes(error.status)) {
            if (!cancelled && mounted.current) setMessage(error.message);
            break;
          }
        } finally {
          requestRef.current = null;
          compressionRequest.current = null;
        }
      }
    } finally {
      uploading.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const pending = items.filter((item) => item.status !== "success").length;
  const successes = items.filter((item) => item.status === "success").length;
  return (
    <div className="media-upload">
      <div className="upload-leaderboard-invite">
        <p>{copy.leaderboardTitle || "Meet our memory makers"}</p>
        <a
          href={busy || submittingGuest ? undefined : "/leaderboard"}
          role="link"
          aria-disabled={busy || submittingGuest}
        >
          {copy.leaderboardLabel || "View public leaderboard"}
        </a>
      </div>
      {!guest ? (
        <form
          className="guest-introduction"
          onSubmit={introduce}
          aria-labelledby="guest-form-title"
        >
          <span className="guest-form-flower" aria-hidden="true">
            ✧
          </span>
          <p className="eyebrow">
            {copy.guestForm?.eyebrow || "Before you share your moments"}
          </p>
          <h3 id="guest-form-title">
            {copy.guestForm?.title || "A Little Introduction, A Lasting Memory"}
          </h3>
          <p className="guest-form-subtitle">
            {copy.guestForm?.subtitle ||
              "Every memory is more special when we know who shared it. Tell us a little about yourself before adding your moments to our story."}
          </p>
          <div className="guest-form-fields">
            <div>
              <label htmlFor="guest-name">
                {copy.guestForm?.nameLabel || "Your name"}{" "}
                <span aria-hidden="true">*</span>
              </label>
              <input
                ref={guestNameRef}
                id="guest-name"
                name="guestName"
                autoComplete="name"
                required
                maxLength={100}
                disabled={submittingGuest}
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
                placeholder={
                  copy.guestForm?.namePlaceholder || "The name we know and love"
                }
                aria-describedby={guestError ? "guest-form-error" : undefined}
                aria-invalid={Boolean(guestError)}
              />
            </div>
            <div>
              <label htmlFor="guest-relation">
                {copy.guestForm?.relationLabel ||
                  "Your relation to Nabeel (optional)"}
              </label>
              <input
                id="guest-relation"
                name="guestRelation"
                autoComplete="off"
                maxLength={120}
                disabled={submittingGuest}
                value={guestRelation}
                onChange={(event) => setGuestRelation(event.target.value)}
                placeholder={
                  copy.guestForm?.relationPlaceholder ||
                  "A friend, cousin, colleague…"
                }
              />
            </div>
          </div>
          {settings?.codeRequired && (
            <div className="upload-code">
              <label htmlFor="introduction-code">
                {copy.codeLabel || "Guest upload code"}
              </label>
              <input
                id="introduction-code"
                type="password"
                autoComplete="off"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                disabled={submittingGuest}
                required
                maxLength={128}
              />
            </div>
          )}
          {(!settings?.formAvailable || connectionError) && (
            <div className="upload-notice" role="status">
              <p>
                {!settings && !connectionError
                  ? "Preparing your introduction…"
                  : "We cannot save your details right now. Please try again soon."}
              </p>
              {(settings || connectionError) && (
                <button
                  type="button"
                  className="upload-text-button"
                  onClick={() => {
                    setSettings(null);
                    setAttempt((value) => value + 1);
                  }}
                >
                  {copy.retryConnection || "Try again"}
                </button>
              )}
            </div>
          )}
          {guestError && (
            <p className="upload-error" id="guest-form-error" role="alert">
              {guestError}
            </p>
          )}
          <button
            className="button wine"
            type="submit"
            disabled={
              submittingGuest || !settings?.formAvailable || connectionError
            }
          >
            {submittingGuest
              ? copy.guestForm?.savingLabel || "Saving your introduction…"
              : copy.guestForm?.continueLabel || "Continue to share memories"}
          </button>
          <p className="guest-form-note">
            {copy.guestForm?.privacy ||
              "Your name and upload count will appear on the public leaderboard. Your relation and files stay private."}
          </p>
        </form>
      ) : (
        <>
          <div className="guest-greeting">
            <div>
              <p className="eyebrow">
                {copy.guestForm?.greeting || "So lovely to have you here"}
              </p>
              <h3>{guest.name}</h3>
              {guest.relation && <p>{guest.relation}</p>}
            </div>
            <button
              type="button"
              className="upload-text-button"
              disabled={busy}
              onClick={() => {
                setGuest(null);
                setTimeout(() => guestNameRef.current?.focus(), 0);
              }}
            >
              {copy.guestForm?.editLabel || "Edit details"}
            </button>
          </div>
          <div
            ref={uploaderRef}
            tabIndex={-1}
            className="guest-upload-stage"
            aria-label="Share your photos and videos"
          >
            {(!available || connectionError) && (
              <div className="upload-notice" role="status">
                <p>
                  {connectionError
                    ? "We could not connect to the shared album."
                    : settings
                      ? copy.unavailable ||
                        "Our album is being prepared. Please try again soon."
                      : "Preparing the shared album…"}
                </p>
                {(settings || connectionError) && (
                  <button
                    className="upload-text-button"
                    onClick={() => {
                      setSettings(null);
                      setAttempt((value) => value + 1);
                    }}
                  >
                    {copy.retryConnection || "Try again"}
                  </button>
                )}
              </div>
            )}
            <div
              className={`upload-dropzone${dragging ? " dragging" : ""}${!available ? " unavailable" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                if (!busy && available) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                selectFiles([...event.dataTransfer.files]);
              }}
            >
              <input
                id="guest-media"
                className="upload-input"
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.mp4,.mov,.webm"
                disabled={busy || !available}
                onChange={(event) => {
                  selectFiles([...event.target.files]);
                  event.target.value = "";
                }}
              />
              <label htmlFor="guest-media">
                <span className="upload-plus" aria-hidden="true">
                  +
                </span>
                <strong>{copy.chooseLabel || "Choose photos & videos"}</strong>
                <span>
                  {copy.dropLabel || "or drop your favourite moments here"}
                </span>
                <p className="upload-help">
                  {copy.autoUploadHint || "Uploads start automatically when you add files."}
                </p>

                <p className="upload-help">
                  JPG, PNG, WebP, GIF, HEIC, MP4, MOV & WebM
                  {settings
                    ? ` · File size limit: ${formatSize(settings.maxFileSizeBytes)} · ${settings.maxFiles} files at a time`
                    : ""}
                </p>
                {copy.compression?.enabled !== false && (
                  <p className="upload-help">
                    {copy.compression?.hint ||
                      "Photos are optimized at 70% quality when supported. Videos and animated images keep their original format."}
                  </p>
                )}
              </label>
            </div>
            {settings?.codeRequired && (
              <div className="upload-code">
                <label htmlFor="upload-code">
                  {copy.codeLabel || "Guest upload code"}
                </label>
                <input
                  id="upload-code"
                  type="password"
                  autoComplete="off"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  disabled={busy}
                  maxLength={128}
                />
              </div>
            )}
            {message && (
              <p className="upload-error" role="alert">
                {message}
              </p>
            )}
            {items.length > 0 && (
              <>
                <ul className="upload-queue" aria-label="Selected memories">
                  {items.map((item) => (
                    <li key={item.id} className={`upload-item ${item.status}`}>
                      {item.preview ? (
                        <img
                          src={item.preview}
                          alt=""
                          className="upload-thumbnail"
                        />
                      ) : (
                        <span
                          className="upload-thumbnail file-symbol"
                          aria-hidden="true"
                        >
                          {item.contentType.startsWith("video/") ? "▶" : "▧"}
                        </span>
                      )}
                      <div className="upload-file-info">
                        <strong title={item.file.name}>{item.file.name}</strong>
                        <span>
                          {item.compressed
                            ? `${formatSize(item.file.size)} → ${formatSize(item.uploadSize)}`
                            : formatSize(item.file.size)}{" "}
                          ·{" "}
                          {item.status === "ready"
                            ? "Queued for upload"
                            : item.status === "compressing"
                              ? "Optimizing your photo…"
                              : item.status === "uploading"
                                ? item.progress >= 99
                                  ? "Saving your memory…"
                                  : `Uploading ${item.progress}%`
                                : item.status === "success"
                                  ? "Saved with love"
                                  : item.error}
                        </span>
                        {item.status === "uploading" && (
                          <progress
                            max="100"
                            value={item.progress}
                            aria-label={`Upload progress for ${item.file.name}`}
                          />
                        )}
                      </div>
                      <button
                        className="upload-remove"
                        aria-label={`Remove ${item.file.name} from selection`}
                        disabled={busy}
                        onClick={() => remove(item.id)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="upload-actions">
                  {busy ? (
                    <button
                      className="button outline"
                      onClick={() => {
                        stopped.current = true;
                        compressionRequest.current?.abort();
                        requestRef.current?.abort();
                      }}
                    >
                      {copy.cancelLabel || "Cancel uploads"}
                    </button>
                  ) : (
                    pending > 0 && (
                      <button
                        className="button wine"
                        onClick={() => upload()}
                        disabled={!available}
                      >
                        {copy.retryLabel || "Retry remaining files"}
                      </button>
                    )
                  )}
                  <p role="status" aria-live="polite">
                    {successes > 0
                      ? `${successes} of ${items.length} memories saved. ${successes === items.length ? copy.thankYou || "Thank you for being part of our story." : ""}`
                      : ""}
                  </p>
                </div>
              </>
            )}
            <p className="upload-privacy">
              {copy.privacy ||
                "Your name and completed-upload count are public on the leaderboard. Photos, videos and your relation stay private. Please share only media you have permission to upload."}
            </p>
          </div>
        </>
      )}
      <aside className="personal-wishes" aria-labelledby="wishes-title">
        <span className="wishes-heart" aria-hidden="true">
          ♡
        </span>
        <div>
          <h3 id="wishes-title">
            {copy.wishes?.title || "A wish, just between us"}
          </h3>
          <p>
            {copy.wishes?.subtitle ||
              "Some blessings deserve a personal touch. Send your love and duas on WhatsApp."}
          </p>
          <a
            className="wishes-link"
            href={wishUrl || undefined}
            role="link"
            aria-disabled={!wishUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {copy.wishes?.buttonLabel || "Want to send personal wishes?"}
          </a>
          <small>
            {copy.wishes?.phoneNumber
              ? copy.wishes?.directHint ||
                "Opens WhatsApp with a message you can make your own."
              : copy.wishes?.pickerHint ||
                "Choose a recipient in WhatsApp and add your personal wishes."}
          </small>
        </div>
      </aside>
    </div>
  );
}
