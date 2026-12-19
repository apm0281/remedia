/* Re-media: stores encrypted letters for share links.
   Binding needed: an R2 bucket bound as CARTAS.
   The browser encrypts each letter before upload; this worker never sees the key.
   Expiry: set a lifecycle rule on the bucket ("delete objects after 30 days"). */
const ORIGINS = ['https://givemedia.art', 'https://www.givemedia.art'];
const MAX = 60 * 1024 * 1024; // 60 MB

function cors(req) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

export default {
  async fetch(req, env) {
    const h = cors(req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const m = new URL(req.url).pathname.match(/^\/l\/([0-9a-f]{32})$/);
    if (!m) return new Response('not found', { status: 404, headers: h });
    const key = m[1];

    if (req.method === 'GET') {
      const obj = await env.CARTAS.get(key);
      if (!obj) return new Response('gone', { status: 404, headers: h });
      return new Response(obj.body, { headers: { ...h, 'Content-Type': 'application/octet-stream', 'Content-Length': String(obj.size), 'Cache-Control': 'private, max-age=3600' } });
    }

    if (req.method === 'PUT') {
      if (!ORIGINS.includes(req.headers.get('Origin') || '')) return new Response('forbidden', { status: 403, headers: h });
      const len = Number(req.headers.get('Content-Length') || 0);
      if (!len || len > MAX) return new Response('too large', { status: 413, headers: h });
      if (await env.CARTAS.head(key)) return new Response('exists', { status: 409, headers: h });
      const body = await req.arrayBuffer();
      if (body.byteLength > MAX || new Uint8Array(body, 0, 1)[0] !== 1) return new Response('bad', { status: 400, headers: h });
      await env.CARTAS.put(key, body, { customMetadata: { created: new Date().toISOString() } });
      return new Response(null, { status: 201, headers: h });
    }

    return new Response('method not allowed', { status: 405, headers: h });
  }
};
