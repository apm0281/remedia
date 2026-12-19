/* Re-media: stores encrypted letters for share links.
   Binding needed: an R2 bucket bound as CARTAS.
   The browser encrypts each letter before upload; this worker never sees the key.
   Expiry: set a lifecycle rule on the bucket ("delete objects after 30 days").
   Small letters arrive in one PUT; big ones in 50 MB parts (R2 multipart upload). */
const ORIGINS = ['https://givemedia.art', 'https://www.givemedia.art'];
const SINGLE_MAX = 95 * 1024 * 1024;   // one request (Cloudflare caps a request body at 100 MB)
const PART_MAX = 95 * 1024 * 1024;
const MAX_PARTS = 20;                   // 20 x 50 MB = about 1 GB per letter

function cors(req) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}
const json = (obj, h, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...h, 'Content-Type': 'application/json' } });

export default {
  async fetch(req, env) {
    const h = cors(req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const m = new URL(req.url).pathname.match(/^\/l\/([0-9a-f]{32})(?:\/mpu(?:\/([A-Za-z0-9._~-]+)(?:\/(\d+|complete))?)?)?$/);
    if (!m) return new Response('not found', { status: 404, headers: h });
    const [, key, uploadId, step] = m;
    const isMpu = /\/mpu/.test(new URL(req.url).pathname);

    if (req.method === 'GET' && !isMpu) {
      const obj = await env.CARTAS.get(key);
      if (!obj) return new Response('gone', { status: 404, headers: h });
      return new Response(obj.body, { headers: { ...h, 'Content-Type': 'application/octet-stream', 'Content-Length': String(obj.size), 'Cache-Control': 'private, max-age=3600' } });
    }

    if (!ORIGINS.includes(req.headers.get('Origin') || '')) return new Response('forbidden', { status: 403, headers: h });
    const len = Number(req.headers.get('Content-Length') || 0);

    // one-shot upload
    if (req.method === 'PUT' && !isMpu) {
      if (!len || len > SINGLE_MAX) return new Response('too large', { status: 413, headers: h });
      if (await env.CARTAS.head(key)) return new Response('exists', { status: 409, headers: h });
      await env.CARTAS.put(key, req.body, { customMetadata: { created: new Date().toISOString() } });
      return new Response(null, { status: 201, headers: h });
    }

    // multipart: start
    if (req.method === 'POST' && isMpu && !uploadId) {
      if (await env.CARTAS.head(key)) return new Response('exists', { status: 409, headers: h });
      const up = await env.CARTAS.createMultipartUpload(key, { customMetadata: { created: new Date().toISOString() } });
      return json({ uploadId: up.uploadId }, h, 201);
    }
    // multipart: one part
    if (req.method === 'PUT' && uploadId && step && step !== 'complete') {
      const n = Number(step);
      if (n < 1 || n > MAX_PARTS) return new Response('too many parts', { status: 413, headers: h });
      if (!len || len > PART_MAX) return new Response('too large', { status: 413, headers: h });
      const part = await env.CARTAS.resumeMultipartUpload(key, uploadId).uploadPart(n, req.body);
      return json({ partNumber: part.partNumber, etag: part.etag }, h);
    }
    // multipart: finish
    if (req.method === 'POST' && uploadId && step === 'complete') {
      const { parts } = await req.json();
      if (!Array.isArray(parts) || !parts.length || parts.length > MAX_PARTS) return new Response('bad', { status: 400, headers: h });
      await env.CARTAS.resumeMultipartUpload(key, uploadId).complete(parts);
      return new Response(null, { status: 201, headers: h });
    }

    return new Response('method not allowed', { status: 405, headers: h });
  }
};
