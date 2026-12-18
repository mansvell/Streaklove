import { createClient } from 'npm:@supabase/supabase-js@2.120.1';
import { endpoint } from './backend.js';

// The private signing key lives only on Vercel. The Supabase server key stays here.
const verificationKey = 'TlPzqnMBFIfbiVbH4QBeOVH4v1xGDJrCrwG3AdDEvMc';
const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default ||
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const client = createClient(Deno.env.get('SUPABASE_URL')!, secret, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});
Deno.serve(endpoint(client, verificationKey));
