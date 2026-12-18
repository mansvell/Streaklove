import { randomBytes } from 'node:crypto';
import { supabaseStore } from '../lib/supabase.js';

// Reject broken production builds before the public alias moves. No test accounts or writes.
if (process.env.VERCEL_ENV === 'production' && process.env.STREAKLOVE_STORAGE !== 'maintenance') {
  if (process.env.STREAKLOVE_STORAGE !== 'supabase') throw new Error('Production storage unset');
  const db = supabaseStore();
  try {
    await db.checkBucket();
    const { db: state } = await db.read(randomBytes(32).toString('hex'));
    if (!Array.isArray(state.users) || !Array.isArray(state.pairs) ||
        state.users.length || state.pairs.length || !state.keys?.privateKey || !state.keys.publicKey)
      throw new Error('Invalid state');
    console.log('StreakLove: private bucket and scoped database read OK');
  } catch (e) {
    throw new Error('StreakLove storage unavailable: ' + (e.code || 'preflight'));
  }
}
