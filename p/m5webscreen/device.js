// Demo only: no M5Stack here. A simulated device draws a 240x135 screen, encodes it to JPEG like the
// library does, and sends the frames over a stand-in WebSocket to the real viewer page.
(() => {
  const bar = document.createElement('div');
  bar.textContent = 'M5WebScreen demo: the real viewer, fed by a simulated M5StickC in your browser. With hardware it streams over Wi-Fi.';
  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;padding:6px;text-align:center;background:#f5c518;color:#111;font:600 12px system-ui,sans-serif;pointer-events:none';
  document.documentElement.append(bar);

  const W = 240, H = 135, screen = document.createElement('canvas');
  screen.width = W; screen.height = H;
  const g = screen.getContext('2d');
  const hist = [];
  let t0 = performance.now(), count = 0;
  function draw(t) {
    const s = (t - t0) / 1000;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1e88e5'; g.fillRect(0, 0, W, 18);
    g.fillStyle = '#fff'; g.font = 'bold 11px monospace'; g.fillText('M5StickC Plus  WiFi ●', 6, 13);
    g.fillText(new Date().toLocaleTimeString('en-GB'), W - 62, 13);
    const ax = Math.sin(s * 2.1) * 0.8 + Math.sin(s * 5.3) * 0.15;
    hist.push(ax); if (hist.length > 140) hist.shift();
    g.strokeStyle = '#333'; g.strokeRect(6, 26, 140, 70);
    g.strokeStyle = '#00e676'; g.beginPath();
    hist.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](6 + i, 61 - v * 30)); g.stroke();
    g.fillStyle = '#aaa'; g.font = '10px monospace'; g.fillText('IMU accel X', 8, 106);
    g.fillStyle = '#fff'; g.font = 'bold 22px monospace'; g.fillText(`${(ax * 9.81).toFixed(2)}`, 156, 52);
    g.font = '10px monospace'; g.fillStyle = '#aaa'; g.fillText('m/s²', 158, 64);
    g.fillStyle = '#ffca28'; g.font = 'bold 16px monospace'; g.fillText(`#${String(++count).padStart(5, '0')}`, 156, 92);
    const batt = 86 - Math.floor(s / 30);
    g.fillStyle = '#666'; g.fillRect(156, 108, 60, 12); g.fillStyle = '#43a047'; g.fillRect(157, 109, 58 * batt / 100, 10);
    g.fillStyle = '#fff'; g.font = '9px monospace'; g.fillText(`${batt}%`, 220, 118);
  }
  window.WebSocket = class {
    constructor() {
      this.readyState = 0;
      setTimeout(() => {
        this.readyState = 1; this.onopen?.();
        const tick = () => {
          if (this.readyState !== 1) return;
          draw(performance.now());
          screen.toBlob((b) => b?.arrayBuffer().then((data) => this.onmessage?.({ data })), 'image/jpeg', 0.7);
          setTimeout(tick, 1000 / 15);
        };
        tick();
      }, 400);
    }
    send() {}
    close() { this.readyState = 3; this.onclose?.(); }
  };
})();
