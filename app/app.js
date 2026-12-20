/* Deep Rest listening app — clickable prototype.
   Everything is stored on this device (localStorage + Cache Storage). In the live version,
   sign-in, progress, check-ins and reviews move to Supabase and audio to Cloudflare R2;
   the data shape below already follows the planned programmes / entitlements model. */
(function () {
  'use strict';

  // ---------- Content (one app, many programmes) ----------
  const PROGRAMMES = {
    'deep-rest': {
      id: 'deep-rest',
      title: 'From Racing Mind to Deep Sleep',
      nights: 21,
      sessions: {
        'mental-reset': {
          title: 'Mental Reset', evening: 'The day keeps replaying',
          line: 'let the day settle, and let yourself rest.', voiceLen: 195
        },
        'natural-sleep-reset': {
          title: 'Natural Sleep Reset', evening: 'My thoughts keep jumping ahead',
          line: 'let tomorrow wait until morning.', voiceLen: 195
        },
        'audio-3': {
          title: 'Deep Rest', evening: 'My body still feels switched on',
          line: 'let your body soften into deep rest.', voiceLen: 195
        },
        'bonus-3am': {
          title: 'Back to sleep at 3 a.m.', evening: 'Woke up in the night?', bonus: true,
          line: 'a short audio for waking in the night.', voiceLen: 195
        }
      },
      choices: ['mental-reset', 'natural-sleep-reset', 'audio-3'],
      // 20 Dec: approved by Velka after the expert-language panel review: one encouraging line per night listened (index = nights listened)
      encourage: [
        'Your first evening is waiting for you, and every evening you listen will appear here, one by one.',
        'One evening of rest has already given your mind a taste of letting go, and tonight you can simply do it again.',
        'Two evenings in, my voice may already feel familiar, and your body may find its own calm breathing a little sooner.',
        'Every evening you listen is a small step, and small steps, taken night after night, are how an easier way of falling asleep quietly settles in.',
        'Every time you press play, you remind your mind that the end of the day is a safe place to rest.',
        'Like a path through the grass, the way to sleep becomes easier the more often you walk it.',
        'You were born knowing how to sleep deeply and naturally, and each evening you listen invites that back, step by step.',
        'One week of quiet evenings, and you may already be outgrowing the old habit of carrying the day into bed.',
        'The real change often shows itself in small things first: a softer evening, a quicker drift, a calmer morning.',
        'You are teaching your body a rhythm it has always known, one gentle evening at a time.',
        'You have given yourself ten evenings of rest, and that kind of care often shows in calmer evenings and easier mornings.',
        'Like water slowly shaping a stone, the gentle repetition does its work for your sleep while you simply listen.',
        'Notice what has changed since your first night, however small, and let it count.',
        'Your mind is learning that it may put the day down when the light goes out.',
        'Two weeks of quiet evenings, and this new way of resting is becoming more and more your own.',
        'Each night you listen adds a little more ease to the next one.',
        'Rest is a skill your body has always had, and every evening you listen helps you remember it a little more.',
        'Some nights the mind is quieter, some nights it needs a little longer, and both are part of teaching your mind a calmer way into sleep.',
        'Whatever kind of night it was, every evening you listened still counts, and the next one builds on it.',
        'Two more evenings to go. Notice how familiar the way into sleep has become.',
        'Your next evening is your twenty-first, so let yourself enjoy it, knowing how far you have come.',
        'You have given yourself twenty-one evenings of rest, night after night, and everything you practised stays with you, and the recordings are always here when you want to return, for a single night, a few evenings, or a whole new round.'
      ],
      // DRAFT notes from Velka, shown once when a milestone is reached (wording to approve)
      notes: {
        7: {
          title: 'One week of quiet evenings',
          body: [
            'You\'ve given yourself seven evenings of rest, and that matters more than how each night went.',
            'Some nights the mind is quieter, some nights it needs a little longer. Both are part of it. Keep going; the gentle repetition is where the change happens.'
          ]
        },
        14: {
          title: 'Two weeks',
          body: [
            'By now my voice may feel familiar, and your body may find its own calm breathing more easily.',
            'Maybe you drift off a little sooner, or bedtime starts to feel like something you look forward to. Notice what has changed, however small. Seven more evenings to go.'
          ]
        },
        21: {
          title: 'Twenty-one evenings',
          body: [
            'Thank you for giving yourself this time, night after night. Keep listening whenever you like, or start a new round.',
            'If these evenings helped you, would you share a few words? It helps others find their way to rest.'
          ],
          review: true
        }
      }
    }
  };
  const PROG = PROGRAMMES['deep-rest'];

  // Each session comes as three ready-mixed files (reliable when the iPhone screen locks).
  // Music and tones continue after the voice, then slowly lower and fade out.
  const LIVE = window.Live || null;   // null = prototype mode (sample audio, everything on this device)
  // 10 Dec: calm music = Soothing Sleep, bowls = 15-min bowls with birds (Velka's choice, soft level). No frequency or healing claims in the hints.
  const SOUNDS = {
    voice: { label: 'Voice only', hint: 'Just the voice, nothing underneath.' },
    music: { label: 'Calm music', hint: 'Soft, calm music under the voice. It continues after the voice and slowly fades out.' },
    bowls: { label: 'Singing bowls', hint: 'Gentle singing bowls with soft birdsong. They continue after the voice and slowly fade out.' }
  };  // 17 Dec: soft hush removed, "Bowls" renamed "Singing bowls" (Velka)
  // Sessions whose audio is uploaded (live). The others show "arriving soon".
  const AVAILABLE = LIVE ? new Set(['mental-reset', 'natural-sleep-reset', 'audio-3', 'bonus-3am']) : null;
  const isAvailable = id => !AVAILABLE || AVAILABLE.has(id);
  if (LIVE) PROGRAMMES['deep-rest'].sessions['mental-reset'].voiceLen = 791.6;
  if (LIVE) PROGRAMMES['deep-rest'].sessions['natural-sleep-reset'].voiceLen = 930.9;
  if (LIVE) PROGRAMMES['deep-rest'].sessions['audio-3'].voiceLen = 1164.8;
  if (LIVE) PROGRAMMES['deep-rest'].sessions['bonus-3am'].voiceLen = 729.0;
  // Prototype: every session uses the same sample voice.
  const srcFor = (id, sound) => 'audio/sample-' + (sound === 'bowls' || sound === 'hush' ? 'tones' : sound) + '.wav';
  // Live: <session>-<sound>.m4a through the gatekeeper, with the buyer's sign-in token
  async function audioSrc(id, sound) {
    if (!LIVE) return srcFor(id, sound);
    const t = await LIVE.token();
    return t ? LIVE.audioUrl(id, sound, t) : '';
  }
  const cacheKey = u => { const x = new URL(u, location.href); return x.origin + x.pathname; };
  const AUDIO_CACHE = 'deeprest-audio';
  const SLEEP_WORDS = ['Restless', 'Light', 'Okay', 'Good', 'Deep'];

  const AUTO_MARK_AT = 2 / 3;      // of the voice: tick the night once she's past two-thirds
  const NIGHT_ROLLOVER_HOUR = 5;   // listening at 1 a.m. still counts for the evening before
  const LIGHTS_OUT_AFTER = 10000;  // ms without a touch while playing
  const BOOKING_FEE = '€120';
  const BOOKING_URL = 'https://mylife.coach/help/sleep';  // Velka, 17 Dec: buyers go to her website (session + Pay & Book there; the €20 code is entered in Stripe)
  const FREE_CALL_URL = 'https://cal.com/velka-olgers/30min';  // free 30-minute call (Velka, 17 Dec)

  // ---------- Storage ----------
  const KEY = 'deeprest-proto-v1';
  function fresh() {
    return {
      v: 1, email: null, pick: 'mental-reset', sound: 'voice', theme: 'auto', reminder: null,
      entitlements: ['deep-rest'],
      progress: { 'deep-rest': { rounds: [{ started: dayKey(), nights: [] }] } },
      positions: {}, notesSeen: [], checkin: { consent: null }, review: null,
      proto: { morning: false, night: false }, agreed: null,
      code: { value: 'DEEPREST-' + Math.random().toString(36).slice(2, 6).toUpperCase(), until: addDays(new Date(), 30).toISOString() }
    };
  }
  function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    const base = fresh();
    if (!s || s.v !== 1) return base;
    for (const k in base) if (!(k in s)) s[k] = base[k];
    if (!SOUNDS[s.sound]) s.sound = 'voice';
    return s;
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function sync(op) { if (LIVE && S.email) LIVE.queue(op); }
  let booting = !!LIVE;

  // Fill local state from the server (the server is the truth; local is the offline copy)
  function hydrate(d) {
    const own = (d.entitlements || []).find(e => e.programme_id === 'deep-rest');
    S.owns = !!own;
    S.code = own && own.promo_code ? { value: own.promo_code, until: own.promo_expires_at } : null;
    const st = d.settings;
    if (st) {
      if (SOUNDS[st.sound]) S.sound = st.sound;
      S.checkin.consent = st.sleep_notes_consent;
      S.reminder = st.reminder_time ? { time: st.reminder_time.slice(0, 5) } : S.reminder;
    }
    const ag = (d.agreements || []).find(a => a.terms_version === TERMS_VERSION);
    S.agreed = ag ? { version: ag.terms_version, at: ag.agreed_at } : null;
    const rounds = (d.rounds || []).map(r => ({
      started: r.started_at.slice(0, 10),
      nights: (r.nights || []).sort((a, b) => a.night_no - b.night_no).map(n => {
        const sn = Array.isArray(n.sleep_notes) ? n.sleep_notes[0] : n.sleep_notes;
        const x = { n: n.night_no, date: n.night_date, session: n.session_id, sound: n.sound };
        if (sn && sn.rating != null) x.sleep = sn.rating;
        return x;
      })
    }));
    S.progress['deep-rest'].rounds = rounds.length ? rounds : [{ started: dayKey(), nights: [] }];
    save();
  }

  // ---------- Dates ----------
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function dayKey(d) {
    const x = new Date(d || Date.now());
    x.setHours(x.getHours() - NIGHT_ROLLOVER_HOUR);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }
  function niceDate(iso) { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }); }
  const hour = () => new Date().getHours();
  const isNightTime = () => S.proto.night || (hour() >= 1 && hour() < NIGHT_ROLLOVER_HOUR);
  const isMorning = () => S.proto.morning || (hour() >= NIGHT_ROLLOVER_HOUR && hour() < 14);

  // ---------- Progress ----------
  function round() { const r = S.progress['deep-rest'].rounds; return r[r.length - 1]; }
  function roundNo() { return S.progress['deep-rest'].rounds.length; }
  function listened() { return round().nights.length; }
  function listenedToday() { return round().nights.some(n => n.date === dayKey()); }
  function complete() { return listened() >= PROG.nights; }
  function tonightNo() { return Math.min(PROG.nights, listenedToday() ? listened() : listened() + 1); }
  function favourite() {
    const count = {};
    S.progress['deep-rest'].rounds.forEach(r => r.nights.forEach(n => { count[n.session] = (count[n.session] || 0) + 1; }));
    const best = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
    return best ? PROG.sessions[best].title : null;
  }
  function markListened(sessionId) {
    if (listenedToday() || complete() || PROG.sessions[sessionId].bonus) return false;
    const night = { n: listened() + 1, date: dayKey(), session: sessionId, sound: S.sound };
    round().nights.push(night);
    save();
    sync({ type: 'night', round: roundNo(), n: night.n, date: night.date, session: sessionId, sound: S.sound });
    return true;
  }
  // Morning check-in: last night was listened and has no answer yet
  function checkinNight() {
    if (S.checkin.consent === false || !isMorning()) return null;
    const nights = round().nights;
    const last = nights[nights.length - 1];
    if (!last || last.sleep) return null;
    const yesterday = dayKey(addDays(new Date(), -1));
    if (S.proto.morning || last.date === yesterday) return last;
    return null;
  }
  function pendingNote() {
    const marks = Object.keys(PROG.notes).map(Number).filter(m => listened() >= m);
    const m = marks.find(x => !S.notesSeen.includes(roundNo() + '-' + x));
    return m ? m : null;
  }

  // ---------- Helpers ----------
  const app = document.getElementById('app');
  const tabs = document.getElementById('tabs');
  const audio = document.getElementById('audio');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const chev = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const fmt = t => { t = Math.max(0, Math.floor(t || 0)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
  function toast(msg) {
    const old = document.querySelector('.toast'); if (old) old.remove();
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
  }
  function greeting() {
    const h = hour();
    if (S.proto.morning) return 'Good morning';
    if (h >= 17 || h < NIGHT_ROLLOVER_HOUR) return 'Good evening';
    if (h < 12) return 'Good morning';
    return 'Good afternoon';
  }
  // 19 Dec: 'auto' follows the clock (night look 19:00 to 07:00), not the phone setting
  const NIGHT_FROM = 19, NIGHT_UNTIL = 7;
  function themeNow() {
    if (S.theme === 'light' || S.theme === 'dark') return S.theme;
    const h = new Date().getHours();
    return (h >= NIGHT_FROM || h < NIGHT_UNTIL) ? 'dark' : 'light';
  }
  // 20 Dec (Velka): the woman and the man take turns, one evening each. An evening runs from 7 a.m. to 7 a.m., so after midnight it is still the same person.
  function sleeperNow() {
    const d = new Date(Date.now() - 7 * 3600e3);
    const day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
    return day % 2 ? 'man' : 'woman';
  }
  function applyTheme() {
    const t = themeNow();
    document.documentElement.setAttribute('data-theme', t);
    document.documentElement.setAttribute('data-sleeper', sleeperNow());
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.removeAttribute('media'); m.setAttribute('content', t === 'dark' ? '#2b2129' : '#F1F0E8'); });
  }
  setInterval(() => { if (S.theme === 'auto' && document.documentElement.getAttribute('data-theme') !== themeNow()) applyTheme(); }, 60000);
  const canCache = () => 'caches' in window && window.isSecureContext;

  function nightCells(tall) {
    const out = [];
    for (let i = 1; i <= PROG.nights; i++) {
      const done = i <= listened();
      const tonight = !done && i === listened() + 1;
      let tag = '';
      if (tall) tag = done ? '<span class="tag">✓</span>' : (tonight ? '<span class="tag">tonight</span>' : '');
      out.push(`<div class="night${tall ? ' tall' : ''}${done ? ' done' : ''}${tonight ? ' tonight' : ''}" aria-label="Night ${i}${done ? ', listened' : tonight ? ', tonight' : ''}">${i}${tag}</div>`);
    }
    return out;
  }

  // ---------- Cards used on Tonight ----------
  function checkinCard() {
    const night = checkinNight();
    if (!night) return '';
    if (S.checkin.consent === null) {
      return `<div class="card soft">
        <h2 style="font-size:15px">Good morning. How did you sleep?</h2>
        <div style="font-size:13px">Would you like to keep a simple note of how you slept after each night? You'll see how your nights change over the 21 nights. It's optional, and you can switch it off or delete it any time in More.</div>
        <div class="two">
          <button class="button small-btn" data-act="consent-yes">Yes, keep notes</button>
          <button class="button ghost small-btn" data-act="consent-no">No, thank you</button>
        </div>
      </div>`;
    }
    return `<div class="card soft">
      <h2 style="font-size:15px">Good morning. How did you sleep after night ${night.n}?</h2>
      <div class="rate" role="group" aria-label="How did you sleep?">
        ${SLEEP_WORDS.map((w, i) => `<button type="button" data-rate="${i + 1}">${w}</button>`).join('')}
      </div>
      <button class="text-btn" data-act="checkin-skip">Not today</button>
    </div>`;
  }
  function noteCard() {
    const m = pendingNote();
    if (!m) return '';
    const note = PROG.notes[m];
    return `<div class="card feature note">
      <div class="eyebrow" style="font-size:11px">A note from Velka · night ${m}</div>
      <div style="font-size:16px;font-weight:600">${esc(note.title)}</div>
      ${note.body.map(p => `<p>${esc(p)}</p>`).join('')}
      <div class="script" style="color:var(--lime-soft);font-size:20px">Velka</div>
      ${note.review ? `<a class="button" href="#/review" data-note-seen="${m}">Share a few words</a>` : ''}
      <button class="button ghost" style="border-color:rgba(255,255,255,.35);color:#fff" data-note-seen="${m}">Thank you</button>
    </div>`;
  }

  // ---------- Screens ----------
  function screenLogin(sent) {
    if (sent) {
      return `<section class="screen no-tabs">
        <div class="logo"><span role="img" aria-label="mylife.coach"></span></div>
        <div class="spacer"></div>
        <div class="title-block">
          <h1>Check your email</h1>
          <div class="script">we've sent you a link.</div>
        </div>
        ${LIVE ? `<form class="card" data-form="code">
          <label class="field">Type the 6-digit code from the email
            <input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required placeholder="123456" style="letter-spacing:.3em;font-size:22px;text-align:center">
          </label>
          <button class="button" type="submit">Sign in</button>
          <div class="muted small">Or tap the link in the email, on this phone. The code and link work once and expire after an hour.</div>
        </form>` : `<p class="muted">Tap the link in the email to open your guided hypnosis. It works once and expires after an hour.</p>
        <button class="button" data-act="proto-signin">Open the app (prototype only)</button>`}
        <button class="button ghost" data-go="#/login">Use a different email</button>
        <div class="spacer"></div>
      </section>`;
    }
    return `<section class="screen no-tabs">
      <div class="logo"><span role="img" aria-label="mylife.coach"></span></div>
      <div class="spacer"></div>
      <div class="title-block">
        <div class="eyebrow">From Racing Mind to Deep Sleep</div>
        <h1>Welcome</h1>
        <div class="script">your evenings, a little quieter.</div>
      </div>
      <form class="card" data-form="login">
        <label class="field">The email you used to buy
          <input type="email" name="email" autocomplete="email" inputmode="email" required placeholder="you@example.com">
        </label>
        <button class="button" type="submit">Send me a sign-in link</button>
        <div class="muted small">No password needed. Only the email used at purchase can sign in.</div>
      </form>
      <div class="spacer"></div>
      <div class="proto-note">18+ · Listen in bed. Never while driving. Not medical or psychological treatment.</div>
    </section>`;
  }

  let showEveningAtNight = false;
  function screenNightWake() {
    return `<section class="screen">
      <div class="logo"><span role="img" aria-label="mylife.coach"></span></div>
      <div class="spacer"></div>
      <div class="title-block">
        <div class="eyebrow">Woke up in the night?</div>
        <h1>That's okay</h1>
        <div class="script">let's ease you back to sleep.</div>
      </div>
      <p class="muted" style="margin:0">Keep the lights off and the volume soft. A short guided hypnosis to help you drift off again.</p>
      <div class="spacer"></div>
      <a class="button" href="#/play/bonus-3am">Back to sleep</a>
      <button class="button ghost" data-act="show-evening">Show tonight's guided hypnosis</button>
    </section>`;
  }

  function screenTonight() {
    if (isNightTime() && !showEveningAtNight && isAvailable('bonus-3am')) return screenNightWake();
    if (!isAvailable(S.pick)) S.pick = PROG.choices.find(isAvailable) || S.pick;
    if (complete()) {
      return `<section class="screen">
        <div class="logo"><span role="img" aria-label="mylife.coach"></span></div>
        <div class="title-block">
          <div class="eyebrow">21 of 21 nights</div>
          <h1>You did it</h1>
          <div class="script">twenty-one evenings of rest.</div>
        </div>
        ${noteCard()}
        ${checkinCard()}
        <div class="card soft"><div class="grid7">${nightCells().join('')}</div></div>
        <p class="muted" style="margin:0">Keep listening whenever you like. Starting a new round gives you a fresh tracker; your first round stays saved.</p>
        <button class="button" data-act="new-round">Start a new round</button>
        <a class="button ghost" href="#/play/${PROG.choices.includes(S.pick) ? S.pick : PROG.choices[0]}">Listen tonight without a new round</a>
      </section>`;
    }
    const n = tonightNo();
    const done = listenedToday();
    // 20 Dec (Velka): the bonus is a fourth tile in the same style; the play button shows only on the chosen tile
    const choice = PROG.choices.concat('bonus-3am').map(id => {
      const s = PROG.sessions[id];
      const ok = isAvailable(id);
      const sel = S.pick === id && ok;
      // 17 Dec: the chosen evening gets its own play button, so playback starts right there (no scrolling)
      return `<div class="choice-row"><button type="button" class="choice${sel ? ' has-play' : ''}" data-pick="${id}" aria-pressed="${S.pick === id}"${ok ? '' : ' disabled style="opacity:.55"'}>
        <span class="label">${esc(s.evening)}</span><span class="session">${s.bonus ? (ok ? 'Your bonus: ' + esc(s.title) : 'Your bonus is arriving soon') : esc(s.title) + (ok ? '' : ' · arriving soon')}</span></button>${sel ? `<a class="choice-play" href="#/play/${id}" aria-label="Play ${esc(s.title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path transform="translate(-1.3 0)" d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"/></svg></a>` : ''}</div>`;
    }).join('');
    const reminderNudge = done && !S.reminder
      ? `<a class="card soft" href="#/reminder" style="text-decoration:none"><div class="card-row"><span>Remind me tomorrow evening</span>${chev}</div></a>` : '';
    const startHint = listened() === 0 && !done
      ? `<p class="start-hint">Not sure where to begin? Start with <b>Mental Reset</b>.</p>` : '';
    return `<section class="screen tonight-c">
      <div class="hero-photo" aria-hidden="true"></div>
      <div class="logo"><span role="img" aria-label="mylife.coach"></span></div>
      <div class="top-space"></div>
      <div class="title-block">
        <div class="night-big">Night ${n} <small>of ${PROG.nights}${done ? ' · listened' : ''}</small></div>
        <h1>${greeting()}</h1>
        <div class="script">${done ? 'night ' + n + ' is ticked. sleep well.' : (greeting() === 'Good evening' ? 'your mind can rest now.' : 'tonight, your mind can rest again.')}</div>
      </div>
      ${noteCard()}
      ${checkinCard()}
      <div class="choices" role="group" aria-label="Which evening is it tonight?">
        <h2>Which evening is it tonight?</h2>
        ${startHint}
        ${choice}
      </div>
      ${reminderNudge}
      <div class="link-row"><span>Listen in bed. Never while driving.</span></div>
    </section>`;
  }

  function trendCard() {
    if (S.checkin.consent !== true) return '';
    const nights = round().nights;
    if (!nights.some(x => x.sleep)) return '';
    const bars = [];
    for (let i = 0; i < PROG.nights; i++) {
      const x = nights[i];
      const v = x && x.sleep ? x.sleep : 0;
      bars.push(`<div class="bar" title="${v ? 'Night ' + (i + 1) + ': ' + SLEEP_WORDS[v - 1] : ''}"><span style="height:${v ? 14 + v * 14 : 4}%${v ? '' : ';opacity:.25'}"></span></div>`);
    }
    const noted = nights.filter(x => x.sleep).length;
    return `<a class="card trend-c" href="#/sleep-story">
      <div class="card-row"><span>How you slept</span><span class="muted" style="font-weight:400;font-size:12px">your morning notes</span></div>
      <div class="trend-chart"><div class="trend-scale"><span>Deep</span><span>Restless</span></div>
      <div class="bars" role="img" aria-label="How you slept each night">${bars.join('')}</div></div>
      <div class="trend-foot"><span>${noted} morning note${noted === 1 ? '' : 's'} so far</span><span class="trend-more">See each night<span aria-hidden="true"> ›</span></span></div>
    </a>`;
  }

  // 20 Dec: the sleep notes in detail (tap on "How you slept")
  function screenSleepStory() {
    const nights = round().nights.filter(x => x.sleep);
    const good = nights.filter(x => x.sleep >= 4);
    const count = {}; good.forEach(x => { count[x.session] = (count[x.session] || 0) + 1; });
    const best = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
    const rows = nights.slice().reverse().map(x => `<div class="story-row">
        <div><b>Night ${x.n}</b><span class="muted small">${esc(PROG.sessions[x.session] ? PROG.sessions[x.session].title : '')}${SOUNDS[x.sound] ? ' · ' + SOUNDS[x.sound].label : ''}</span></div>
        <div class="story-rate"><span class="dots">${[1,2,3,4,5].map(i => `<i class="${i <= x.sleep ? 'on' : ''}"></i>`).join('')}</span><span>${SLEEP_WORDS[x.sleep - 1]}</span></div>
      </div>`).join('');
    return `<section class="screen alt">
      <a class="back" href="#/nights">← 21 nights</a>
      <div class="title-block"><h1>How you slept</h1><div class="script">your own story of rest.</div></div>
      <div class="card soft story-sum">
        <div><span class="big">${good.length}</span> of ${nights.length} noted nights felt good or deep</div>
        ${best ? `<div>Most often after <b>${esc(PROG.sessions[best].title)}</b></div>` : ''}
      </div>
      <div class="card">${rows || '<p class="muted" style="margin:0">Your morning notes will appear here.</p>'}</div>
      <p class="muted small" style="margin:0">Only for you. You can switch the notes off or delete them in <a href="#/sleep-notes">Morning sleep notes</a>.</p>
    </section>`;
  }

  function screenNights() {
    const weeks = [0, 1, 2].map(w => {
      const cells = nightCells(true).slice(w * 7, w * 7 + 7).join('');
      return `<div><div class="week-label">Week ${w + 1}</div><div class="grid7">${cells}</div></div>`;
    }).join('');
    const fav = favourite();
    return `<section class="screen alt">
      <div class="title-block">
        <h1>Your 21 nights</h1>
        <div class="script">each night, it becomes a little easier.</div>
      </div>
      <div class="count-c"><span class="big">${listened()}</span><span class="of">of ${PROG.nights} nights listened${roundNo() > 1 ? ' · round ' + roundNo() : ''}</span></div>
      <p class="fav-c">${fav ? `Your favourite so far: <b>${esc(fav)}</b>` : 'Your favourite will show here'}</p>
      <div class="weeks-c">${weeks}</div>
      <div class="night-cards">
        <div class="encourage${complete() ? ' celebrate' : ''}"><p>${esc(PROG.encourage[Math.min(listened(), PROG.encourage.length - 1)])}</p></div>
      </div>
      ${complete() ? '<button class="button" data-act="new-round">Start a new round</button>' : ''}
      ${trendCard()}
      ${complete() ? '' : '<div class="night-cards"><div class="card soft missed-c"><div><b style="font-weight:600">Missed a night?</b> That\'s completely fine. Simply continue tonight; your subconscious mind remembers.</div></div></div>'}
      ${complete() ? '' : '<p class="muted" style="margin:0;font-size:13px;text-align:center">Your 21 nights, quietly counted. Your guided hypnosis recordings wait for you on <a href="#/tonight">Tonight</a>.</p>'}
    </section>`;
  }

  function screenMore() {
    const r = S.reminder;
    const seen = Object.keys(PROG.notes).filter(m => listened() >= +m);
    return `<section class="screen alt">
      <div class="title-block"><h1>More</h1></div>
      <div class="rows">
        ${isAvailable('bonus-3am') ? `<a href="#/play/bonus-3am"><span>Your bonus: Back to sleep at 3 a.m.<br><span class="hint">For waking in the night</span></span>${chev}</a>` : ''}
        <a href="#/offline"><span>Listen offline<br><span class="hint">Keep your guided hypnosis on this phone, or download it</span></span>${chev}</a>
        <a href="#/reminder"><span>Nightly reminder<br><span class="hint">${r ? 'Set for ' + esc(r.time) : 'Not set yet'}</span></span>${chev}</a>
        <a href="#/start-here"><span>Start here<br><span class="hint">How to listen, and listening safely</span></span>${chev}</a>
        <a href="#/sleep-notes"><span>Morning sleep notes<br><span class="hint">${S.checkin.consent === true ? 'On' : 'Off'}</span></span>${chev}</a>
        <a href="mailto:velka@mylife.coach?subject=Something%20not%20working%20in%20the%20Deep%20Rest%20app"><span>Something not working?<br><span class="hint"><u>Write to me here</u>, and I'll help you</span></span>${chev}</a>
        <a href="#/terms"><span>Terms of use<br><span class="hint">And how your information is handled</span></span>${chev}</a>
        ${seen.length ? `<a href="#/notes"><span>Notes from Velka<br><span class="hint">${seen.length} note${seen.length === 1 ? '' : 's'}</span></span>${chev}</a>` : ''}
      </div>
      <a class="card soft" href="#/review" style="text-decoration:none;gap:4px">
        <div class="card-row" style="font-size:15px"><span>How are your evenings?</span>${chev}</div>
        <div style="font-size:13px">${S.review ? 'Thank you for your words. You can add to them any time.' : 'I\'d love to hear how it\'s going. A few honest words help me, and help others find their way to rest.'}</div>
      </a>
      ${listened() >= 7 ? `<div class="card feature">
        <div class="eyebrow" style="font-size:11px">Your next step</div>
        <div style="font-size:16px;font-weight:600">Whenever you'd like a little more support</div>
        <div style="font-size:13px;opacity:.9"><b style="font-weight:600">Questions along the way?</b> A free 30-minute call with me.</div>
        <button class="button ghost" style="border-color:var(--lime);color:var(--lime)" data-act="book-call">Book a free call</button>
        <div style="font-size:13px;opacity:.9"><b style="font-weight:600">Ready to go deeper?</b> A one-to-one hypnotherapy session (${BOOKING_FEE}), shaped around your own nights. As a buyer you get <span class="perk">€20 off</span> with your personal code:</div>
        ${S.code ? `<div class="code">${esc(S.code.value)}</div>
        <div style="font-size:12px;opacity:.7">Valid for 30 days, until ${niceDate(S.code.until)}</div>` : '<div style="font-size:12px;opacity:.7">Your personal code arrives with your purchase email. It is valid for 30 days.</div>'}
        <button class="button" data-act="book">Book my personal session</button>
      </div>` : ''}
      <div class="appearance">
        <h2>Look of the app</h2>
        <div class="seg light-seg-c" role="radiogroup" aria-label="Look of the app">
          ${[['auto', 'Automatic'], ['light', 'Day'], ['dark', 'Night']].map(([k, v]) => `<button type="button" role="radio" data-theme-set="${k}" aria-checked="${S.theme === k}">${v}</button>`).join('')}
        </div>
        <p class="hint-c">Automatic: the night look from 7 p.m. to 7 a.m.</p>
      </div>
      <div class="rows">
        <button class="row" data-act="signout"><span>Sign out<br><span class="hint">${esc(S.email || '')}</span></span>${chev}</button>
      </div>
      ${LIVE ? '' : `<div class="card">
        <h2 style="font-size:14px">Prototype tools (not in the live app)</h2>
        <div class="options" role="group" aria-label="Colour scheme">
          ${['auto', 'light', 'dark'].map(t => `<button style="border-color:var(--line)" data-theme-set="${t}" aria-pressed="${S.theme === t}">${t === 'auto' ? 'Phone' : t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
        </div>
        <button class="button ghost" data-act="fill">Fill sample nights</button>
        <button class="button ghost" data-act="toggle-morning">${S.proto.morning ? 'Stop pretending it\'s morning' : 'Pretend it\'s morning (check-in)'}</button>
        <button class="button ghost" data-act="toggle-night">${S.proto.night ? 'Stop pretending it\'s 3 a.m.' : 'Pretend it\'s 3 a.m.'}</button>
        <button class="button ghost" data-act="reset">Reset everything</button>
      </div>`}
    </section>`;
  }

  function screenNotes() {
    const unlocked = Object.keys(PROG.notes).map(Number).filter(m => listened() >= m);
    return `<section class="screen alt">
      <a class="back" href="#/more">← More</a>
      <div class="title-block"><h1>Notes from Velka</h1><div class="script">for the evenings along the way.</div></div>
      ${unlocked.map(m => `<div class="card">
        <div class="eyebrow" style="font-size:11px">Night ${m}</div>
        <h2>${esc(PROG.notes[m].title)}</h2>
        ${PROG.notes[m].body.map(p => `<p style="margin:0;font-size:14px">${esc(p)}</p>`).join('')}
      </div>`).join('') || '<p class="muted">Your first note arrives after night 7.</p>'}
    </section>`;
  }

  function screenReview() {
    const r = S.review || {};
    if (S.review && S.review.sent && !reviewEditing) {
      return `<section class="screen alt">
        <a class="back" href="#/more">← More</a>
        <div class="spacer"></div>
        <div class="title-block"><h1>Thank you</h1><div class="script">it means a lot to me.</div></div>
        <p class="muted" style="margin:0">I read every word myself. If something changes along the way, you're always welcome to add to it.</p>
        <button class="button ghost" data-act="review-edit">Add to my words</button>
        <div class="spacer"></div>
      </section>`;
    }
    return `<section class="screen alt">
      <a class="back" href="#/more">← More</a>
      <div class="title-block"><h1>How are your evenings?</h1><div class="script">a few honest words.</div></div>
      <p class="muted" style="margin:0">Whatever your experience has been, I'd love to hear it. What has changed for you, and what would you tell a friend who lies awake at night?</p>
      <form class="card" data-form="review">
        <label class="field">Your words
          <textarea name="text" rows="6" required placeholder="Since I started listening…">${esc(r.text || '')}</textarea>
        </label>
        <label class="field">Your first name <span class="muted small" style="font-weight:400">(optional)</span>
          <input type="text" name="name" autocomplete="given-name" value="${esc(r.name || '')}">
        </label>
        <label class="check"><input type="checkbox" name="quote" ${r.quote ? 'checked' : ''}> <span>Yes, Velka may share my words, with my first name only, on her website and social media, so someone else can find their way to calmer nights too.</span></label>
        <button class="button" type="submit">Send to Velka</button>
      </form>
    </section>`;
  }
  let reviewEditing = false;

  function screenSleepNotes() {
    const on = S.checkin.consent === true;
    return `<section class="screen alt">
      <a class="back" href="#/more">← More</a>
      <div class="title-block"><h1>Morning sleep notes</h1><div class="script">only for you.</div></div>
      <p style="margin:0">Change often arrives quietly, and one morning you may simply notice that you fell asleep a little sooner. Your morning notes keep those small moments for you. Over 21 nights they become your own story of rest, showing you which recording you enjoy most, which evenings feel easiest and how your nights are changing. One tap a morning is all it takes, and you can switch it on or off whenever you like.</p>
      <p class="muted" style="margin:0">After a night you listened, the app asks the next morning how you slept, in one tap. You see your notes on the 21 nights page. They're stored with your account so they follow you to another phone, and you can delete them any time.</p>
      <div class="card">
        <button class="button${on ? ' ghost' : ''}" data-act="${on ? 'consent-no' : 'consent-yes'}">${on ? 'Switch off' : 'Switch on'}</button>
        <button class="button ghost" data-act="delete-notes">Delete all my sleep notes</button>
      </div>
    </section>`;
  }

  function screenReminder() {
    const r = S.reminder || { time: '23:00' };
    const left = Math.max(1, PROG.nights - listened());
    return `<section class="screen alt">
      <a class="back" href="#/more">← More</a>
      <div class="title-block">
        <h1>Nightly reminder</h1>
        <div class="script">a gentle nudge, every evening.</div>
      </div>
      <p class="muted" style="margin:0">Choose when you'd like to be reminded. A good moment is just before you go to bed, so you can press play with the lights low.</p>
      <form class="card" data-form="reminder">
        <label class="field">Remind me at
          <input type="time" name="time" value="${esc(r.time)}" required>
        </label>
        <button class="button" type="submit">Add to my calendar</button>
        <div class="muted small">Adds a repeating evening reminder for your ${left} remaining night${left === 1 ? '' : 's'}, with an alert and a link back to the app. Your phone asks you to confirm before anything is added.</div>
      </form>
      <div class="card soft" style="font-size:13px">
        <div><b style="font-weight:600">Coming in the live app:</b> app notifications. On iPhone they work once the app is on your Home Screen.</div>
      </div>
      ${S.reminder ? '<button class="button ghost" data-act="reminder-off">I\'ve removed the reminder</button>' : ''}
    </section>`;
  }

  // ---------- First sign-in agreement (live: stored in Supabase with date and terms version) ----------
  const TERMS_VERSION = '2026-12-17';
  function screenWelcome() {
    return `<section class="screen no-tabs">
      <div class="logo"><span role="img" aria-label="mylife.coach"></span></div>
      <div class="title-block">
        <div class="eyebrow">Before you begin</div>
        <h1>Welcome</h1>
        <div class="script">three short promises, then rest.</div>
      </div>
      <p class="muted" style="margin:0">These hypnosis recordings guide you into deep relaxation and sleep, so a few things matter for your safety.</p>
      <form class="card" data-form="agree">
        <label class="check"><input type="checkbox" name="age" required> <span>I'm 18 or older.</span></label>
        <label class="check"><input type="checkbox" name="safe" required> <span>I've read <a href="#/safety">listening safely</a>, and I'll only listen when it's safe to fall asleep, never while driving or operating machinery.</span></label>
        <label class="check"><input type="checkbox" name="terms" required> <span>I agree to the <a href="#/terms">terms of use</a>, and I understand these audios are not medical or psychological treatment.</span></label>
        <button class="button" type="submit" data-agree-btn disabled>Begin</button>
      </form>
    </section>`;
  }

  function screenTerms() {
    const back = S.agreed ? '<a class="back" href="#/more">← More</a>' : (S.email ? '<a class="back" href="#/welcome">← Back</a>' : '<a class="back" href="#/login">← Back</a>');
    const sec = (h, ps) => `<h2>${h}</h2>${ps.map(p => Array.isArray(p) ? `<ul>${p.map(li => `<li>${li}</li>`).join('')}</ul>` : `<p>${p}</p>`).join('')}`;
    return `<section class="screen alt${S.agreed ? '' : ' no-tabs'}">
      ${back}
      <div class="title-block"><h1>Terms of use</h1><div class="script">From Racing Mind to Deep Sleep.</div></div>
      <div class="prose">
        ${sec('Your terms', ['These are the terms for <b>From Racing Mind to Deep Sleep</b>, this listening app and the bonus audio, offered by MyLife.Coach, Velka Olgers (KvK 89343131). The full <a href="https://mylife.coach/terms" target="_blank" rel="noopener">Terms &amp; Cancellation Policy</a> and <a href="https://mylife.coach/privacy" target="_blank" rel="noopener">Privacy Policy</a> are on my website, including your 30-day money-back guarantee and your 14-day right of withdrawal. Questions? Email <a href="mailto:velka@mylife.coach">velka@mylife.coach</a>.'])}
        ${sec('Listening safely', [[
          '<b>Never listen while driving</b>, operating machinery, or doing anything that needs your full attention. Only listen when it\'s safe to relax and fall asleep.',
          'Please don\'t use the hypnosis recordings without your doctor\'s advice if you have epilepsy or seizures, a psychotic condition, a severe mental health condition, or if you\'re in treatment for trauma.',
          'If you\'re pregnant, have a heart condition or another medical concern, check with your doctor first.',
          'Don\'t listen after alcohol or substances. If you feel uncomfortable at any moment, open your eyes and stop the recording.'
        ]])}
        ${sec('Not medical treatment', ['The guided hypnosis recordings support relaxation and healthy sleep habits. They are not medical, psychiatric or psychological treatment, I don\'t diagnose or treat any condition, and they don\'t replace care from your doctor or another healthcare professional. If sleeplessness continues, please speak with your doctor.', 'Every person is different, so I can\'t guarantee a particular result. You remain responsible for your own decisions and wellbeing.'])}
        <p class="muted small">Last updated: 17 December 2026.</p>
      </div>
    </section>`;
  }

  function screenStartHere() {
    const back = S.agreed ? '<a class="back" href="#/more">← More</a>' : '<a class="back" href="#/welcome">← Back</a>';
    return `<section class="screen alt${S.agreed ? '' : ' no-tabs'}">
      ${back}
      <div class="title-block"><h1>Start here</h1><div class="script">how to listen.</div></div>
      <div class="prose">
        <p>Thank you for choosing <b>From Racing Mind to Deep Sleep</b>. These three guided hypnosis recordings are made for the end of your day, for the moment you turn off the light and your mind would still like to keep talking. Each one gently leads you towards sleep, so you can simply press play, lie back and let the voice do the work.</p>
        <h2>Your three recordings</h2>
        <ul>
          <li><b>Mental Reset</b>: for evenings when the day keeps replaying. It helps you let go of what you're still carrying from it, and gives you a calm signal (your right hand resting over your heart).</li>
          <li><b>Natural Sleep Reset</b>: for evenings when your thoughts keep jumping ahead. It reminds your body how to drift into sleep naturally.</li>
          <li><b>Deep Rest</b>: for evenings when your body still feels switched on. A slower one that eases you into deep rest, with the signal words <i>deep rest</i>.</li>
        </ul>
        <h2>Where to begin</h2>
        <p>For your first week, try each one on a different evening, starting with <b>Mental Reset</b>. Notice which one feels most like <i>yours</i>. Then listen to it <b>every night for about three weeks (21 nights)</b>. You're always free to switch on an evening that asks for something different.</p>
        <h2>Getting the most from your listening</h2>
        <ul>
          <li><b>Listen in bed</b>, when you're ready to sleep, with the lights low.</li>
          <li><b>Voice only, calm music or soft tones</b>: choose what feels best. With music or tones, the sound continues softly after the voice and slowly fades out.</li>
          <li><b>Headphones or speaker</b>, whichever is more comfortable. Keep the volume soft.</li>
          <li><b>Set your phone to Do Not Disturb or airplane mode.</b> Keep the recordings on your phone first (More → Listen offline) and they play without internet, at home or on a plane.</li>
          <li><b>Falling asleep before the end is perfectly fine.</b> The night is ticked for you once you're two-thirds in.</li>
          <li><b>There's nothing to do right.</b> A wandering mind is part of the process.</li>
          <li><b>Use your signal at night.</b> If you wake in the night, the hand over your heart or the words <i>deep rest</i> can help you settle again.</li>
        </ul>
        <h2 id="safety">Please read: listening safely</h2>
        <ul>
          <li><b>Never listen while driving</b>, operating machinery, or doing anything that needs your full attention.</li>
          <li>Please don't use these hypnosis recordings without your doctor's advice if you have epilepsy or seizures, a psychotic condition, a severe mental health condition, or are in treatment for trauma.</li>
          <li>If you're pregnant, have a heart condition or any other medical concern, check with your doctor first.</li>
          <li>These audios support relaxation and healthy sleep habits. They are <b>not medical or psychological treatment</b>. If sleeplessness continues, please speak with your doctor.</li>
          <li>Avoid listening after alcohol or substances. If you feel uncomfortable, open your eyes and stop the recording. You are always in control.</li>
          <li>These guided hypnosis recordings are for adults (18+).</li>
        </ul>
        <h2>A question?</h2>
        <p>Simply write to me at <a href="mailto:velka@mylife.coach">velka@mylife.coach</a>. I'd love to hear how your evenings change.</p>
        <p class="script" style="margin:0">Velka</p>
      </div>
    </section>`;
  }

  // ---------- Offline ----------
  async function cachedSet() {
    if (!canCache()) return new Set();
    const c = await caches.open(AUDIO_CACHE);
    const keys = await c.keys();
    return new Set(keys.map(r => new URL(r.url).pathname.split('/').pop().replace(/^sample-/, 'sample-')));
  }
  async function saveForOffline(urls, onProgress) {
    const c = await caches.open(AUDIO_CACHE);
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
    let i = 0;
    for (const u of urls) {
      const k = cacheKey(u);
      if (!(await c.match(k))) {
        const res = await fetch(u, { cache: 'no-store', mode: 'cors' });
        if (!res.ok) throw new Error('download failed');
        await c.put(k, res);
      }
      i++; if (onProgress) onProgress(i, urls.length);
    }
  }
  async function sessionUrls(sound) {
    // live: one file per available session in the chosen sound; prototype: all sessions share the sample
    const ids = Object.keys(PROG.sessions).filter(isAvailable);
    const urls = [];
    for (const id of ids) urls.push(await audioSrc(id, sound));
    return [...new Set(urls)];
  }

  function screenOffline() {
    const items = Object.entries(PROG.sessions).filter(([id]) => isAvailable(id)).map(([id, s]) =>
      `<a href="${LIVE ? '#' : srcFor(id, S.sound)}" ${LIVE ? `data-download="${id}"` : `download="${id}-${S.sound}.wav"`}><span>${esc(s.title)}<br><span class="hint">${s.bonus ? 'Bonus' : esc(s.evening)} · ${esc(SOUNDS[S.sound].label)}</span></span>
       <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v12m-5-5 5 5 5-5M5 20h14"/></svg></a>`).join('');
    return `<section class="screen alt">
      <a class="back" href="#/more">← More</a>
      <div class="title-block"><h1>Listen offline</h1><div class="script">at home, or on a plane.</div></div>
      <div class="card">
        <h2>Keep your guided hypnosis on this phone</h2>
        <div style="font-size:13px" class="muted">Once they're saved, the app plays them without internet, so you can switch to airplane mode. Your nights are still ticked, and the app catches up when you're back online.</div>
        <div class="sound light-seg" role="radiogroup" aria-label="Which version to keep">
          <div class="seg">${Object.entries(SOUNDS).map(([k, v]) => `<button type="button" role="radio" data-sound-pick="${k}" aria-checked="${S.sound === k}">${v.label}</button>`).join('')}</div>
        </div>
        <div data-offline-status class="small muted">Checking…</div>
        <button class="button" data-act="save-offline">Keep all recordings on this phone</button>
      </div>
      <h2>Download the files</h2>
      <p class="muted" style="margin:0;font-size:13px">A backup copy for your computer or another player. Downloaded files don't tick nights in the app.</p>
      <div class="rows">${items}</div>
      ${LIVE ? '' : '<div class="proto-note">Prototype: every recording is the same sample. Offline saving only works on the live https site or at localhost.</div>'}
    </section>`;
  }
  async function paintOffline() {
    const el = app.querySelector('[data-offline-status]');
    const btn = app.querySelector('[data-act="save-offline"]');
    if (!el) return;
    if (!canCache()) {
      el.textContent = 'Saving on the phone works on the live site (https). Not available in this local test.';
      btn.disabled = true; return;
    }
    const have = await cachedSet();
    const want = (await sessionUrls(S.sound)).map(u => new URL(u, location.href).pathname.split('/').pop());
    const n = want.filter(f => have.has(f)).length;
    el.textContent = n === want.length ? 'Saved on this phone. Ready for airplane mode.' : `${SOUNDS[S.sound].label}: not saved on this phone yet.`;
    btn.textContent = n === want.length ? 'Saved' : 'Keep all recordings on this phone';
    btn.disabled = n === want.length;
  }

  // ---------- Player ----------
  let timerEnd = null, timerId = null, timerTick = null, playerSession = null;
  let loTimer = null, lastPosSave = 0, resumeAt = null;

  function screenPlayer(id) {
    const s = PROG.sessions[id];
    if (!s || !isAvailable(id)) return screenTonight();
    const n = tonightNo();
    const eyebrow = s.bonus ? 'Your bonus' : (complete() ? 'Extra night' : `Night ${n} · ${s.evening}`);
    const markBtn = s.bonus || complete() ? '' : (listenedToday()
      ? `<button class="button ghost done" disabled>Night ${listened()} is ticked</button>`
      : `<button class="button ghost" data-act="mark">Mark night ${n} as listened</button>`);
    const pos = S.positions[id];
    const resume = pos && playerSession !== id + '|' + S.sound
      ? `<div class="resume" data-resume>
          <span>You stopped at ${fmt(pos.t)}</span>
          <button data-act="resume">Continue</button>
          <button data-act="restart">Start again</button>
        </div>` : '';
    return `<section class="player">
      <div class="photo" role="img" aria-label="A woman sleeping peacefully">
        <a class="pill" href="#/tonight" data-act="leave-player">← Tonight</a>
        <button class="pill right" data-act="lights-out" aria-label="Lights out: darken the screen">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>Lights out</button>
      </div>
      <div class="body">
        <div class="title-block" style="gap:6px">
          <div class="eyebrow">${esc(eyebrow)}</div>
          <h1>${esc(s.title)}</h1>
          <div class="script">${esc(s.line)}</div>
        </div>
        <div class="sound" role="radiogroup" aria-label="Sound">
          <div class="seg">${Object.entries(SOUNDS).map(([k, v]) => `<button type="button" role="radio" data-sound="${k}" aria-checked="${S.sound === k}">${v.label}</button>`).join('')}</div>
          <div class="sound-hint" data-sound-hint>${esc(SOUNDS[S.sound].hint)}</div>
        </div>
        ${resume}
        <div class="progress">
          <input type="range" min="0" max="1000" value="0" step="1" aria-label="Position" data-seek>
          <div class="times"><span data-cur>00:00</span><span data-dur>--:--</span></div>
        </div>
        <div class="controls">
          <button type="button" class="side" data-act="back15" aria-label="Back 15 seconds">−15s</button>
          <button type="button" class="play" data-act="toggle" aria-label="Play"></button>
          <button type="button" class="side" data-act="timer" aria-label="Sleep timer">Timer<small data-timer-label>${timerEnd ? '' : 'off'}</small></button>
        </div>
        <div class="spacer"></div>
        ${markBtn}
        <div class="note">Falling asleep before the end is perfectly fine. As your mind drifts off, your subconscious keeps listening, gently taking in everything it needs for deeper, easier sleep.</div>
      </div>
      <div class="lightsout" data-lightsout aria-hidden="true">
        <div class="lo-time" data-lo-time></div>
        <div class="lo-hint">Tap to wake the screen</div>
      </div>
    </section>`;
  }

  const ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const currentId = () => (playerSession || '').split('|')[0];

  function bindPlayer(id) {
    const s = PROG.sessions[id];
    const key = id + '|' + S.sound;
    if (playerSession !== key) {
      playerSession = key;
      audioSrc(id, S.sound).then(u => { if (playerSession === key) audio.src = u; else return; if (!u) toast('Please sign in again'); });
    }
    const seek = app.querySelector('[data-seek]');
    const cur = app.querySelector('[data-cur]');
    const dur = app.querySelector('[data-dur]');
    const play = app.querySelector('[data-act="toggle"]');
    function paint() {
      if (!document.body.contains(seek)) return;
      const d = audio.duration || 0;
      const p = d ? audio.currentTime / d : 0;
      seek.value = Math.round(p * 1000);
      seek.style.setProperty('--p', (p * 100).toFixed(2) + '%');
      cur.textContent = fmt(audio.currentTime);
      dur.textContent = d ? fmt(d) : '--:--';
      play.innerHTML = audio.paused ? ICON_PLAY : ICON_PAUSE;
      play.setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
      const lo = app.querySelector('[data-lo-time]');
      if (lo && d) lo.textContent = fmt(d - audio.currentTime) + ' left';
      paintTimer();
    }
    audio.ontimeupdate = () => {
      paint();
      const sid = currentId(), sess = PROG.sessions[sid];
      if (!sess) return;
      const t = audio.currentTime;
      // remember where she is (for "pick up where you left off"), until the voice has ended
      if (Math.abs(t - lastPosSave) > 5) {
        lastPosSave = t;
        if (t > 20 && t < sess.voiceLen - 15) S.positions[sid] = { t: Math.floor(t), at: new Date().toISOString() };
        else if (t >= sess.voiceLen - 15) delete S.positions[sid];
        save();
      }
      if (t >= sess.voiceLen * AUTO_MARK_AT && markListened(sid)) {
        // silent on purpose: she may be falling asleep
        const b = app.querySelector('[data-act="mark"]');
        if (b) { b.textContent = `Night ${listened()} is ticked`; b.disabled = true; b.classList.add('done'); b.removeAttribute('data-act'); }
      }
    };
    audio.onloadedmetadata = () => {
      if (resumeAt != null) { audio.currentTime = Math.min(resumeAt, audio.duration || resumeAt); resumeAt = null; }
      paint();
    };
    audio.onplay = () => { paint(); armLightsOut(); keepOffline(); };
    audio.onpause = () => { paint(); lightsOn(); };
    audio.onended = () => { paint(); lightsOn(); delete S.positions[currentId()]; save(); };
    seek.oninput = () => { if (audio.duration) audio.currentTime = seek.value / 1000 * audio.duration; paint(); };
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: s.title, artist: 'Velka Olgers · mylife.coach', album: PROG.title,
          artwork: [{ src: 'img/icon-512.png', sizes: '512x512', type: 'image/png' }]
        });
        navigator.mediaSession.setActionHandler('seekbackward', () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
        navigator.mediaSession.setActionHandler('seekforward', null);
      } catch (e) {}
    }
    paint();
  }

  // After she presses play, quietly keep this file on the phone for offline nights
  function keepOffline() {
    if (!canCache() || !audio.src) return;
    const u = audio.src;
    caches.open(AUDIO_CACHE).then(c => c.match(cacheKey(u)).then(hit => { if (!hit) saveForOffline([u]).catch(() => {}); }));
  }

  // ---------- Lights out ----------
  function lightsOutNow() {
    const lo = app.querySelector('[data-lightsout]');
    if (lo) { lo.classList.add('on'); document.body.classList.add('lights-out'); }
  }
  function lightsOn() {
    clearTimeout(loTimer);
    const lo = app.querySelector('[data-lightsout]');
    if (lo) lo.classList.remove('on');
    document.body.classList.remove('lights-out');
  }
  function armLightsOut() {
    clearTimeout(loTimer);
    if (!audio.paused) loTimer = setTimeout(lightsOutNow, LIGHTS_OUT_AFTER);
  }
  // any touch wakes the screen and restarts the countdown
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, e => {
    if (!document.body.classList.contains('on-player')) return;
    if (document.body.classList.contains('lights-out')) {
      e.preventDefault(); e.stopPropagation(); lightsOn(); armLightsOut(); return;
    }
    armLightsOut();
  }, true));

  // Switch voice only / music / tones mid-session, keeping the position
  function switchSound(sound) {
    const id = currentId();
    const at = audio.currentTime, wasPlaying = !audio.paused;
    S.sound = sound; save();
    app.querySelectorAll('[data-sound]').forEach(b => b.setAttribute('aria-checked', b.dataset.sound === sound));
    app.querySelector('[data-sound-hint]').textContent = SOUNDS[sound].hint;
    resumeAt = at;
    playerSession = id + '|' + sound;
    sync({ type: 'settings', values: { sound } });
    audioSrc(id, sound).then(u => {
      audio.src = u;
      if (wasPlaying) audio.addEventListener('loadedmetadata', () => audio.play().catch(() => {}), { once: true });
    });
  }

  function paintTimer() {
    const lbl = app.querySelector('[data-timer-label]');
    if (!lbl) return;
    if (!timerEnd) { lbl.textContent = 'off'; return; }
    const left = Math.max(0, Math.ceil((timerEnd - Date.now()) / 60000));
    lbl.textContent = left + ' min';
  }
  function setTimer(min) {
    clearTimeout(timerId); clearInterval(timerTick); timerEnd = null;
    if (min) {
      timerEnd = Date.now() + min * 60000;
      timerId = setTimeout(fadeOut, min * 60000);
      timerTick = setInterval(paintTimer, 15000);
    }
    paintTimer();
  }
  function fadeOut() {
    // volume is fixed on iPhone, so there it simply pauses; elsewhere it fades over ~20 s
    const start = audio.volume; let step = 0;
    const iv = setInterval(() => {
      step++;
      try { audio.volume = Math.max(0, start * (1 - step / 20)); } catch (e) {}
      if (step >= 20) { clearInterval(iv); audio.pause(); try { audio.volume = start; } catch (e) {} timerEnd = null; clearInterval(timerTick); paintTimer(); }
    }, 1000);
  }

  // ---------- Sheets ----------
  function sheet(html, dark) {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-backdrop' + (dark ? ' player-sheet' : '');
    wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) wrap.remove(); });
    document.body.appendChild(wrap);
    return wrap;
  }
  function timerSheet() {
    const curMin = timerEnd ? Math.round((timerEnd - Date.now()) / 60000) : 0;
    const opts = [0, 15, 30, 45, 60, 90];
    const w = sheet(`<h2>Sleep timer</h2>
      <div style="font-size:13px;opacity:.8">The audio gently stops after:</div>
      <div class="options">${opts.map(m => `<button data-min="${m}" aria-pressed="${(m === 0 && !timerEnd) || (m && Math.abs(curMin - m) < 1)}">${m ? m + ' min' : 'Off'}</button>`).join('')}</div>
      <button class="button ghost" data-close style="border-color:rgba(255,255,255,.35);color:#fff">Close</button>`, true);
    w.querySelectorAll('[data-min]').forEach(b => b.onclick = () => { setTimer(+b.dataset.min); w.remove(); });
  }
  function reminderOfferSheet() {
    const w = sheet(`<h2>See you tomorrow night</h2>
      <div style="font-size:14px;opacity:.85">Would you like a gentle reminder each evening for the rest of your 21 nights?</div>
      <button class="button" data-yes>Set a reminder</button>
      <button class="button ghost" data-close style="border-color:rgba(255,255,255,.35);color:#fff">Not now</button>`, true);
    w.querySelector('[data-yes]').onclick = () => { w.remove(); location.hash = '#/reminder'; };
  }

  // ---------- Calendar reminder (.ics) ----------
  function downloadIcs(time) {
    const [hh, mm] = time.split(':').map(Number);
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm);
    if (start < now) start = addDays(start, 1);
    const p = n => String(n).padStart(2, '0');
    const local = d => `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const appUrl = location.origin + location.pathname + '#/tonight';
    const count = Math.max(1, PROG.nights - listened());
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mylife.coach//Deep Rest//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:deep-rest-' + Date.now() + '@mylife.coach',
      'DTSTAMP:' + stamp,
      'DTSTART:' + local(start),
      'DURATION:PT30M',
      'RRULE:FREQ=DAILY;COUNT=' + count,
      'SUMMARY:Deep Sleep: time for tonight\'s guided hypnosis',
      'DESCRIPTION:Lights low\\, phone on Do Not Disturb\\, press play. ' + appUrl,
      'URL:' + appUrl,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Time for tonight\'s Deep Sleep guided hypnosis', 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'deep-rest-reminder.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // ---------- Router ----------
  function screenLoading() {
    return `<section class="screen no-tabs"><div class="spacer"></div><div class="logo"><span role="img" aria-label="mylife.coach"></span></div>
      <div class="script" style="text-align:center">one moment…</div><div class="spacer"></div></section>`;
  }
  function screenNoPurchase() {
    return `<section class="screen no-tabs">
      <div class="logo"><span role="img" aria-label="mylife.coach"></span></div><div class="spacer"></div>
      <div class="title-block"><h1>We couldn't find your guided hypnosis</h1><div class="script">let's sort it out.</div></div>
      <p class="muted" style="margin:0">You're signed in as ${esc(S.email || '')}, but there's no purchase linked to this email yet. If you bought with another email, sign out and use that one. Otherwise, write to <a href="mailto:velka@mylife.coach">velka@mylife.coach</a> and I'll help you.</p>
      <button class="button ghost" data-act="signout">Sign out</button><div class="spacer"></div></section>`;
  }

  function render() {
    applyTheme();
    if (booting) { app.innerHTML = screenLoading(); tabs.hidden = true; return; }
    const hash = location.hash || '#/tonight';
    const [, route, arg] = hash.split('/');
    if (LIVE && S.email && S.owns === false && !['terms'].includes(route)) { app.innerHTML = screenNoPurchase(); tabs.hidden = true; return; }
    if (!S.email && !['login', 'sent', 'terms'].includes(route)) { location.replace('#/login'); return; }
    if (S.email && !S.agreed && !['welcome', 'terms', 'safety'].includes(route)) { location.replace('#/welcome'); return; }
    if (route !== 'play') lightsOn();
    let html, tab = null, player = false;
    switch (route) {
      case 'login': html = screenLogin(false); break;
      case 'sent': html = screenLogin(true); break;
      case 'nights': html = screenNights(); tab = 'nights'; break;
      case 'more': html = screenMore(); tab = 'more'; break;
      case 'reminder': html = screenReminder(); tab = 'more'; break;
      case 'start-here': html = screenStartHere(); tab = 'more'; break;
      case 'welcome': html = screenWelcome(); break;
      case 'terms': html = screenTerms(); tab = S.agreed ? 'more' : null; break;
      case 'safety': html = screenStartHere(); tab = S.agreed ? 'more' : null; break;
      case 'offline': case 'downloads': html = screenOffline(); tab = 'more'; break;
      case 'notes': html = screenNotes(); tab = 'more'; break;
      case 'review': html = screenReview(); tab = 'more'; break;
      case 'sleep-notes': html = screenSleepNotes(); tab = 'more'; break;
      case 'sleep-story': html = screenSleepStory(); tab = 'nights'; break;
      case 'play': html = screenPlayer(arg); player = true; break;
      default: html = screenTonight(); tab = 'tonight';
    }
    app.innerHTML = html;
    document.body.classList.toggle('on-player', player);
    tabs.hidden = !tab;
    tabs.querySelectorAll('a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
    if (player && PROG.sessions[arg]) bindPlayer(arg);
    if (route === 'offline' || route === 'downloads') paintOffline();
    window.scrollTo(0, 0);
    if (route === 'safety') { const h = document.getElementById('safety'); if (h) h.scrollIntoView(); }
  }

  // ---------- Events ----------
  app.addEventListener('submit', e => {
    const f = e.target;
    e.preventDefault();
    if (f.dataset.form === 'login') {
      S.pendingEmail = f.email.value.trim(); save();
      if (LIVE) {
        const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Sending…';
        LIVE.sendLink(S.pendingEmail).then(err => {
          if (!err) { location.hash = '#/sent'; return; }
          btn.disabled = false; btn.textContent = 'Send me a sign-in link';
          toast(/signup|not allowed|not found|purchase/i.test(err) ? 'This email has no purchase yet. Please use the email you bought with.' : 'That didn\'t work. Please try again in a minute.');
        });
        return;
      }
      location.hash = '#/sent';
    } else if (f.dataset.form === 'code' && LIVE) {
      const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Signing in…';
      LIVE.verifyCode(S.pendingEmail, f.code.value.trim()).then(async r => {
        if (r.error) {
          btn.disabled = false; btn.textContent = 'Sign in';
          toast(/expired|invalid/i.test(r.error) ? 'That code didn\'t work. Please check it, or ask for a new one.' : 'That didn\'t work. Please try again.');
          return;
        }
        S.email = r.user.email; delete S.pendingEmail; save();
        booting = true; render();
        try { hydrate(await LIVE.loadAll()); } catch (e) { console.warn('[DeepRest] load', e); }
        booting = false; location.hash = '#/tonight'; render();
      });
    } else if (f.dataset.form === 'reminder') {
      S.reminder = { time: f.time.value }; save();
      sync({ type: 'settings', values: { reminder_time: f.time.value } });
      downloadIcs(f.time.value);
      toast('Open the file to add it to your calendar');
      setTimeout(render, 400);
    } else if (f.dataset.form === 'agree') {
      if (!(f.age.checked && f.safe.checked && f.terms.checked)) return;
      S.agreed = { version: TERMS_VERSION, at: new Date().toISOString() }; save();
      sync({ type: 'agree', version: TERMS_VERSION, at: S.agreed.at });
      location.hash = '#/tonight';
    } else if (f.dataset.form === 'review') {
      // live: saved to Supabase (reviews table) and emailed to Velka
      S.review = { text: f.text.value.trim(), name: f.name.value.trim(), quote: f.quote.checked, sent: new Date().toISOString() };
      sync({ type: 'review', body: S.review.text, name: S.review.name, quote: S.review.quote });
      reviewEditing = false; save(); render();
    }
  });

  app.addEventListener('change', e => {
    const f = e.target.form;
    if (f && f.dataset.form === 'agree') f.querySelector('[data-agree-btn]').disabled = !(f.age.checked && f.safe.checked && f.terms.checked);
  });

  app.addEventListener('click', e => {
    const pick = e.target.closest('[data-pick]');
    if (pick) { S.pick = pick.dataset.pick; save(); render(); return; }
    const snd = e.target.closest('[data-sound]');
    if (snd) { if (snd.dataset.sound !== S.sound) switchSound(snd.dataset.sound); return; }
    const sp = e.target.closest('[data-sound-pick]');
    if (sp) { S.sound = sp.dataset.soundPick; save(); sync({ type: 'settings', values: { sound: S.sound } }); render(); return; }
    const dl = e.target.closest('[data-download]');
    if (dl) { e.preventDefault(); audioSrc(dl.dataset.download, S.sound).then(u => { if (u) window.open(u, '_blank'); }); return; }
    const rate = e.target.closest('[data-rate]');
    if (rate) {
      const night = checkinNight();
      if (night) { night.sleep = +rate.dataset.rate; save(); sync({ type: 'sleep', round: roundNo(), n: night.n, rating: night.sleep }); toast('Thank you. Noted for night ' + night.n); }
      S.proto.morning = false; save(); render(); return;
    }
    const ns = e.target.closest('[data-note-seen]');
    if (ns) {
      S.notesSeen.push(roundNo() + '-' + ns.dataset.noteSeen); save();
      if (ns.tagName !== 'A') render();
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { location.hash = go.dataset.go; return; }
    const th = e.target.closest('[data-theme-set]');
    if (th) { S.theme = th.dataset.themeSet; save(); render(); return; }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    switch (el.dataset.act) {
      case 'proto-signin': S.email = S.pendingEmail || 'buyer@example.com'; delete S.pendingEmail; save(); location.hash = '#/tonight'; break;
      case 'toggle':
        if (audio.paused) audio.play().catch(() => toast('Tap play again to start')); else audio.pause();
        break;
      case 'back15': audio.currentTime = Math.max(0, audio.currentTime - 15); break;
      case 'timer': timerSheet(); break;
      case 'lights-out': lightsOutNow(); break;
      case 'resume': {
        const p = S.positions[currentId()];
        if (p) { audio.currentTime = p.t; audio.play().catch(() => {}); }
        el.closest('[data-resume]').remove(); break;
      }
      case 'restart':
        delete S.positions[currentId()]; save(); audio.currentTime = 0;
        el.closest('[data-resume]').remove(); break;
      case 'mark':
        if (markListened(currentId())) {
          el.textContent = `Night ${listened()} is ticked`; el.disabled = true; el.classList.add('done'); el.removeAttribute('data-act');
          if (!S.reminder) reminderOfferSheet(); else toast('Sleep well');
        }
        break;
      case 'leave-player': audio.pause(); setTimer(0); break;
      case 'show-evening': showEveningAtNight = true; render(); break;
      case 'new-round':
        S.progress['deep-rest'].rounds.push({ started: dayKey(), nights: [] }); save();
        sync({ type: 'round', round: roundNo() });
        toast('Round ' + roundNo() + ' starts tonight'); location.hash = '#/tonight'; render();
        break;
      case 'consent-yes': S.checkin.consent = true; save(); sync({ type: 'settings', values: { sleep_notes_consent: true, sleep_notes_consent_at: new Date().toISOString() } }); render(); break;
      case 'consent-no': S.checkin.consent = false; S.proto.morning = false; save(); sync({ type: 'settings', values: { sleep_notes_consent: false, sleep_notes_consent_at: new Date().toISOString() } }); render(); break;
      case 'checkin-skip': {
        const night = checkinNight(); if (night) { night.sleep = 0; sync({ type: 'sleep', round: roundNo(), n: night.n, rating: 0 }); } // 0 = skipped, not asked again
        S.proto.morning = false; save(); render(); break;
      }
      case 'delete-notes':
        S.progress['deep-rest'].rounds.forEach(r => r.nights.forEach(x => { delete x.sleep; }));
        save(); sync({ type: 'delete-sleep' }); toast('Your sleep notes are deleted'); break;
      case 'review-edit': reviewEditing = true; render(); break;
      case 'save-offline':
        el.disabled = true;
        saveForOffline(sessionUrls(S.sound), (i, n) => { el.textContent = `Saving ${i} of ${n}…`; })
          .then(() => { toast('Saved on this phone'); paintOffline(); })
          .catch(() => { toast('Saving stopped. Please try again on Wi-Fi.'); el.disabled = false; paintOffline(); });
        break;
      case 'book': if (BOOKING_URL) window.open(BOOKING_URL, '_blank'); else toast('The booking link goes here in the live app'); break;
      case 'book-call': if (FREE_CALL_URL) window.open(FREE_CALL_URL, '_blank'); else toast('The booking link goes here in the live app'); break;
      case 'signout': {
        const theme = S.theme;
        if (LIVE) LIVE.signOut();
        S = fresh(); S.theme = theme; S.email = null; save(); location.hash = '#/login'; render(); break;
      }
      case 'reminder-off': S.reminder = null; save(); render(); break;
      case 'toggle-morning': S.proto.morning = !S.proto.morning; save(); render(); break;
      case 'toggle-night': S.proto.night = !S.proto.night; showEveningAtNight = false; save(); location.hash = '#/tonight'; render(); break;
      case 'fill': {
        const r = round(); const target = r.nights.length >= 7 ? 21 : 7;
        const ids = PROG.choices;
        while (r.nights.length < target) {
          const i = r.nights.length;
          r.nights.push({ n: i + 1, date: dayKey(addDays(new Date(), -(target - i) - 1)), session: ids[i % 5 === 1 ? 1 : 0], sleep: S.checkin.consent ? 1 + Math.min(4, Math.floor(i / 4)) : undefined });
        }
        save(); toast(target + ' sample nights filled'); render(); break;
      }
      case 'reset': {
        const keep = { email: S.email, theme: S.theme };
        S = fresh(); Object.assign(S, keep); save(); toast('Everything reset'); render(); break;
      }
    }
  });

  if ('serviceWorker' in navigator && window.isSecureContext) {
    // 17 Dec: show a new version on the first open after an update (no reinstall needed).
    // Never reload while the voice is playing; then the new version simply waits for the next open.
    let reloading = false;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      if (audio && !audio.paused) return;
      reloading = true; location.reload();
    });
    navigator.serviceWorker.register('sw.js').then(reg => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  }
  window.addEventListener('hashchange', render);
  render();
  if (LIVE) {
    (async () => {
      try {
        const user = await LIVE.init();
        if (user) {
          if (S.email && S.email !== user.email) { const th = S.theme; S = fresh(); S.theme = th; }
          S.email = user.email; save();
          try { hydrate(await LIVE.loadAll()); }
          catch (e) { console.warn('[DeepRest] offline, using saved copy', e); if (S.owns === undefined) S.owns = true; }
        } else { S.email = null; save(); }
      } catch (e) { console.warn('[DeepRest] start-up', e); }
      booting = false;
      if (S.email && (location.hash === '' || /^#\/(login|sent)/.test(location.hash))) location.hash = '#/tonight';
      render();
    })();
  }
})();
