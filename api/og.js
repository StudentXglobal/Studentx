// api/og.js
// Dynamic Open Graph image generator.
// GET /api/og?type=video&id=xxx  ->  1200x630 PNG
// Also reachable via the clean rewrite /og/:type/:id
//
// Uses @vercel/og (Satori) to render a branded card from live Supabase data.
// Falls back to a branded default card when the row is missing or fetch fails,
// so a preview ALWAYS renders — a broken og:image kills CTR more than a generic one.
//
// The element-tree builder lives in ./og-card.js (no runtime deps) so the same
// card can be rendered by @vercel/og on Vercel AND by satori+sharp in local tests.

import { ImageResponse } from "@vercel/og";
import { BRAND, resolveContent, COVER_FALLBACKS } from "./og-config.js";
import { buildCard } from "./og-card.js";

const CACHE = "public, max-age=3600, s-maxage=600, stale-while-revalidate=86400";

export default async function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  const type = (url.searchParams.get("type") || "").toLowerCase();
  const id = url.searchParams.get("id") || "";

  // No type/id → render the default branded card (used by static pages
  // like index.html that just need a generic StudentX preview image).
  if (!type || !id) {
    const typeMeta = {
      label: BRAND.tagline,
      accent: [BRAND.gradA, BRAND.gradB],
      icon: "✦",
    };
    const data = {
      title: "StudentX — The Global Student Network",
      description: "Where students connect and grow.",
      author: BRAND.name,
      extra: BRAND.domain,
      image: null,
    };
    const cover = pickFallback("default", "home");
    const card = buildCard({ data, typeMeta, isError: false, cover });
    return sendImage(res, card);
  }

  const resolved = await resolveContent(type, id);

  const isError = !!resolved.error;
  const data = resolved.data || null;
  const typeMeta = resolved.type || {
    label: "StudentX",
    accent: [BRAND.gradA, BRAND.gradB],
    icon: "✦",
  };

  const cover = (data && data.image) || pickFallback(type, id);
  const card = buildCard({ data, typeMeta, isError, cover });
  return sendImage(res, card);
}

async function sendImage(res, card) {
  try {
    const image = new ImageResponse(card, { width: 1200, height: 630 });
    const arrayBuffer = await image.arrayBuffer();
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", CACHE);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(Buffer.from(arrayBuffer));
  } catch (e) {
    console.error("OG render error:", e);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "image/png");
    res.status(500);
    return res.send(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64"));
  }
}

function pickFallback(type, id) {
  let h = 0;
  const s = `${type}:${id}`;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return COVER_FALLBACKS[h % COVER_FALLBACKS.length];
}
