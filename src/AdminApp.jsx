import React, { useCallback, useEffect, useState } from 'react';
import { apiUrl } from './api.js';
import './admin.css';

const emptyFilters = { uploader: '', from: '', to: '' };
const dateLabel = value => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value));
const bytesLabel = bytes => bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
const queryString = (filters, page, limit) => new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), page: String(page), limit: String(limit) }).toString();

function MediaCard({ media }) {
  const [previewFailed, setPreviewFailed] = useState(false);
  const content = apiUrl(`/api/admin/media/${media.id}/content`);
  const video = media.content_type.startsWith('video/');
  const supportedImage = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(media.content_type);
  return <article className="admin-media-card">
    <div className="admin-media-preview">
      {!previewFailed && video ? <video controls preload="none" src={content} crossOrigin="use-credentials" onError={() => setPreviewFailed(true)} aria-label={media.original_name}/> : !previewFailed && supportedImage ? <img src={content} crossOrigin="use-credentials" loading="lazy" alt={`Uploaded by ${media.guest_name}`} onError={() => setPreviewFailed(true)}/> : <div className="admin-preview-placeholder"><span aria-hidden="true">{video ? '▷' : '▧'}</span><p>{previewFailed ? 'Preview unavailable' : 'Original photo'}</p><small>Download to view the original file</small></div>}
      <span className="admin-media-kind">{video ? 'Video' : 'Photo'}</span>
    </div>
    <div className="admin-media-details"><strong title={media.original_name}>{media.original_name}</strong><p>{media.guest_name}{media.relation ? ` · ${media.relation}` : ''}</p><small>{dateLabel(media.created_at)} IST · {bytesLabel(media.size_bytes)}</small><div className="admin-media-links"><a href={content} target="_blank" rel="noopener noreferrer">Open original</a><a className="admin-download" href={`${content}?download=1`} target="_blank" rel="noopener noreferrer">Download</a></div></div>
  </article>;
}

export default function AdminApp() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [error, setError] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [uploaders, setUploaders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [mediaPage, setMediaPage] = useState(1);
  const [rankPage, setRankPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const request = useCallback(async (path, options = {}) => {
    const response = await fetch(apiUrl(`/api/admin${path}`), { ...options, credentials: 'include', headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
    const result = await response.json().catch(() => null);
    if (options.signal?.aborted) throw new DOMException('Request cancelled', 'AbortError');
    if (!response.ok) {
      if (response.status === 401 && path !== '/login') { setUser(null); setDashboard(null); setUploaders([]); if (path !== '/session') setLoginError(result?.error || 'Your session has expired. Please log in again.'); }
      throw Object.assign(new Error(result?.error || 'Could not connect to the admin service. Please try again.'), { status: response.status });
    }
    if (!result || typeof result !== 'object') throw new Error('The API returned an unexpected response. Check the API URL and tunnel configuration.');
    return result;
  }, []);
  useEffect(() => {
    document.title = 'Wedding memories · Admin';
    const controller = new AbortController();
    request('/session', { signal: controller.signal }).then(setUser).catch(error => { if (error.name !== 'AbortError' && error.status !== 401) setLoginError(error.message); }).finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [request]);
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    request('/uploaders', { signal: controller.signal }).then(result => setUploaders(result.items)).catch(error => { if (error.name !== 'AbortError' && error.status !== 401) setError(error.message); });
    return () => controller.abort();
  }, [user, refresh, request]);
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setLoading(true); setError('');
    Promise.all([
      request(`/summary?${queryString(filters, 1, 24)}`, { signal: controller.signal }),
      request(`/leaderboard?${queryString(filters, rankPage, 10)}`, { signal: controller.signal }),
      request(`/media?${queryString(filters, mediaPage, 24)}`, { signal: controller.signal }),
    ]).then(([summary, leaderboard, media]) => setDashboard({ summary, leaderboard, media })).catch(error => { if (error.name !== 'AbortError' && error.status !== 401) setError(error.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [user, filters, rankPage, mediaPage, refresh, request]);
  async function login(event) {
    event.preventDefault(); if (loggingIn) return;
    setLoggingIn(true); setLoginError('');
    try {
      await request('/login', { method: 'POST', body: JSON.stringify({ username, password }) });
      let session;
      try { session = await request('/session'); }
      catch (error) {
        if (error.status === 401) throw new Error('Your password was accepted, but the browser could not keep the session. Use the same website origin for /api, then try again.');
        throw error;
      }
      setUser(session); setPassword('');
    }
    catch (error) { setLoginError(error.message); setPassword(''); }
    finally { setLoggingIn(false); }
  }
  async function logout() {
    try { await request('/logout', { method: 'POST' }); setUser(null); setDashboard(null); setUploaders([]); setDraft(emptyFilters); setFilters(emptyFilters); setMediaPage(1); setRankPage(1); }
    catch (error) { setError(error.message); }
  }
  function apply(next) { setDraft(next); setFilters({ ...next }); setMediaPage(1); setRankPage(1); }
  const summary = dashboard?.summary;
  const ranks = dashboard?.leaderboard;
  const media = dashboard?.media;
  if (checking) return <div className="admin-loading" role="status">Opening your memory collection…</div>;
  if (!user) return <main className="admin-login-page"><a href="/" className="admin-back-link">Back to the wedding</a><section className="admin-login-card"><span className="admin-login-ornament" aria-hidden="true">✧</span><p className="eyebrow">For the couple & their trusted people</p><h1>Every moment,<br/><i>beautifully collected.</i></h1><p>Log in to explore your guests’ memories, see who shared the most, and download the moments you love.</p><form onSubmit={login}><label htmlFor="admin-username">Username</label><input id="admin-username" autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} required maxLength={100} disabled={loggingIn}/><label htmlFor="admin-password">Password</label><input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required maxLength={256} disabled={loggingIn}/>{loginError && <p className="admin-error" role="alert">{loginError}</p>}<button className="button wine" disabled={loggingIn}>{loggingIn ? 'Logging in…' : 'Open our memories'}</button></form><small>Private access. Guest uploads stay in your private storage.</small></section></main>;
  return <div className="admin-shell"><header className="admin-header"><a href="/" className="admin-brand">Our collected memories <span>WALIMA · ADMIN</span></a><div><span>{user.username}</span><a href="/">Wedding website</a><button onClick={logout}>Log out</button></div></header><main className="admin-main"><div className="admin-page-heading"><div><p className="eyebrow">A celebration, seen by everyone</p><h1>The memory collection</h1><p>All your guests’ photos and videos, together in one place.</p></div><button className="button outline" disabled={loading} onClick={() => setRefresh(value => value + 1)}>{loading ? 'Refreshing…' : 'Refresh collection'}</button></div>
    <div className="admin-stats" aria-label="Collection totals">{[['Memories shared', summary?.files], ['Photos', summary?.photos], ['Videos', summary?.videos], ['Uploaders', summary?.uploaders]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value ?? '—'}</strong></div>)}</div>
    <form className="admin-filters" onSubmit={event => { event.preventDefault(); apply(draft); }}><div><label htmlFor="filter-uploader">Uploaded by</label><select id="filter-uploader" value={draft.uploader} onChange={event => setDraft(value => ({ ...value, uploader: event.target.value }))}><option value="">All uploaders</option>{uploaders.map(guest => <option key={guest.id} value={guest.id}>{guest.name}{guest.relation ? ` · ${guest.relation}` : ''} · {guest.id.slice(0, 6)}</option>)}</select></div><div><label htmlFor="filter-from">From date (IST)</label><input id="filter-from" type="date" value={draft.from} max={draft.to || undefined} onChange={event => setDraft(value => ({ ...value, from: event.target.value }))}/></div><div><label htmlFor="filter-to">To date (IST)</label><input id="filter-to" type="date" value={draft.to} min={draft.from || undefined} onChange={event => setDraft(value => ({ ...value, to: event.target.value }))}/></div><button className="button wine" disabled={loading}>Apply filters</button><button className="admin-clear" type="button" onClick={() => apply(emptyFilters)}>Clear</button></form>
    {error && <p className="admin-error" role="alert">{error}</p>}<p className="admin-filter-note" role="status">{loading ? 'Loading collection…' : `${media?.total ?? 0} matching files · ${summary ? bytesLabel(summary.bytes) : '—'} · Only completed uploads are counted.`}</p>
    <div className="admin-content-layout"><section className="admin-leaderboard" aria-labelledby="leaderboard-heading"><p className="eyebrow">The memory makers</p><h2 id="leaderboard-heading">Sharing the love</h2><p>Who captured the most moments?</p><ol start={(rankPage - 1) * 10 + 1}>{ranks?.items.map((guest, index) => <li key={guest.id}><span className="admin-rank">{(rankPage - 1) * 10 + index + 1}</span><div><strong>{guest.name}</strong><p>{guest.relation || 'Guest'} · {guest.id.slice(0, 6)}</p><small>{guest.photos} photos · {guest.videos} videos</small><button onClick={() => apply({ ...filters, uploader: guest.id })}>View memories</button></div><b>{guest.files}<small>files</small></b></li>)}</ol>{ranks?.total === 0 && <p className="admin-empty">No uploads match these filters yet.</p>}<div className="admin-pagination"><button disabled={loading || rankPage <= 1} onClick={() => setRankPage(page => page - 1)}>Previous</button><span>{rankPage} / {Math.max(1, Math.ceil((ranks?.total || 0) / 10))}</span><button disabled={loading || rankPage * 10 >= (ranks?.total || 0)} onClick={() => setRankPage(page => page + 1)}>Next</button></div><small className="admin-leaderboard-note">Counts follow your filters. Each saved guest introduction is shown separately.</small></section>
    <section className="admin-gallery" aria-labelledby="gallery-heading" aria-busy={loading}><div className="admin-gallery-heading"><h2 id="gallery-heading">Captured with love</h2><span>{media?.total ?? 0} memories</span></div><div className="admin-media-grid">{media?.items.map(item => <MediaCard key={item.id} media={item}/>)}</div>{media?.total === 0 && <div className="admin-empty"><span aria-hidden="true">✧</span><h3>No memories here yet</h3><p>Try another uploader or date range.</p></div>}<div className="admin-pagination"><button disabled={loading || mediaPage <= 1} onClick={() => setMediaPage(page => page - 1)}>Previous</button><span>Page {mediaPage} of {Math.max(1, Math.ceil((media?.total || 0) / 24))}</span><button disabled={loading || mediaPage * 24 >= (media?.total || 0)} onClick={() => setMediaPage(page => page + 1)}>Next</button></div></section></div>
  </main><footer className="admin-footer">A private collection of a beautiful beginning.</footer></div>;
}
