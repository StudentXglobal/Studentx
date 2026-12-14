const SUPABASE_URL = "https://acragelglvdnqhvbjcgx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_O2kgvCZ8CxPKghH7MJn7nw_R-l61YuH";

const { createClient } = supabase;

const supabaseClient = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

// Share the existing client with pages such as StudyHub.
window.STUDENTX_SUPABASE = supabaseClient;
