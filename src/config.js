// Fill these in after creating the Supabase project (Project Settings, API). The anon key is meant to be public:
// what it can do is limited by the row level security rules in supabase/schema.sql. Never put the service_role key here.
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';
export const ONLINE_ENABLED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
