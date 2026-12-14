// api/share.js
// GET /api/share?type=video&id=xxx
// Also reachable via the clean rewrite /s/:type/:id
//
// Returns a tiny HTML page stuffed with Open Graph + Twitter Card meta tags
// derived from live Supabase data. Crawlers (WhatsApp, Facebook, X, LinkedIn,
// Telegram, iMessage) read the meta tags; human visitors are redirected to the
// real in-app page by a <meta http-equiv="refresh"> + JS fallback.

import { BRAND, resolveContent, landingPath } from "./og-config.js";

const CACHE = "public, max-age=3600, s-maxage=600, stale-while-revalidate=86400";

export default async function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  const type = (url.searchParams.get("type") || "").toLowerCase();
  const id = url.searchParams.get("id") || "";

  const origin = `https://${BRAND.domain}`;
  const ogImageUrl = `${origin}/api/og?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}`;
  const landingUrl = `${origin}${landingPath(type, id)}`;

  const resolved = await resolveContent(type, id);
  const isError = !!resolved.error;
  const data = resolved.data || null;
  const typeMeta = resolved.type || { label: "StudentX" };

  const title = isError
    ? "StudentX"
    : (data && data.title) || "StudentX";
  const description = isError
    ? BRAND.tagline
    : (data && data.description) || BRAND.tagline;
  const author = (data && data.author) || "StudentX";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — ${esc(BRAND.name)}</title>

<!-- ===================== OPEN GRAPH ===================== -->
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(BRAND.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(landingUrl)}">
<meta property="og:image" content="${esc(ogImageUrl)}">
<meta property="og:image:alt" content="${esc(title)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:type" content="image/png">

<!-- ===================== TWITTER ===================== -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ogImageUrl)}">
<meta name="twitter:image:alt" content="${esc(title)}">
<meta name="twitter:site" content="@studentx">

<!-- ===================== ADDITIONAL ===================== -->
<meta name="author" content="${esc(author)}">
<meta name="theme-color" content="#02051A">
<link rel="icon" href="${origin}/favicon.ico">

<!-- human redirect: instant meta-refresh + JS + anchor fallback -->
<meta http-equiv="refresh" content="0; url=${esc(landingUrl)}">
</head>
<body style="margin:0;background:#02051A;color:#fff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px">
<div>
  <div style="font-size:22px;font-weight:700;margin-bottom:8px">${esc(title)}</div>
  <div style="color:#9AA3D2;font-size:14px;margin-bottom:20px">${esc(description)}</div>
  <a href="${esc(landingUrl)}" style="display:inline-block;background:linear-gradient(135deg,#2E38A3,#4552E6);color:#fff;padding:13px 28px;border-radius:12px;font-weight:700;text-decoration:none">Open in StudentX</a>
  <div style="color:#6B73A6;font-size:12px;margin-top:24px">Redirecting…</div>
</div>
<script>try{window.location.replace(${JSON.stringify(landingUrl)});}catch(e){}</script>
</body>
</html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", CACHE);
  return res.status(200).send(html);
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
