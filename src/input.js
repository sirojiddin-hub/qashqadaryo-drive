// Klaviatura (WASD / strelkalar) va telefon tugmalari
export function createInput() {
  const s = { gas: false, brake: false, left: false, right: false, handbrake: false };
  const map = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'handbrake' };
  addEventListener('keydown', (e) => { if (map[e.code]) { s[map[e.code]] = true; e.preventDefault(); } });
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
