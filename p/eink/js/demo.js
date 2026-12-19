// Portfolio demo: fake API so the dashboard opens without an account or backend.
(() => {
  localStorage.setItem('eink_token', 'demo');
  const now = Date.now();
  const settings = {
    displayMode: 0, viewType: 'both', duration: 60, customQuote: '', customImage: '',
    aiSettings: { quoteTypes: ['motivational', 'dark'], animeList: ['Death Note', 'Attack on Titan', 'Naruto'], temperature: 1, imageStyle: 'anime' },
    wifi: { ssid: 'Home-2.4G', password: '' },
  };
  const user = { email: 'demo@eink.local', deviceKey: 'demo-7f3a91', lastDeviceContact: new Date(now - 42000).toISOString(), settings };
  const ago = (s) => new Date(now - s * 1000).toISOString();
  const logs = [
    ['device', 'info', 'Frame displayed (296x128, 1-bit)', 40],
    ['server', 'info', 'Image dithered (Floyd-Steinberg) and packed', 44],
    ['server', 'info', 'AI image generated: Light Yagami, Death Note', 52],
    ['server', 'info', 'Quote picked: "I\'ll take a potato chip... and eat it!"', 55],
    ['device', 'info', 'Wi-Fi connected, RSSI -58 dBm', 61],
    ['device', 'info', 'Woke from deep sleep', 63],
  ].map(([source, level, message, s], id) => ({ id, source, level, message, createdAt: ago(s) }));
  const json = (d) => new Response(JSON.stringify(d), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const real = window.fetch.bind(window);
  window.fetch = async (url, opt = {}) => {
    const path = new URL(url, location.href).pathname;
    if (!path.startsWith('/api/')) return real(url, opt);
    if (path === '/api/preview') {
      const r = await real('./demo-preview.png');
      return new Response(await r.blob(), { status: 200, headers: { 'x-preview-at': String(now) } });
    }
    if (path === '/api/quote') return new Response("I'll take a potato chip... and eat it! - Light Yagami, Death Note");
    if (path === '/api/logs') return json({ logs });
    if (path === '/api/settings' && opt.method === 'PUT') { Object.assign(settings, JSON.parse(opt.body || '{}')); return json({ settings }); }
    if (path === '/api/settings') return json({ settings, deviceKey: user.deviceKey, lastDeviceContact: user.lastDeviceContact });
    if (path === '/api/generate') return json({ ok: true, quote: 'Demo mode: the real server generates a new frame here.' });
    return json({ user, token: 'demo', settings, ok: true });
  };
})();
