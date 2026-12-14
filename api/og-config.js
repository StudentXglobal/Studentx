// api/og-config.js
// Shared brand constants + content fetchers used by both api/og.js (the image
// generator) and api/share.js (the meta-tag route). Keeping the data layer here
// means the two routes never drift apart.

import { getClient } from "../lib/supabaseAdmin.js";

// ---------- BRAND ----------
const BRAND = {
  name: "StudentX",
  tagline: "Learn. Discover. Achieve.",
  domain: "studentx.app",
  // StudyHub navy + blue gradient palette
  bg: "#02051A",
  bgSecondary: "#0D1442",
  gradA: "#2E38A3",
  gradB: "#4552E6",
  accent: "#4552E6",
  gold: "#F5B642",
  green: "#27C498",
  red: "#FF5C73",
  text: "#FFFFFF",
  textMuted: "#9AA3D2",
};

const COVER_FALLBACKS = [
  "https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=600&q=70",
  "https://images.unsplash.com/photo-1503676262338-8520eee1f9b2?w=600&q=70",
  "https://images.unsplash.com/photo-1513258496099-48168024aec0?w=600&q=70",
];

// ---------- TYPE REGISTRY ----------
// Each entry describes a shareable content type:
//   - label:    human label rendered on the card
//   - accent:   gradient stops for the badge
//   - icon:     single emoji/SVG glyph shown in the corner (kept text-only for Satori)
//   - fetch(id, supabase): returns { title, description, image, author, extra }
const TYPES = {
  video: {
    label: "Watch on StudentX",
    accent: ["#FF315C", "#FF6B8A"],
    icon: "▶",
    fetch: async (id, sb) => {
      const { data, error } = await sb
        .from("videos")
        .select("id, caption, video_url, thumbnail_url, created_at, user_id, profiles(full_name, username, avatar_url)")
        .eq("id", id)
        .single();
      if (error || !data) return null;
      const p = data.profiles || {};
      return {
        title: data.caption ? truncate(data.caption, 110) : "A StudentX video",
        description: p.full_name || p.username ? `by ${p.full_name || "@" + p.username}` : "StudentX",
        image: data.thumbnail_url || null,
        author: p.full_name || (p.username ? "@" + p.username : "StudentX"),
        authorAvatar: p.avatar_url || null,
        extra: "Tap to watch",
      };
    },
  },
  profile: {
    label: "StudentX Profile",
    accent: ["#2E38A3", "#4552E6"],
    icon: "★",
    fetch: async (id, sb) => {
      const { data, error } = await sb
        .from("profiles")
        .select("id, full_name, username, bio, avatar_url, faculty, university")
        .eq("id", id)
        .single();
      if (error || !data) return null;
      return {
        title: data.full_name || (data.username ? "@" + data.username : "StudentX user"),
        description: joinNonEmpty([data.bio, data.faculty, data.university], " · ") || "StudentX member",
        image: data.avatar_url || null,
        author: data.full_name || (data.username ? "@" + data.username : "StudentX"),
        authorAvatar: data.avatar_url || null,
        extra: data.university || "StudentX",
      };
    },
  },
  studyhub: {
    label: "StudyHub Resource",
    accent: ["#2E38A3", "#4552E6"],
    icon: "📖",
    fetch: async (id, sb) => {
      const { data, error } = await sb
        .from("studyhub_resources")
        .select("id, title, description, cover_url, subject, course_code, institution, academic_level, resource_type, uploader_name")
        .eq("id", id)
        .eq("is_published", true)
        .single();
      if (error || !data) return null;
      const meta = joinNonEmpty(
        [data.course_code, data.subject, levelLabel(data.academic_level)],
        " · "
      );
      return {
        title: data.title || "StudyHub material",
        description: meta || data.institution || "StudentX StudyHub",
        image: data.cover_url || null,
        author: data.uploader_name || data.institution || "StudentX",
        authorAvatar: null,
        extra: data.institution || "StudyHub",
      };
    },
  },
  course: {
    label: "StudyHub Course",
    accent: ["#0E7C7B", "#27C498"],
    icon: "🎓",
    fetch: async (id, sb) => {
      const { data, error } = await sb
        .from("courses")
        .select("id, title, description, cover_url, instructor_name, instructor_avatar")
        .eq("id", id)
        .single();
      if (error || !data) return null;
      return {
        title: data.title || "StudyHub course",
        description: data.description ? truncate(data.description, 120) : "StudentX StudyHub",
        image: data.cover_url || null,
        author: data.instructor_name || "StudentX",
        authorAvatar: data.instructor_avatar || null,
        extra: "Course",
      };
    },
  },
  post: {
    label: "StudentX Post",
    accent: ["#2E38A3", "#4552E6"],
    icon: "✦",
    fetch: async (id, sb) => {
      const { data, error } = await sb
        .from("posts")
        .select("id, content, image_url, created_at, user_id, profiles(full_name, username, avatar_url)")
        .eq("id", id)
        .single();
      if (error || !data) return null;
      const p = data.profiles || {};
      return {
        title: data.content ? truncate(data.content, 110) : "A StudentX post",
        description: p.full_name || p.username ? `by ${p.full_name || "@" + p.username}` : "StudentX",
        image: data.image_url || null,
        author: p.full_name || (p.username ? "@" + p.username : "StudentX"),
        authorAvatar: p.avatar_url || null,
        extra: "Tap to view",
      };
    },
  },
  event: {
    label: "StudentX Event",
    accent: ["#A3641E", "#F5B642"],
    icon: "📅",
    fetch: async (id, sb) => {
      const { data, error } = await sb
        .from("events")
        .select("id, title, description, cover_url, location, date")
        .eq("id", id)
        .single();
      if (error || !data) return null;
      return {
        title: data.title || "StudentX event",
        description: joinNonEmpty([data.date, data.location], " · ") || "StudentX",
        image: data.cover_url || null,
        author: "StudentX Events",
        authorAvatar: null,
        extra: data.location || "Event",
      };
    },
  },
};

// ---------- RESOLVER ----------
async function resolveContent(type, id) {
  const t = TYPES[type];
  if (!t) return { error: "Unknown type", status: 400 };
  if (!id) return { error: "Missing id", status: 400 };
  try {
    const sb = getClient();
    const data = await t.fetch(id, sb);
    if (!data) return { error: "Not found", status: 404 };
    return { data, type: t, typeKey: type };
  } catch (e) {
    console.error("resolveContent error:", e);
    return { error: "Lookup failed", status: 500 };
  }
}

// ---------- HELPERS ----------
function truncate(s, n) {
  if (!s) return "";
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
}
function joinNonEmpty(arr, sep) {
  return arr.filter(Boolean).join(sep);
}
function levelLabel(l) {
  if (!l || l === "general") return null;
  const map = { "100": "100 Level", "200": "200 Level", "300": "300 Level", "400": "400 Level", "500": "500 Level", postgraduate: "Postgraduate" };
  return map[l] || l;
}

// Map a content type to the HTML page a human should land on.
function landingPath(type, id) {
  switch (type) {
    case "video": return `/video.html?video=${id}`;
    case "profile": return `/profile.html?id=${id}`;
    case "studyhub": return `/studyhub.html?resource=${id}`;
    case "course": return `/studyhub.html?course=${id}`;
    case "post": return `/home.html?post=${id}`;
    case "event": return `/home.html?event=${id}`;
    default: return `/`;
  }
}

export { BRAND, TYPES, resolveContent, truncate, joinNonEmpty, landingPath, COVER_FALLBACKS };
