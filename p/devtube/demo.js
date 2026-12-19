// Demo only: DevTube's real views rendered with sample data. No MongoDB, sign-in or Bunny CDN behind it.
(() => {
  const bar = document.createElement('div');
  bar.textContent = 'DevTube demo UI: not deployed. Pages rendered from the real templates with sample videos; sign-in and uploads are off.';
  bar.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:2147483647;padding:6px;text-align:center;background:#f5c518;color:#111;font:600 12px system-ui,sans-serif;pointer-events:none';
  document.documentElement.append(bar);
  const data = fetch('data.json').then((r) => r.json());
  const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
  const real = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const u = new URL(String(input), location.href);
    if (u.origin !== location.origin || !/^\/(api|channel|watch|comment)\//.test(u.pathname)) return real(input, init);
    const d = await data, page = +(u.searchParams.get('page') || 1);
    if (u.pathname === '/api/videos') return json({ items: page === 1 ? d.items : [] });
    if (u.pathname === '/api/shorts') return json({ items: [] });
    if (/\/comments$/.test(u.pathname)) return json(page === 1 ? d.comments : []);
    return json({ success: true });
  };
  // Map the app's own routes onto the static pages
  const map = (href) => {
    const u = new URL(href, location.href);
    if (u.origin !== location.origin) return null;
    if (u.pathname === '/') return 'index.html';
    if (u.pathname === '/watch') return `watch-${u.searchParams.get('v')}.html`;
    if (/^\/(channel|@)/.test(u.pathname)) return 'channel.html';
    if (/^\/p\/devtube\//.test(u.pathname)) return u.href;
    return '';
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank') return;
    const to = map(a.getAttribute('href'));
    if (to === null) return;
    e.preventDefault();
    if (to) location.href = to;
    else { bar.textContent = 'That page needs the real server (sign-in, studio, uploads). Try a video or the channel.'; }
  }, true);
})();
