// Demo sandbox: stands in for the chat client's internal modules so the real engine.js can run with
// made-up quests. Nothing here talks to any server; every "request" is answered below.
(() => {
  const now = Date.now(), soon = new Date(now + 7 * 864e5).toISOString();
  const quest = (id, name, app, task, target, enrolled) => ({
    id, config: { configVersion: 2, expiresAt: soon, messages: { questName: name }, application: { id: 'app' + id, name: app }, taskConfigV2: { tasks: { [task]: { target } } } },
    userStatus: { enrolledAt: enrolled ? new Date(now - 36e5).toISOString() : null, completedAt: null, progress: {} },
  });
  const quests = new Map([
    quest('1001', 'Watch the Season 4 trailer', 'Nebula Racers', 'WATCH_VIDEO', 60, true),
    quest('1002', 'Play Starforge for 15 minutes', 'Starforge', 'PLAY_ON_DESKTOP', 900, true),
    quest('1003', 'Join a voice activity', 'Party Pack', 'PLAY_ACTIVITY', 30, true),
    quest('1004', 'Watch the launch video', 'Pixel Kart', 'WATCH_VIDEO', 45, false),
  ].map((q) => [q.id, q]));
  const taskOf = (q) => Object.keys(q.config.taskConfigV2.tasks)[0];
  const targetOf = (q) => q.config.taskConfigV2.tasks[taskOf(q)].target;
  const bump = (q, value) => {
    const t = taskOf(q);
    q.userStatus = { ...q.userStatus, progress: { ...q.userStatus.progress, [t]: { value: Math.min(value, targetOf(q)) } } };
    if (value >= targetOf(q)) setTimeout(() => { q.userStatus = { ...q.userStatus, completedAt: new Date().toISOString() }; }, 4000);
    return q.userStatus;
  };

  const subs = new Map();
  let ticker = null;
  class Dispatcher {
    flushWaitQueue() {}
    subscribe(type, fn) { (subs.get(type) || subs.set(type, new Set()).get(type)).add(fn); }
    unsubscribe(type, fn) { subs.get(type)?.delete(fn); }
    dispatch(ev) {
      if (ev.type !== 'RUNNING_GAMES_CHANGE') return;
      clearInterval(ticker);
      if (!ev.games?.length) return;
      // Pretend the client reports play time: one heartbeat a second, 60 s of progress each
      ticker = setInterval(() => {
        const q = [...quests.values()].find((x) => ['PLAY_ON_DESKTOP', 'STREAM_ON_DESKTOP'].includes(taskOf(x)) && x.userStatus.enrolledAt && !x.userStatus.completedAt);
        if (!q) return clearInterval(ticker);
        const status = bump(q, (q.userStatus.progress[taskOf(q)]?.value || 0) + 60);
        subs.get('QUESTS_SEND_HEARTBEAT_SUCCESS')?.forEach((fn) => fn({ questId: q.id, userStatus: status }));
      }, 1000);
    }
  }
  class QuestStore { get quests() { return quests; } getQuest(id) { return quests.get(id); } }
  class StreamStore { getStreamerActiveStreamMetadata() { return null; } }
  class ChannelStore { getAllThreadsForParent() { return []; } getSortedPrivateChannels() { return [{ id: '5550001' }]; } }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const Net = {
    async get({ url }) {
      await wait(200);
      const id = url.match(/application_ids=app(\d+)/)?.[1];
      const name = quests.get(id)?.config.application.name || 'Game';
      return { body: [{ name, executables: [{ os: 'win32', name: name.replace(/\W/g, '') + '.exe' }] }] };
    },
    async post({ url, body }) {
      await wait(150);
      const [, id, action] = url.match(/\/quests\/(\d+)\/([\w-]+)/) || [];
      const q = quests.get(id);
      if (!q) throw { status: 404, body: {} };
      if (action === 'enroll') { q.userStatus = { ...q.userStatus, enrolledAt: new Date().toISOString() }; return { body: q.userStatus }; }
      if (action === 'video-progress') return { body: bump(q, body.timestamp) };
      if (action === 'heartbeat') return { body: bump(q, (q.userStatus.progress[taskOf(q)]?.value || 0) + 10) };
      return { body: {} };
    },
  };
  const modules = {
    1: { exports: { A: new StreamStore() } },
    2: { exports: { Ay: { getRunningGames: () => [], getGameForPID: () => null } } },
    3: { exports: { A: new QuestStore() } },
    4: { exports: { A: new ChannelStore() } },
    5: { exports: { Ay: { getSFWDefaultChannel: () => null, getAllGuilds: () => ({}) } } },
    6: { exports: { h: new Dispatcher() } },
    7: { exports: { Bo: Net } },
  };
  const chunks = [];
  chunks.push = (chunk) => { const req = () => {}; req.c = modules; return chunk[2](req); };
  window.webpackChunkdiscord_app = chunks;
  window.DiscordNative = {}; // the engine checks this to know it is in the desktop client
})();
