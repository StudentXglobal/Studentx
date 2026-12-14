// lib/supabaseAdmin.js
// Server-side Supabase client used by the OG + share serverless functions.
// Runs ONLY on Vercel (Node). Reads credentials from environment variables.
// NEVER import this from a client <script> — it belongs in /api only.
//
// Required env vars (set in Vercel Project Settings → Environment Variables):
//   SUPABASE_URL            e.g. https://acragelglvdnqhvbjcgx.supabase.co
//   SUPABASE_ANON_KEY       publishable anon key (safe to use server-side too)
//   SUPABASE_SERVICE_ROLE   OPTIONAL — only needed if RLS blocks the anon key
//                           for the public reads these functions do. If set,
//                           it bypasses RLS so preview fetches never fail.
//
// The OG/share functions only READ public rows, so the anon key is usually
// enough; service role is an opt-in escape hatch.

import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  "https://acragelglvdnqhvbjcgx.supabase.co";

const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE || null;
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "sb_publishable_O2kgvCZ8CxPKghH7MJn7nw_R-l61YuH";

// Cache a single client per cold start.
let _client = null;
function getClient() {
  if (_client) return _client;
  const key = SERVICE_ROLE || ANON_KEY;
  _client = createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _client;
}

export { getClient, SUPABASE_URL };
