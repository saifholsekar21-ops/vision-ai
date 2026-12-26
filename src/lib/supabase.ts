import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key) console.warn('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local');
export const supabase = createClient(url || 'https://ogsycdprtelbkdklrrsh.supabase.co', key || 'missing-publishable-key', { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
