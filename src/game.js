/* Rocket break: endless canvas toy. Hold to fire, the rocket steers toward the finger, collect "R" stickers. */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const box = $("game"), cv = $("cv");
if (!box || !cv) return;
const cx = cv.getContext("2d");
let W = 0, H = 0, dpr = 1, raf = 0, last = 0, score = 0, flown = false;
const R = { x: 0, y: 0, vx: 0, vy: 0, a: 0 }, inp = { hold: false, px: null, kl: false, kr: false };
let stars = [], coins = [], parts = [];
const size = () => {
 dpr = Math.min(devicePixelRatio || 1, 2); W = box.clientWidth; H = box.clientHeight;
 cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
 stars = Array.from({ length: Math.round(W * H / 5000) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.4 + .3, s: Math.random() * .6 + .2 }));
 R.x = Math.min(Math.max(R.x, 18), W - 18); R.y = Math.min(R.y, H - 40);
};
const coin = () => ({ x: 30 + Math.random() * (W - 60), y: 50 + Math.random() * (H - 150), r: 16, t: Math.random() * 6 });
function reset() { R.x = W / 2; R.y = H - 40; R.vx = 0; R.vy = 0; R.a = 0; coins = [coin(), coin(), coin()]; parts = []; }
function sticker(x, y, r, rot) {
 cx.save(); cx.translate(x, y); cx.rotate(rot); cx.fillStyle = "#ffd400"; cx.beginPath(); cx.roundRect(-r, -r * .8, r * 2, r * 1.6, 4); cx.fill();
 cx.fillStyle = "#d7191f"; cx.font = `900 ${r * 1.1}px Archivo,sans-serif`; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.fillText("R", 0, 1); cx.restore();
}
function rocket() {
 cx.save(); cx.translate(R.x, R.y); cx.rotate(R.a);
 cx.fillStyle = "#d7191f"; cx.beginPath(); cx.moveTo(-11, 14); cx.lineTo(-18, 26); cx.lineTo(-8, 22); cx.closePath(); cx.fill(); cx.beginPath(); cx.moveTo(11, 14); cx.lineTo(18, 26); cx.lineTo(8, 22); cx.closePath(); cx.fill();
 cx.fillStyle = "#f4f4f4"; cx.beginPath(); cx.moveTo(0, -30); cx.bezierCurveTo(13, -18, 13, 10, 9, 22); cx.lineTo(-9, 22); cx.bezierCurveTo(-13, 10, -13, -18, 0, -30); cx.fill();
 cx.fillStyle = "#d4d4d4"; cx.beginPath(); cx.moveTo(0, -30); cx.bezierCurveTo(13, -18, 13, 10, 9, 22); cx.lineTo(2, 22); cx.bezierCurveTo(6, 8, 6, -16, 0, -30); cx.fill();
 cx.fillStyle = "#d7191f"; cx.beginPath(); cx.moveTo(0, -30); cx.bezierCurveTo(6, -25, 8, -20, 9, -16); cx.lineTo(-9, -16); cx.bezierCurveTo(-8, -20, -6, -25, 0, -30); cx.fill();
 cx.fillStyle = "#ffd400"; cx.beginPath(); cx.arc(0, -3, 5.5, 0, 7); cx.fill(); cx.strokeStyle = "#161616"; cx.lineWidth = 2; cx.stroke();
 cx.fillStyle = "#161616"; cx.fillRect(-7, 21, 14, 4); cx.restore();
}
function draw(dt) {
 const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#0f0f12"); g.addColorStop(1, "#26221a"); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
 cx.fillStyle = "#fff"; for (const s of stars) { s.y += s.s * Math.max(0, -R.vy) * .02 + s.s * .15; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } cx.globalAlpha = .35 + s.s * .6; cx.beginPath(); cx.arc(s.x, s.y, s.r, 0, 7); cx.fill(); } cx.globalAlpha = 1;
 cx.fillStyle = "#2f2a20"; cx.fillRect(0, H - 12, W, 12); cx.fillStyle = "#ffd400"; for (let x = 0; x < W; x += 28) cx.fillRect(x, H - 12, 14, 3);
 for (const c of coins) { c.t += dt * 3; sticker(c.x, c.y + Math.sin(c.t) * 4, c.r, Math.sin(c.t * .7) * .15); }
 for (const p of parts) { cx.globalAlpha = Math.max(0, p.l); cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.r * p.l + 1, 0, 7); cx.fill(); } cx.globalAlpha = 1;
 rocket();
}
function loop(now) {
 const dt = Math.min(.033, (now - last) / 1000); last = now;
 let ta = R.a; if (inp.hold && inp.px != null) ta = Math.max(-.9, Math.min(.9, (inp.px - R.x) / (W * .35)));
 if (inp.kl) ta = R.a - 2.4 * dt; if (inp.kr) ta = R.a + 2.4 * dt; if (!inp.hold && !inp.kl && !inp.kr) ta = R.a * .98;
 R.a += (Math.max(-1, Math.min(1, ta)) - R.a) * Math.min(1, dt * 8);
 const th = inp.hold ? 620 : 0; R.vx += Math.sin(R.a) * th * dt; R.vy += (-Math.cos(R.a) * th + 360) * dt; R.vx *= .995; R.vy *= .995;
 R.x += R.vx * dt; R.y += R.vy * dt;
 if (R.x < 18) { R.x = 18; R.vx = Math.abs(R.vx) * .5; } if (R.x > W - 18) { R.x = W - 18; R.vx = -Math.abs(R.vx) * .5; }
 if (R.y < 32) { R.y = 32; R.vy = Math.abs(R.vy) * .3; } if (R.y > H - 40) { R.y = H - 40; R.vy = 0; R.vx *= .9; R.a *= .8; }
 if (inp.hold) for (let k = 0; k < 3; k++) { const sp = 120 + Math.random() * 120, ang = R.a + (Math.random() - .5) * .5; parts.push({ x: R.x - Math.sin(R.a) * 26, y: R.y + Math.cos(R.a) * 26, vx: -Math.sin(ang) * sp + R.vx * .3, vy: Math.cos(ang) * sp + R.vy * .3, l: 1, r: 4 + Math.random() * 3, c: Math.random() < .5 ? "#ffd400" : "#ff7a1a" }); }
 coins.forEach((c, i) => { if (Math.hypot(c.x - R.x, c.y - R.y) < c.r + 20) { score++; $("sc").textContent = score; for (let k = 0; k < 14; k++) { const a = Math.random() * 7, v = 60 + Math.random() * 120; parts.push({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, r: 3, c: "#ffd400" }); } coins[i] = coin(); } });
 for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt * 2.2; } parts = parts.filter(p => p.l > 0);
 draw(dt); raf = requestAnimationFrame(loop);
}
const pos = e => { const b = box.getBoundingClientRect(); inp.px = e.clientX - b.left; };
const fly = () => {
 if (flown) return;
 flown = true; $("hint").classList.add("gone");
 try { if (window.rsTrack) window.rsTrack("rocket_launch", {}); } catch (e) {}
};
box.addEventListener("pointerdown", e => { inp.hold = true; fly(); pos(e); box.setPointerCapture?.(e.pointerId); });
box.addEventListener("pointermove", e => { if (inp.hold) pos(e); });
const up = () => { inp.hold = false; inp.px = null; }; box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
addEventListener("keydown", e => {
 if (e.target.closest && e.target.closest("a,button,input,select,textarea")) return;
 if ([" ", "ArrowUp"].includes(e.key)) { e.preventDefault(); inp.hold = true; fly(); }
 if (e.key === "ArrowLeft") inp.kl = true; if (e.key === "ArrowRight") inp.kr = true;
});
addEventListener("keyup", e => { if ([" ", "ArrowUp"].includes(e.key)) inp.hold = false; if (e.key === "ArrowLeft") inp.kl = false; if (e.key === "ArrowRight") inp.kr = false; });
/* Pause when the tab is in the background */
document.addEventListener("visibilitychange", () => {
 if (document.hidden) { cancelAnimationFrame(raf); inp.hold = false; }
 else { last = performance.now(); raf = requestAnimationFrame(loop); }
});

size(); reset();
new ResizeObserver(() => size()).observe(box);
last = performance.now(); raf = requestAnimationFrame(loop);
})();
