// Demo only: AutoSocial's real panel (index.html, app.js, app.css unchanged) on recorded data from the real app.
// No server, Twitch, AI or posting behind it: fetch('/api/...') and the /ws socket are answered here.
(() => {
  const bar = document.createElement('div');
  bar.textContent = 'AutoSocial demo: the real panel on recorded clips and scores. Live streams are simulated; nothing is recorded or posted.';
  bar.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:2147483647;padding:6px 10px;text-align:center;background:#f5c518;color:#111;font:600 12px system-ui,sans-serif;pointer-events:none';
  document.addEventListener('DOMContentLoaded', () => { document.body.append(bar); document.body.style.paddingBottom = '28px'; });

  const now = () => Date.now() / 1000;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
  const today = new Date().toISOString().slice(0, 10);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

  // recorded data, moved so the newest clip is a few minutes old
  const seed = fetch('seed.json').then((r) => r.json()).then((d) => {
    const shift = now() - d.max_ts - 300;
    d.moments.forEach((m) => (m.created_at += shift));
    d.posts.forEach((p) => { p.scheduled_at += shift; if (p.posted_at) p.posted_at += shift; });
    const logShift = now() - Math.max(...d.logs.map((l) => l.ts)) - 20;
    d.logs.forEach((l) => (l.ts += logShift));
    // two clips waiting for the next posting slots
    const next = nextSlots(['10:30', '13:30', '16:30', '19:30', '22:30'], 2);
    d.moments.filter((m) => m.video_url && m.status === 'approved').slice(0, 2).forEach((m, i) =>
      d.posts.unshift({ id: 100 + i, title: m.title, channel: m.channel, platform: 'youtube', account_name: 'GTA6 Moments', status: 'scheduled', scheduled_at: next[i], posted_at: null, url: null, error: null, thumb_url: m.thumb_url }));
    d.edits = [];
    return d;
  });

  function nextSlots(slots, n) {
    const out = [];
    for (let day = 0; out.length < n && day < 3; day++)
      for (const s of slots) {
        const [h, mi] = s.split(':').map(Number), t = new Date(); t.setDate(t.getDate() + day); t.setHours(h, mi, 0, 0);
        if (t / 1000 > now() && out.length < n) out.push(t / 1000);
      }
    return out;
  }

  // ---- simulated live streams
  const LIVE = [
    ['xqc', 48210, 'GTA 6 DAY 3 FULL STORY | !newvid'], ['typicalgamer', 21450, 'GTA 6 IS FINALLY HERE - exploring all of Vice City'],
    ['lacy', 33980, 'gta 6 grind w/ chat'], ['theburntpeanut', 18760, 'GTA 6 but I only do side quests'],
    ['agent00', 12600, 'GTA 6 FIRST PLAYTHROUGH (no spoilers)'], ['nickmercs', 27340, 'GTA VI | MFAM | !gfuel'],
  ];
  const MOODS = ['funny', 'epic', 'fail', 'wtf'];
  const live = LIVE.map(([login, viewers, title], i) => {
    const c = { login, viewers, title, game: 'Grand Theft Auto VI', watching: true, rec_state: 'live', source: i < 4 ? 'auto' : 'manual', url: null, score: rnd(1.5, 3), series: [] };
    for (let k = 179; k >= 0; k--) { step(c); c.series.push([Math.round(now() - k * 2), +c.score.toFixed(2), +c.mps.toFixed(1)]); }
    return c;
  });
  function step(c) {
    if (c.spike > 0) { c.score += rnd(0.8, 1.8); c.spike--; } else if (Math.random() < 0.012) c.spike = 3 + Math.floor(rnd(0, 3));
    c.score += (2.4 - c.score) * 0.12 + rnd(-0.35, 0.35);
    c.score = Math.max(0.3, Math.min(11, c.score));
    c.mps = Math.max(0.5, c.score * rnd(2.2, 3.4));
  }
  const statsOf = (c) => {
    const m = MOODS.map(() => Math.random()), sum = m.reduce((a, b) => a + b);
    return { score: +c.score.toFixed(2), chatters: Math.round(c.mps * 6 * rnd(0.6, 0.9)), loud: Math.round(rnd(-28, -9)), msgs_per_s: +c.mps.toFixed(1), warm: true,
      parts: { chat: +(c.score * 0.45).toFixed(1), laugh: +(c.score * rnd(0, 0.3)).toFixed(1), caps: +(c.score * rnd(0, 0.2)).toFixed(1), audio: +(c.score * rnd(0.1, 0.3)).toFixed(1) },
      mood: Object.fromEntries(MOODS.map((k, i) => [k, m[i] / sum])) };
  };
  const chanState = (c) => ({ login: c.login, watching: true, rec_state: c.rec_state, viewers: c.viewers, game: c.game, title: c.title, source: c.source, url: null, stats: statsOf(c), series: c.series });

  let nextId = 400;
  class DemoSocket {
    constructor() {
      this.readyState = 1;
      const send = (type, data) => this.onmessage && this.onmessage({ data: JSON.stringify({ type, data }) });
      let lastMoment = now();
      this.timer = setInterval(async () => {
        const d = await seed, thr = +d.settings.detect_threshold_twitch || +d.settings.detect_threshold || 5, out = {};
        for (const c of live) {
          step(c); c.viewers = Math.max(1000, Math.round(c.viewers * rnd(0.995, 1.006)));
          c.series.push([Math.round(now()), +c.score.toFixed(2), +c.mps.toFixed(1)]); if (c.series.length > 180) c.series.shift();
          out[c.login] = statsOf(c);
          if (c.score >= thr && now() - lastMoment > 45) { lastMoment = now(); fakeMoment(c, send, d); }
        }
        send('stats', out);
      }, 2000);
    }
    send() {}
    close() { clearInterval(this.timer); }
  }
  // a detected moment walks through the pipeline; in the demo the judge always passes on it
  function fakeMoment(c, send, d) {
    const m = { id: nextId++, channel: c.login, status: 'detected', trigger: 'auto', category_guess: pick(MOODS), created_at: now(), posted_to: [], title: null, judge: null, virality: null };
    d.moments.unshift(m); send('moment', { ...m });
    ['extracting', 'transcribing', 'judging', 'dismissed'].forEach((s, i) => setTimeout(() => {
      m.status = s;
      if (s === 'dismissed') m.judge = { keep: false, confidence: 0.71, category: m.category_guess, reason: 'Chat spiked, but the moment has no clear payoff for a short (demo).' };
      send('moment', { ...m });
    }, (i + 1) * 3500));
  }
  window.WebSocket = DemoSocket;

  // ---- machine stats
  const hist = [];
  const boot = now() - 3 * 86400 - 7200;
  function machine() {
    const t = now(), cpu = rnd(38, 71), ram = rnd(61, 66), gpu = rnd(44, 88);
    const s = { t, cpu, ram, gpu, vram: rnd(58, 72), load: rnd(5, 9), read: rnd(2e6, 9e7), write: rnd(5e6, 6e7), rx: rnd(4e6, 1.2e7), tx: rnd(2e5, 1.6e6) };
    hist.push(s); if (hist.length > 450) hist.shift();
    const cores = Array.from({ length: 16 }, () => Math.round(rnd(cpu - 25, cpu + 25)));
    return {
      host: 'main', hosts: [{ name: 'main', role: 'main' }], age: 1,
      app: { recording: live.length, queue: 1, editor_busy: false, director: 'scanning a past stream' },
      history: [s],
      now: {
        cpu: { count: 16, total: Math.round(cpu), load: [s.load, s.load * 0.92, s.load * 0.85], cores, freq: 4280, times: { user: Math.round(cpu * 0.8), system: Math.round(cpu * 0.15), iowait: 1, idle: Math.round(100 - cpu) } },
        ram: { pct: Math.round(ram), used: ram / 100 * 64 * 2 ** 30, total: 64 * 2 ** 30, available: (1 - ram / 100) * 64 * 2 ** 30, cached: 9.2 * 2 ** 30, buffers: 0.4 * 2 ** 30, swap_used: 0.6 * 2 ** 30, swap_total: 8 * 2 ** 30 },
        gpu: { gpus: [{ name: 'NVIDIA GeForce RTX 4070', util: Math.round(gpu), mem_used: Math.round(s.vram / 100 * 12282), mem_total: 12282, temp: Math.round(rnd(61, 70)), power: rnd(120, 185), power_limit: 200, pstate: 'P2', mem_util: Math.round(rnd(20, 45)), clock: 2610, clock_max: 2805, enc: Math.round(rnd(18, 55)), dec: Math.round(rnd(30, 70)) }],
          procs: [{ name: 'ffmpeg', pid: 18240, mem: 1480 }, { name: 'python', pid: 9912, mem: 5210 }] },
        net: [{ nic: 'Ethernet', rx: s.rx / 8, tx: s.tx / 8, rx_total: 1.9e12, tx_total: 2.1e11, errors: 0, drops: 0 }],
        sys: { boot, conns: 214, procs: 318, threads: 4120, host: 'autosocial-main' },
        disks: [{ device: 'C:', mount: 'C:\\', pct: 71, used: 680e9, total: 954e9 }, { device: 'D:', mount: 'D:\\ (data)', pct: 58, used: 1.16e12, total: 2e12 }],
        io: [{ disk: 'nvme0', read: s.read, write: s.write, riops: rnd(200, 900), wiops: rnd(150, 700), busy: rnd(8, 40) }],
        groups: [{ kind: 'streamlink (recorders)', count: 6, cpu: rnd(40, 80), mem: 1.2e9 }, { kind: 'ffmpeg (cutting + rendering)', count: 3, cpu: rnd(150, 420), mem: 2.6e9 }, { kind: 'whisper (speech to text)', count: 1, cpu: rnd(60, 140), mem: 5.4e9 }, { kind: 'python (panel + pipeline)', count: 4, cpu: rnd(20, 60), mem: 1.9e9 }],
        top_cpu: [['ffmpeg', 'ffmpeg -i clips/402/raw.mp4 -filter_complex [stacked layout] -c:v h264_nvenc renders/402/short_r0.mp4', 18240, 212, 1.5e9, 24, 95],
          ['whisper', 'python -m autosocial.transcribe --model large-v3 clips/401/raw.wav', 9912, 118, 5.4e9, 38, 410],
          ['streamlink', 'streamlink twitch.tv/xqc 720p60 -O', 7310, 21, 2.1e8, 12, 26000], ['python', 'python run.py', 4122, 18, 9.8e8, 64, 260000]]
          .map(([kind, cmd, pid, cpu, mem, threads, age]) => ({ kind, cmd, name: kind, pid, cpu, mem, threads, age })),
        temps: { CPU: rnd(58, 72) },
      },
    };
  }
  const machineWithHist = () => { const m = machine(); m.history = hist.slice(); return m; };
  for (let i = 0; i < 120; i++) { machine(); hist[hist.length - 1].t = now() - (120 - i) * 2; }

  // ---- costs (USD), shaped like the month the real app had
  function costs() {
    const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(Date.now() - (13 - i) * 864e5); return { day: d.toISOString().slice(0, 10), usd: +(rnd(0.9, 2.6)).toFixed(2) }; });
    const month = days.reduce((a, d) => a + d.usd, 0);
    return { so_far: month, projected: month / 14 * 30, today: days[13].usd, ai_per_day: month / 14, ai_month: month, days,
      prices: { price_claude_in: 3, price_claude_out: 15 }, fx: { rates: { USD: 1, INR: 85.4, EUR: 0.92, GBP: 0.79 }, date: today },
      ai: [['judge', 412, 9.8e6, 0.62e6], ['critic', 188, 6.1e6, 0.41e6], ['scanner', 1340, 4.4e6, 0.18e6], ['director', 22, 1.9e6, 0.22e6], ['analytics', 14, 0.3e6, 0.04e6]]
        .map(([feature, calls, tin, tout]) => ({ feature, calls, tin, tout, usd: tin / 1e6 * 3 + tout / 1e6 * 15 })),
      items: { short: { label: 'Shorts', count: 96, usd: 14.2, avg: 0.148, recent: [{ id: 345, usd: 0.161 }, { id: 343, usd: 0.122 }, { id: 342, usd: 0.19 }] },
        director: { label: 'Director long videos', count: 6, usd: 5.1, avg: 0.85, recent: [{ id: 12, usd: 0.91 }, { id: 11, usd: 0.77 }] } } };
  }

  // ---- director: today's plan built from the recorded clips
  function director(d) {
    const vids = d.moments.filter((m) => m.video_url);
    const seg = (m, i) => ({ id: i + 1, link_id: 1, kind: i === 2 ? 'arc' : 'moment', status: 'ready', used_by: i < 3 ? 1 : null, channel: m.channel, source: 'live', score: m.virality?.virality_score ?? 70,
      thumb_url: m.thumb_url, video_url: m.video_url, duration: 20, views: null, summary: m.judge?.reason || m.title, topics: ['gta6', m.category_guess].filter(Boolean), url: null, title: m.title });
    const segments = vids.map(seg);
    const items = vids.slice(0, 3).map((m, i) => ({ chapter: ['The mall nobody expected', 'Vice City NPCs have no chill', 'The backroom'][i], in_t: 0, out_t: 18, segment_id: i + 1, mode: i === 1 ? 'clip' : 'voiceover',
      narration: i === 1 ? '' : ['On launch day, players found out this mall is not a backdrop. It has three full floors.', '', 'And then a shopkeeper opened a door he really should have kept shut.'][i], card: i === 0 ? 'DAY 1' : '' }));
    return {
      on: true, busy: 'Watching a past stream', library_ready: segments.filter((s) => !s.used_by).length + 9, next_post: nextSlots(['20:00'], 1)[0], scans_today: 3, scans_cap: 6,
      stats: { new: 2, analyzing: 1, cutting: 0, rejected: 6 }, rejected: [], segments,
      links: [
        { id: 1, title: 'GTA 6 launch day: 9 hour stream', url: 'https://www.twitch.tv/typicalgamer', channel: 'typicalgamer', origin: 'creator', duration: 32400, views: 1240000, status: 'done', found: segments.length, took: 760, thumb_url: vids[0]?.thumb_url },
        { id: 2, title: 'FIRST TIME IN VICE CITY (full stream)', url: 'https://www.twitch.tv/xqc', channel: 'xqc', origin: 'creator', duration: 27800, views: 2100000, status: 'scanning', progress: 42, stage: 'Transcribing the most active 4 h', eta: 380, thumb_url: vids[6]?.thumb_url },
        { id: 3, title: 'GTA 6 100% walkthrough part 1', url: 'https://www.youtube.com/', channel: 'gameplay', origin: 'search', duration: 7300, views: 860000, status: 'new' },
      ],
      videos: [{ id: 1, day: today, status: 'planned', thumb_url: vids[5]?.thumb_url, account_name: 'GTA6 Moments', post_at: nextSlots(['20:00'], 1)[0], score: 78,
        plan: { title: 'GTA 6 Day 1: The Moments Nobody Saw Coming', angle: 'Three launch-day discoveries told as one story', format: 'story_recap', hook: 'Day one of GTA 6, and the internet found things Rockstar never showed in a trailer.', outro: 'Which one did you find first? Tell me below.', thumb_text: 'THEY HID THIS', items,
          concept: { angle: 'Hidden launch-day discoveries', objective: 'Make viewers feel they missed something', audience: 'GTA fans who could not play on day one', why_now: 'Launch week search spike',
            structure: [{ name: 'Cold open', purpose: 'hook', seconds: 8, must_show: 'the three-floor reveal' }, { name: 'Escalation', purpose: 'build', seconds: 40, must_show: 'NPC chaos' }, { name: 'Payoff', purpose: 'land it', seconds: 25, must_show: 'the backroom door' }] } },
        items_view: vids.slice(0, 3).map((m) => ({ thumb_url: m.thumb_url, video_url: m.video_url, channel: m.channel, summary: m.judge?.reason })),
        review: { scores: { hook: 82, story: 76, pacing: 71, payoff: 80 }, issues: ['Chapter 2 runs long: trim the walk to the car'] } }],
      learnings: { hooks: ['Open on the reaction, not the setup', 'Name the streamer in the first line'], pacing: ['Cut walking and menus under 2 s'], titles: ['Questions beat statements for GTA 6 clips'] }, learnings_ts: now() - 5400,
    };
  }

  const state = async () => {
    const d = await seed, counts = {};
    d.moments.forEach((m) => (counts[m.status] = (counts[m.status] || 0) + 1));
    counts.scheduled = d.posts.filter((p) => p.status === 'scheduled').length;
    return { channels: live.map(chanState), chat: true, helix: true, queue: 1, paused: false, counts, accounts: d.accounts, youtube_client: true, yt_cookies: { present: true, ok: true } };
  };

  const real = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const u = new URL(String(input), location.href);
    if (u.origin !== location.origin || !u.pathname.includes('/api/')) return real(input, init);
    const d = await seed, path = u.pathname.slice(u.pathname.indexOf('/api/')), method = (init.method || 'GET').toUpperCase(), q = u.searchParams;
    const body = (() => { try { return JSON.parse(init.body || '{}'); } catch { return {}; } })();
    let m;
    if (method === 'GET') {
      if (path === '/api/me') return json({ auth: false });
      if (path === '/api/state') return json(await state());
      if (path === '/api/settings') return json({ values: d.settings });
      if (path === '/api/moments') {
        const st = q.get('status') ? q.get('status').split(',') : null;
        return json(d.moments.filter((x) => (!st || st.includes(x.status)) && (!q.get('video') || x.video_url)).slice(0, +q.get('limit') || 200));
      }
      if ((m = path.match(/^\/api\/moments\/(\d+)$/))) return json(d.moments.find((x) => x.id === +m[1]) || {});
      if (path === '/api/accounts') return json({ accounts: d.accounts, youtube_client: true });
      if (path === '/api/posts') return json(d.posts);
      if (path === '/api/autopilot') {
        const queue = d.moments.filter((x) => x.video_url && x.status === 'approved').map((x) => ({ ...x, rank: x.virality?.virality_score })).sort((a, b) => b.rank - a.rank);
        return json({ on: true, min_score: d.settings.auto_approve_min_virality_twitch ?? 46, min_score_yt: d.settings.auto_approve_min_virality_yt ?? 46, max_age_h: d.settings.max_clip_age_hours ?? 12,
          accounts: d.accounts.filter((a) => a.enabled && a.platform !== 'export').map((a) => ({ platform: a.platform, name: a.name, next: nextSlots(a.slots, 2) })), queue });
      }
      if (path === '/api/channels') return json(d.channels);
      if (path === '/api/costs') return json(costs());
      if (path === '/api/stats') return json(machineWithHist());
      if (path === '/api/logs') return json(d.logs);
      if (path === '/api/director') return json(director(d));
      if (path === '/api/editor') return json(d.edits);
      if ((m = path.match(/^\/api\/editor\/(\d+)$/))) return json(d.edits.find((x) => x.id === +m[1]) || {});
      if (path === '/api/users') return json([]);
      if (path === '/api/youtube/cookies') return json({ present: true, ok: true });
      return json({});
    }
    if (path === '/api/settings' && method === 'PUT') { Object.assign(d.settings, body); return json(d.settings); }
    if (path === '/api/rescore') return json({ approved: 0, lowered: 0 });
    if (path === '/api/channels' && method === 'POST') { d.channels.unshift({ login: body.login, source: 'manual', enabled: true, priority: body.priority || 50, layout: 'auto', facecam: null }); return json({ login: body.login }); }
    if ((m = path.match(/^\/api\/channels\/([^/]+)$/))) {
      if (method === 'DELETE') d.channels = d.channels.filter((c) => c.login !== m[1]);
      else Object.assign(d.channels.find((c) => c.login === m[1]) || {}, body);
      return json({ ok: true });
    }
    if (/\/clip$/.test(path)) return json({ id: nextId++ });
    if (path === '/api/editor' && method === 'POST') {
      const p = { id: d.edits.length + 1, name: body.name || 'New edit', status: 'draft', aspect: '9:16', length: 45, look: 'auto', voiceover: true, files: [], links: [], guide: '', prompt: '', plan: {}, history: [], updated_at: now() };
      d.edits.unshift(p); return json({ id: p.id });
    }
    if ((m = path.match(/^\/api\/editor\/(\d+)(\/run)?$/))) {
      const p = d.edits.find((x) => x.id === +m[1]);
      if (method === 'DELETE') d.edits = d.edits.filter((x) => x !== p);
      else if (m[2]) p.error = 'This demo has no render server (GPU, AI keys), so it cannot make the edit. In the real app the AI plans, voices and renders it here.';
      else if (p) Object.assign(p, body, { updated_at: now() });
      return json({ ok: true });
    }
    if (path === '/api/director/plan') return json({ planned: 0 });
    return json({ ok: true });
  };
})();
