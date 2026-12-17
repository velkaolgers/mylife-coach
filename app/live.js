/* Deep Rest — live connection (Supabase sign-in + data, Cloudflare audio gatekeeper).
   Loaded before app.js. Exposes window.Live. Public values only: no secrets here. */
(function () {
  'use strict';
  const CONFIG = {
    supabaseUrl: 'https://wazfmogvgxbwwjixmohw.supabase.co',
    supabaseKey: 'sb_publishable_6aCZmhhInB5cvlJBZcrFQQ_CyA-o1BU', // publishable (public) key
    audioBase: 'https://deep-rest-audio.velkaolgers.workers.dev',
    programme: 'deep-rest'
  };
  const OUTBOX = 'deeprest-outbox-v1';

  if (!window.supabase || !window.supabase.createClient) { window.Live = null; return; }
  const sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
  });

  let session = null;

  function readOutbox() { try { return JSON.parse(localStorage.getItem(OUTBOX)) || []; } catch (e) { return []; } }
  function writeOutbox(q) { try { localStorage.setItem(OUTBOX, JSON.stringify(q)); } catch (e) {} }

  async function roundId(roundNo) {
    const uid = session.user.id;
    let { data } = await sb.from('rounds').select('id').eq('programme_id', CONFIG.programme).eq('round_no', roundNo).maybeSingle();
    if (data) return data.id;
    const ins = await sb.from('rounds').insert({ user_id: uid, programme_id: CONFIG.programme, round_no: roundNo }).select('id').single();
    if (ins.error) {
      // created meanwhile on another device
      const again = await sb.from('rounds').select('id').eq('programme_id', CONFIG.programme).eq('round_no', roundNo).maybeSingle();
      if (again.data) return again.data.id;
      throw ins.error;
    }
    return ins.data.id;
  }

  async function apply(op) {
    const uid = session.user.id;
    switch (op.type) {
      case 'round': await roundId(op.round); return;
      case 'night': {
        const rid = await roundId(op.round);
        const r = await sb.from('nights').upsert(
          { user_id: uid, round_id: rid, night_no: op.n, night_date: op.date, session_id: op.session, sound: op.sound || null },
          { onConflict: 'round_id,night_no', ignoreDuplicates: true });
        if (r.error && !/duplicate|conflict/i.test(r.error.message)) throw r.error;
        return;
      }
      case 'sleep': {
        const rid = await roundId(op.round);
        const n = await sb.from('nights').select('id').eq('round_id', rid).eq('night_no', op.n).maybeSingle();
        if (!n.data) return; // the night itself is still on its way
        const r = await sb.from('sleep_notes').upsert({ night_id: n.data.id, user_id: uid, rating: op.rating }, { onConflict: 'night_id' });
        if (r.error) throw r.error;
        return;
      }
      case 'delete-sleep': {
        const r = await sb.from('sleep_notes').delete().eq('user_id', uid);
        if (r.error) throw r.error;
        return;
      }
      case 'settings': {
        const row = Object.assign({ user_id: uid, updated_at: new Date().toISOString() }, op.values);
        const r = await sb.from('user_settings').upsert(row, { onConflict: 'user_id' });
        if (r.error) throw r.error;
        return;
      }
      case 'agree': {
        const r = await sb.from('agreements').upsert({ user_id: uid, terms_version: op.version, agreed_at: op.at },
          { onConflict: 'user_id,terms_version', ignoreDuplicates: true });
        if (r.error && !/duplicate|conflict/i.test(r.error.message)) throw r.error;
        return;
      }
      case 'review': {
        const r = await sb.from('reviews').insert({ user_id: uid, programme_id: CONFIG.programme, body: op.body, first_name: op.name || null, may_quote: !!op.quote });
        if (r.error) throw r.error;
        return;
      }
    }
  }

  let flushing = false;
  async function flush() {
    if (flushing || !session || !navigator.onLine) return;
    flushing = true;
    try {
      let q = readOutbox();
      while (q.length) {
        try { await apply(q[0]); }
        catch (e) { console.warn('[DeepRest] sync paused:', e.message || e); break; }
        q.shift(); writeOutbox(q);
      }
    } finally { flushing = false; }
  }
  window.addEventListener('online', flush);

  window.Live = {
    config: CONFIG,
    async init() {
      const { data } = await sb.auth.getSession();
      session = data.session;
      // tidy the address bar after the sign-in link (?code=…)
      if (/[?&](code|error)=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
      sb.auth.onAuthStateChange((_ev, s) => { session = s; });
      return session ? { email: session.user.email, id: session.user.id } : null;
    },
    async sendLink(email) {
      const { error } = await sb.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname }
      });
      return error ? (error.message || 'error') : null;
    },
    // Sign in with the 6-digit code from the email (works inside a Home Screen app too)
    async verifyCode(email, code) {
      const { data, error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' });
      if (error) return { error: error.message || 'error' };
      session = data.session;
      return { user: { email: session.user.email, id: session.user.id } };
    },
    async signOut() { await sb.auth.signOut(); session = null; writeOutbox([]); },
    async token() {
      const { data } = await sb.auth.getSession(); // refreshes when close to expiry
      session = data.session;
      return session ? session.access_token : null;
    },
    audioUrl(sessionId, sound, token) {
      return `${CONFIG.audioBase}/${CONFIG.programme}/${sessionId}-${sound}.m4a?t=${encodeURIComponent(token)}`;
    },
    queue(op) { const q = readOutbox(); q.push(op); writeOutbox(q); flush(); },
    flush,
    // Everything the app shows, from the server
    async loadAll() {
      await flush();
      const [ent, settings, agreements, rounds] = await Promise.all([
        sb.from('entitlements').select('programme_id,promo_code,promo_expires_at').is('revoked_at', null),
        sb.from('user_settings').select('*').maybeSingle(),
        sb.from('agreements').select('terms_version,agreed_at'),
        sb.from('rounds').select('id,round_no,started_at,nights(id,night_no,night_date,session_id,sound,sleep_notes(rating))')
          .eq('programme_id', CONFIG.programme).order('round_no')
      ]);
      for (const r of [ent, settings, agreements, rounds]) if (r.error) throw r.error;
      return { entitlements: ent.data, settings: settings.data, agreements: agreements.data, rounds: rounds.data };
    }
  };
})();
