// Klaviatura (WASD / strelkalar) va telefon tugmalari
export function createInput() {
  const s = { gas: false, brake: false, left: false, right: false, handbrake: false, blinkL: false, blinkR: false, hazard: false, head: null };
  const map = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'handbrake' };
  addEventListener('keydown', (e) => { if (map[e.code]) { s[map[e.code]] = true; e.preventDefault(); } });
  // Q / E — chap / o'ng pavorot, H — avariya chiroqlari, L — faralar
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'KeyQ') { s.blinkL = !s.blinkL; s.blinkR = false; }
    if (e.code === 'KeyE') { s.blinkR = !s.blinkR; s.blinkL = false; }
    if (e.code === 'KeyH') s.hazard = !s.hazard;
    if (e.code === 'KeyL') s.head = !s.head;
  });
  addEventListener('keyup', (e) => { if (map[e.code]) s[map[e.code]] = false; });

  for (const b of document.querySelectorAll('#touch button')) {
    const k = b.dataset.k;
    const on = (v) => (e) => { e.preventDefault(); s[k] = v; b.classList.toggle('on', v); };
    b.addEventListener('pointerdown', on(true));
    b.addEventListener('pointerup', on(false));
    b.addEventListener('pointerleave', on(false));
    b.addEventListener('pointercancel', on(false));
  }
  return s;
}
