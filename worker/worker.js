// Rana's Corner Gallery — tiny proxy so anyone using the gallery can save without typing a key.
// The GitHub key lives only in this Worker as the secret GH_TOKEN (never in the website files).
// It only allows the exact GitHub calls the gallery needs, only on this one repository.
const OWNER = 'clauderooya-max';
const REPO = 'ranas-corner-gallery';
const BRANCH = 'main';
const ORIGINS = ['https://clauderooya-max.github.io', 'http://localhost:8765'];

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (!ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403, headers: cors });
    if (!env.GH_TOKEN) return new Response(JSON.stringify({ message: 'Server key missing' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });

    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, '') || '/';
    const sha = '[0-9a-f]{40}';
    const allowed =
      (req.method === 'GET' && (p === '/' || p === '/contents/data.json' ||
        new RegExp(`^/git/(ref/heads/${BRANCH}|commits/${sha}|trees/${sha})$`).test(p))) ||
      (req.method === 'POST' && /^\/git\/(blobs|trees|commits)$/.test(p)) ||
      (req.method === 'PATCH' && p === `/git/refs/heads/${BRANCH}`);
    if (!allowed) return new Response(JSON.stringify({ message: 'Not allowed' }), { status: 403, headers: { ...cors, 'Content-Type': 'application/json' } });

    let body;
    if (req.method !== 'GET') {
      if (req.method === 'PATCH') {
        const j = await req.json();
        body = JSON.stringify({ sha: j.sha, force: false }); // never allow force-push
      } else {
        body = await req.arrayBuffer();
      }
    }
    const target = `https://api.github.com/repos/${OWNER}/${REPO}${p === '/' ? '' : p}${url.search}`;
    const r = await fetch(target, {
      method: req.method,
      headers: {
        Authorization: 'Bearer ' + env.GH_TOKEN,
        Accept: req.headers.get('Accept') || 'application/vnd.github+json',
        'User-Agent': 'ranas-corner-gallery',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
    });
    const h = new Headers(cors);
    h.set('Content-Type', r.headers.get('Content-Type') || 'application/json');
    h.set('Cache-Control', 'no-store');
    return new Response(r.body, { status: r.status, headers: h });
  },
};
