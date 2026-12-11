import React, { useEffect, useState } from 'react';
import { apiUrl } from './api.js';
import './leaderboard.css';

export default function PublicLeaderboard() {
  const [copy, setCopy] = useState({});
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    document.title = 'Our memory makers · Public leaderboard';
    const controller = new AbortController();
    fetch(`${import.meta.env.BASE_URL}wedding.config.json`, { signal: controller.signal }).then(response => response.ok ? response.json() : null).then(config => { if (config && !controller.signal.aborted) { setCopy(config.publicLeaderboard || {}); Object.entries(config.theme || {}).forEach(([key, value]) => document.documentElement.style.setProperty(`--${key}`, value)); } }).catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(''); setResult(null);
    fetch(apiUrl(`/api/leaderboard?page=${page}&limit=10`), { signal: controller.signal }).then(async response => {
      const data = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(data?.items) || !Number.isInteger(data.total)) throw new Error(data?.error || 'We could not load the leaderboard. Please try again.');
      if (!controller.signal.aborted) setResult(data);
    }).catch(error => { if (error.name !== 'AbortError') setError(error.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, refresh]);
  const pages = Math.max(1, Math.ceil((result?.total || 0) / 10));
  return <main className="public-leaderboard-page"><a className="leaderboard-back" href="/#memories">{copy.backLabel || 'Back to sharing memories'}</a><section className="public-leaderboard-card" aria-labelledby="public-leaderboard-title"><span className="leaderboard-ornament" aria-hidden="true">✧</span><p className="eyebrow">{copy.eyebrow || 'Our memory makers'}</p><h1 id="public-leaderboard-title">{copy.title || 'Every memory counts'}</h1><p className="leaderboard-subtitle">{copy.subtitle || 'A little thank-you to everyone capturing our beautiful beginning.'}</p>
    {error && <p className="leaderboard-error" role="alert">{error}</p>}
    <div className="leaderboard-table-wrap" aria-busy={loading}><table className="public-leaderboard-table"><thead><tr><th scope="col">{copy.nameLabel || 'Shared by'}</th><th scope="col">{copy.countLabel || 'Files uploaded'}</th></tr></thead><tbody>{result?.items.map((guest, index) => <tr key={`${page}-${index}`}><td>{guest.name}</td><td>{guest.files}</td></tr>)}</tbody></table>{loading && <p className="leaderboard-status" role="status">{copy.loadingLabel || 'Gathering your shared moments…'}</p>}{!loading && !error && result?.items.length === 0 && <p className="leaderboard-status">{copy.emptyLabel || 'The first shared memory could be yours.'}</p>}</div>
    <div className="public-leaderboard-pagination"><button disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><span aria-live="polite">Page {page}{result ? ` of ${pages}` : ''}</span><button disabled={loading || !result || page >= pages} onClick={() => setPage(value => value + 1)}>Next</button></div>
    <button className="leaderboard-refresh" disabled={loading} onClick={() => setRefresh(value => value + 1)}>{copy.refreshLabel || 'Refresh leaderboard'}</button><p className="leaderboard-note">{copy.note || 'Completed uploads only. Your photos, videos and relation remain private.'}</p><a className="button wine" href="/#memories">{copy.uploadLabel || 'Share your moments'}</a>
  </section></main>;
}
