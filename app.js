/* ------- settings: the only lines you need to edit ------- */
const CONFIG = {
  sheetUrl: "",    // Google Apps Script web-app URL (ends in /exec). See SETUP.md
  instagram: ""    // full link to Dottie's Instagram page
};

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} } };

/* ------- sound (only ever after a tap) ------- */
let sound = true, ac, talking;
$("#sound").onclick = e => { sound = !sound; const b = e.currentTarget; b.setAttribute("aria-pressed", sound); b.setAttribute("aria-label", sound ? "Sounds on" : "Sounds off"); if (!sound && talking) talking.pause() };
const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];
function note(i, type = "triangle", len = .35, vol = .16) {
  if (!sound) return;
  try {
    ac ||= new (window.AudioContext || webkitAudioContext)(); ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.value = 392 * 2 ** (scale[Math.min(i, 13)] / 12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
  } catch {}
}
const tune = (...n) => n.forEach((x, i) => setTimeout(() => note(x), i * 95));
function say(name, clip) {
  clips[clip]?.talk();
  if (talking) talking.pause();
  if (!sound) return;
  talking = new Audio(`voice/${name}.m4a`); talking.play().catch(() => {});
}

/* ------- transparent character clips -------
   Each mp4 holds colour on top and a matte below; WebGL joins them, so it works in every browser. */
const clips = {};
function makeClip(el) {
  const name = el.dataset.clip, img = $("img", el), v = document.createElement("video"), c = document.createElement("canvas");
  c.width = img.getAttribute("width"); c.height = img.getAttribute("height");
  const gl = c.getContext("webgl", { premultipliedAlpha: true, alpha: true }); if (!gl) return;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a;varying vec2 u;void main(){u=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}"));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D t;varying vec2 u;void main(){float y=clamp(u.y,.002,.998)*.5;vec3 c=texture2D(t,vec2(u.x,y)).rgb;float a=smoothstep(.05,.95,texture2D(t,vec2(u.x,y+.5)).r);gl_FragColor=vec4(c*a,a);}"));
  gl.linkProgram(p); gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, "a"); const loc = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, x] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
  const t = "talk" in el.dataset ? document.createElement("video") : null; // v: quiet and smiling, t: talking (only after a tap)
  for (const [x, src] of [[v, el.dataset.idle || name + "-idle"], [t, name + "-talk"]]) if (x) {
    x.muted = x.playsInline = true; x.loop = x === v; x.setAttribute("muted", ""); x.setAttribute("playsinline", ""); x.preload = "auto"; x.src = `clips/${src}.mp4`;
    x.style.cssText = "position:absolute;width:2px;height:2px;opacity:.01;pointer-events:none"; el.append(x);
  }
  el.append(c);
  let last = -1;
  const draw = () => {
    const s = o.cur;
    if (s.readyState >= 2 && !s.seeking && s.currentTime !== last) {
      last = s.currentTime;
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, s); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); el.classList.add("live") } catch { return }
    }
    if (o.on) requestAnimationFrame(draw);
  };
  const o = clips[name] = { cur: v, on: false, start() { if (this.on) return; this.on = true; v.play().catch(() => {}); draw() }, stop() { this.on = false; v.pause(); this.quiet() },
    quiet() { t?.pause(); this.cur = v; if (this.on) v.play().catch(() => {}) },
    talk() { if (!t) return; t.currentTime = 0; t.play().then(() => { this.cur = t; v.pause() }).catch(() => {}) } };
  if (t) t.onended = () => o.quiet();
}
if (!calm) {
  const near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { near.unobserve(e.target); makeClip(e.target); seen.observe(e.target) } }), { rootMargin: "700px" });
  const seen = new IntersectionObserver(es => es.forEach(e => { const c = clips[e.target.dataset.clip]; if (c) e.isIntersecting ? (e.target.dataset.clip === "hello" && !heroReady ? 0 : c.start()) : c.stop() }));
  $$(".clip").forEach(e => near.observe(e));
  const auto = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()), { threshold: .2 });
  $$("video[data-auto]").forEach(v => auto.observe(v));
} else $$("video[data-auto]").forEach(v => v.preload = "metadata");
let heroReady = false;
setTimeout(() => { heroReady = true; $("#hero").classList.add("ready"); if (scrollY < innerHeight) clips.hello?.start() }, 2550);

/* ------- specks of paper ------- */
function burst(host, x, y, cols = ["#ffc93c", "#d81b60", "#fffdf6", "#2fa9bd"], n = 16) {
  if (calm) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("i"); s.className = "speck"; s.style.cssText = `left:${x}px;top:${y}px;background:${cols[i % cols.length]}`; host.append(s);
    const a = Math.random() * 6.28, d = 60 + Math.random() * 130;
    s.animate([{ transform: "none" }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 60}px) scale(1.100)`, offset: .45 }, { transform: `translate(${Math.cos(a) * d * 1.3}px,${Math.sin(a) * d + 120}px) scale(.2)`, opacity: 0 }], { duration: 900 + Math.random() * 500, easing: "ease-out" }).onfinish = () => s.remove();
  }
}
const at = (host, el, fy = .5) => { const h = host.getBoundingClientRect(), r = el.getBoundingClientRect(); return [r.left + r.width / 2 - h.left, r.top + r.height * fy - h.top] };

/* ------- hero art ------- */
{
  let t = ""; const P = (r, d) => [200 + r * Math.cos(d * Math.PI / 180), 200 - r * Math.sin(d * Math.PI / 180)].map(n => n.toFixed(1)).join(" ");
  for (let d = 0; d <= 180; d += 5) t += `M${P(188, d)}L${P(d % 10 ? 176 : 166, d)}`;
  let nums = ""; for (let d = 20; d <= 160; d += 20) { const [x, y] = P(148, d).split(" "); nums += `<text x="${x}" y="${y}" transform="rotate(${90 - d} ${x} ${y})">${d}</text>` }
  $("#sunsvg").innerHTML = `<path d="M8 206A192 192 0 0 1 392 206V214H8Z" fill="#d98a10" opacity=".35"/><path fill-rule="evenodd" d="M8 200A192 192 0 0 1 392 200V208H8ZM112 186H288A88 88 0 0 0 112 186Z" fill="#ffc93c"/><path d="${t}" stroke="#a65f00" stroke-width="3" stroke-linecap="round"/><g font-family="Baloo 2" font-weight="800" font-size="17" fill="#a65f00" text-anchor="middle">${nums}</g><path d="M200 200L${P(112, 90)}" stroke="#a65f00" stroke-width="3"/>`;
  let r = ""; for (let i = 0; i <= 48; i++) r += `M${20 + i * 10} 36v${i % 10 ? (i % 5 ? 10 : 16) : 24}`;
  let n = ""; for (let i = 0; i < 5; i++) n += `<text x="${20 + i * 100 + (i ? 0 : 6)}" y="80">${i}</text>`;
  $("#rulersvg").innerHTML = `<path d="M70 80h34v90H70zM330 80h34v90h-34z" fill="#f28fb0"/><path d="M70 122h34v50H70zM330 122h34v50h-34z" fill="#5a86c9"/><path d="M4 44H520V98H4Z" fill="#063f50" opacity=".2"/><path d="M4 34H520V88H4Z" fill="#f2c27e"/><path d="${r}" stroke="#7b4a1f" stroke-width="3"/><g font-family="Baloo 2" font-weight="800" font-size="20" fill="#7b4a1f" text-anchor="middle">${n}</g>`;
  $$(".title b").forEach((b, i) => { b.style.setProperty("--i", i); b.onpointerenter = () => { b.classList.remove("boing"); void b.offsetWidth; b.style.animationDelay = "0s"; b.classList.add("boing") } });
}
const hi = () => { calmDown(); say("hello", "hello"); burst($("#hero"), ...at($("#hero"), $("#hello"), .35)) };
$("#hello2").onclick = hi;
$("#hello").onclick = e => { // taps beside her belong to the sun behind her
  const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  let otter = true; const v = clips.hello?.cur;
  if (e.detail && v?.readyState >= 2) { // look up the tapped pixel in the matte (lower half of the video)
    const c = document.createElement("canvas"); c.width = c.height = 1; const g = c.getContext("2d"), h = v.videoHeight / 2;
    g.drawImage(v, clamp(x, 0, .99) * v.videoWidth, h + clamp(y, 0, .99) * h, 1, 1, 0, 0, 1, 1); otter = g.getImageData(0, 0, 1, 1).data[0] > 90;
  }
  otter || y > .8 ? hi() : $(".sun").click();
};
$("#pip").onclick = () => { calmDown(); say("pip", "pip") };
$("#friends").onclick = () => say("dotdot", "duo");

/* ------- tricks while nobody is tapping (mouth always shut) ------- */
const live = new Set(), body = $("#hello .clip"), pipBody = $("#pip .clip"), toy = $("#toy");
const act = (el, frames, opt) => { const a = el.animate(frames, opt); live.add(a); a.onfinish = a.oncancel = () => live.delete(a); return a.finished.catch(() => {}) };
let turn = 0; // changes when she is interrupted, so late splashes don't fire
function calmDown() { turn++; const all = [...live]; live.clear(); all.forEach(a => a.cancel()) }
function splash(el, n = 14) { const h = $("#hero"), [x] = at(h, el), y = $(".hero .w2").getBoundingClientRect().top - h.getBoundingClientRect().top + 14; for (const k of [-.24, .24]) burst(h, x + k * el.offsetWidth, el === pipBody ? y + 50 : y, ["#fff", "#c9f1f7", "#5cc6d6"], n / 2) }
const later = (ms, fn) => { const t = turn; setTimeout(() => t === turn && fn(), ms) };
const tricks = {
  hop() {
    later(560, () => splash(body)); later(1160, () => splash(body)); later(700, () => act(pipBody, [{ transform: "none" }, { transform: "translateY(-22%) rotate(-6deg)" }, { transform: "none" }], { duration: 480, easing: "ease-in-out" }));
    const up = "cubic-bezier(.2,.7,.4,1)", dn = "cubic-bezier(.6,0,.8,.4)";
    return act(body, [{ transform: "none", easing: up }, { transform: "scale(1.04,.94) translateY(3%)", offset: .12, easing: up }, { transform: "translateY(-11%) rotate(-3deg)", offset: .28, easing: dn }, { transform: "scale(1.05,.93) translateY(4%)", offset: .45, easing: up }, { transform: "translateY(-11%) rotate(3deg)", offset: .62, easing: dn }, { transform: "scale(1.05,.93) translateY(4%)", offset: .82 }, { transform: "none" }], { duration: 1350 });
  },
  peekaboo() {
    later(420, () => splash(body, 20)); later(3150, () => splash(body, 24));
    return act(body, [{ transform: "none", easing: "ease-out" }, { transform: "translateY(-6%)", offset: .05, easing: "ease-in" }, { transform: "translateY(104%)", offset: .16 }, { transform: "translateY(104%)", offset: .34, easing: "ease-out" }, { transform: "translateY(46%) rotate(-3deg)", offset: .42 }, { transform: "translateY(46%) rotate(3deg)", offset: .6, easing: "ease-in" }, { transform: "translateY(80%)", offset: .7, easing: "cubic-bezier(.2,1.2,.4,1)" }, { transform: "translateY(-9%)", offset: .82, easing: "ease-in-out" }, { transform: "translateY(2%)", offset: .92 }, { transform: "none" }], { duration: 4300 });
  },
  juggle() {
    const up = "cubic-bezier(.15,.6,.45,1)", dn = "cubic-bezier(.55,0,.85,.4)", k = (x, y, r, o, e) => ({ left: x + "%", top: y + "%", transform: `translate(-50%,-50%) rotate(${r}deg)`, offset: o, easing: e, opacity: 1 });
    [.3, .5, .7].forEach((o, i) => later(o * 3600, () => act(body, [{ transform: "none" }, { transform: `translateY(1.5%) rotate(${i % 2 ? 1.5 : -1.5}deg)` }, { transform: "none" }], { duration: 260 })));
    return act(toy, [k(13, 112, 0, 0, up), k(11, 14, 330, .16, dn), k(9, 56, 540, .3, up), k(10, 12, 800, .4, dn), k(9, 56, 1080, .5, up), k(8, 8, 1340, .6, dn), k(9, 56, 1620, .7, up), k(14, 16, 1900, .82, dn), k(17, 116, 2200, 1, "linear")], { duration: 3600 });
  }
};
function pipTrick() {
  const h = $("#hero"); later(900, () => { for (let i = 0; i < 7; i++) later(i * 130, () => { const [x, y] = at(h, $("#pip"), .5), b = document.createElement("i"); b.className = "speck bubble"; b.style.cssText = `left:${x - 14 + Math.random() * 28}px;top:${y}px`; h.append(b); b.animate([{ transform: "scale(.3)", opacity: .9 }, { transform: `translate(${Math.random() * 30 - 15}px,-90px) scale(1.3)`, opacity: 0 }], { duration: 1300, easing: "ease-out" }).onfinish = () => b.remove() }) });
  return act(pipBody, [{ transform: "none", easing: "ease-in" }, { transform: "translateY(85%)", offset: .16 }, { transform: "translateY(85%)", offset: .6, easing: "cubic-bezier(.2,1.3,.4,1)" }, { transform: "translateY(-14%)", offset: .78 }, { transform: "none" }], { duration: 3200 });
}
if (!calm) {
  const order = ["hop", "juggle", "peekaboo"]; let i = 0;
  const resting = () => heroReady && !document.hidden && clips.hello?.on && !/talk/.test(clips.hello.cur.src) && !/talk/.test(clips.pip?.cur.src) && !live.size;
  const next = async () => { if (resting()) { await tricks[order[i++ % 3]](); if (i % 3 === 2) later(1500, () => resting() && pipTrick()) } setTimeout(next, 4200 + Math.random() * 2200) };
  setTimeout(next, 4800);
}

/* find five things */
{
  const hero = $("#hero"), pips = $$("#pips i"), msg = $("#huntmsg"); let n = 0;
  $$(".find").forEach(b => b.onclick = () => {
    const [x, y] = at(hero, b, 0), tip = document.createElement("div");
    tip.className = "note"; tip.textContent = b.dataset.note; tip.style.left = clamp(x, 130, hero.clientWidth - 130) + "px"; tip.style.top = Math.max(150, y - 6) + "px"; hero.append(tip); setTimeout(() => tip.remove(), 2600);
    b.classList.remove("got"); void b.offsetWidth; b.classList.add("got");
    if (b.dataset.ok) return note(2);
    b.dataset.ok = 1; pips[n++].classList.add("on"); burst(hero, ...at(hero, b)); note(n + 1);
    msg.textContent = n < 5 ? `${b.dataset.note} ${5 - n} to go.` : "You found all five. Clever otter!";
    if (n === 5) setTimeout(() => { tune(0, 2, 3, 5, 7); setTimeout(() => say("dotdot"), 700); for (let i = 0; i < 5; i++) setTimeout(() => burst(hero, Math.random() * hero.clientWidth, hero.clientHeight * .35, undefined, 20), i * 160) }, 500);
  });
}

/* eraser fish */
if (!calm) $(".shoal").innerHTML = [[8, 90, 26, -4], [30, 64, 34, -20], [47, 120, 30, -13], [66, 74, 22, -9], [88, 100, 38, -30]].map(([y, w, t, d], i) => `<div class="fish" style="top:${y}%;--w:${w}px;--t:${t}s;--d:${d}s"><svg viewBox="0 0 130 70"><path d="M30 35L2 10 8 35 2 60Z" fill="${i % 2 ? "#5a86c9" : "#f28fb0"}"/><path d="M36 8H108Q122 8 126 22L128 46Q128 60 114 60H36Q24 60 24 48V20Q24 8 36 8Z" fill="#f28fb0"/><path d="M36 8H66L56 60H36Q24 60 24 48V20Q24 8 36 8Z" fill="#5a86c9"/><circle cx="104" cy="28" r="7" fill="#4a2718"/><circle cx="106" cy="26" r="2.500" fill="#fff"/><path d="M106 44q8 3 13-3" fill="none" stroke="#4a2718" stroke-width="4" stroke-linecap="round"/></svg></div>`).join("");

/* ------- stories ------- */
{
  const dlg = $("#player"), pv = $("video", dlg);
  $$(".reel").forEach(b => {
    const src = `reels/${b.dataset.reel}.mp4`; let v;
    b.onpointerenter = e => { if (e.pointerType !== "mouse" || calm) return; if (!v) { v = document.createElement("video"); v.muted = v.loop = v.playsInline = true; v.src = src; v.style.opacity = 0; v.onplaying = () => v.style.opacity = 1; $(".frame", b).append(v) } v.play().catch(() => {}) };
    b.onpointerleave = () => v?.pause();
    b.onclick = () => { v?.pause(); talking?.pause(); pv.src = src; pv.setAttribute("aria-label", $("b", b).textContent); dlg.showModal(); pv.play().catch(() => {}) };
  });
  dlg.onclose = () => { pv.pause(); pv.removeAttribute("src"); pv.load() };
  $("#close").onclick = () => dlg.close(); dlg.onclick = e => { if (e.target === dlg) dlg.close() }; pv.onended = () => dlg.close();
}

/* ------- join the dots ------- */
{
  const NS = "http://www.w3.org/2000/svg", board = $("#board"), msg = $("#drawmsg"), next = $("#nextpic");
  const cols = [["Strawberry red", "#e2334a"], ["Bow pink", "#ec5c98"], ["Orange", "#f5822a"], ["Sunny yellow", "#f7b917"], ["Frog green", "#52ae3d"], ["Pond blue", "#2a9fd0"], ["Plum", "#7b4bb0"], ["Otter brown", "#8a4b2a"]];
  const eye = (x, y, r = 11) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#4a2718"/><circle cx="${x + r * .3}" cy="${y - r * .35}" r="${r * .35}" fill="#fff"/>`;
  const smile = (x, y, w = 26) => `<path d="M${x - w} ${y}Q${x} ${y + w} ${x + w} ${y}" fill="none" stroke="#4a2718" stroke-width="7" stroke-linecap="round"/>`;
  const pics = [
    { name: "a fish", col: 5, pts: [[120, 120], [205, 190], [290, 105], [400, 90], [505, 160], [545, 225], [495, 300], [390, 355], [285, 335], [205, 260], [120, 330], [150, 225]], x: eye(455, 190, 14) + smile(480, 245, 20) + `<path d="M330 170q-40 55 0 110M385 180q-34 45 0 88" fill="none" stroke="#fffdf6" stroke-width="8" stroke-linecap="round"/>` },
    { name: "Dottie’s bow", col: 1, pts: [[265, 175], [150, 80], [80, 130], [70, 260], [130, 350], [265, 260], [335, 260], [470, 350], [530, 260], [520, 130], [450, 80], [335, 175]], x: `<rect x="258" y="168" width="84" height="98" rx="26" fill="#d81b60"/><path d="M120 170q50 30 120 40M120 270q50-20 120-40M480 170q-50 30-120 40M480 270q-50-20-120-40" fill="none" stroke="#fffdf6" stroke-width="8" stroke-linecap="round"/>` },
    { name: "a star", col: 3, pts: [[300, 40], [352, 158], [480, 170], [384, 256], [412, 382], [300, 316], [188, 382], [216, 256], [120, 170], [248, 158]], x: eye(268, 215) + eye(332, 215) + smile(300, 245) },
    { name: "a boat", col: 0, pts: [[300, 40], [420, 230], [540, 240], [470, 370], [130, 370], [60, 240], [285, 230]], x: `<path d="M75 262H525" stroke="#fffdf6" stroke-width="9"/>` + eye(250, 305) + eye(350, 305) + smile(300, 322, 20) }
  ];
  let k = 0, i = 0, cr = 5, down = false;
  $("#crayons").innerHTML = cols.map(([n, c], j) => `<button role="radio" aria-label="${n}" data-j="${j}"><svg viewBox="0 0 46 112"><path d="M4 112V38L15 4Q23-2 31 4L42 38V112Z" fill="${c}"/><path d="M4 44H42M4 54H42" stroke="#0003" stroke-width="4"/><path d="M31 6L42 38V112H33V38Z" fill="#0000001c"/><g fill="#fff6">${[66, 77, 88, 99].map(y => `<circle cx="13" cy="${y}" r="3"/><circle cx="22" cy="${y}" r="3"/><circle cx="31" cy="${y}" r="3"/>`).join("")}</g></svg></button>`).join("");
  const crs = $$("#crayons button"), pick = j => { cr = j; board.style.setProperty("--cr", cols[j][1]); crs.forEach((b, x) => { b.setAttribute("aria-checked", x === j); b.tabIndex = x === j ? 0 : -1 }) };
  radios(crs, j => { pick(j); note(j) });
  const D = (p, z) => "M" + p.map(q => q.join(" ")).join("L") + (z ? "Z" : "");
  function load() {
    const p = pics[k]; i = 0; board.classList.remove("done"); next.classList.remove("show"); pick(p.col);
    $("#guide").setAttribute("d", D(p.pts, 1)); $("#shapeclip path").setAttribute("d", D(p.pts, 1)); $("#line").setAttribute("d", ""); $("#live").setAttribute("d", ""); $("#extra").innerHTML = p.x; $("#fill").innerHTML = "";
    const cx = p.pts.reduce((a, q) => a + q[0], 0) / p.pts.length, cy = p.pts.reduce((a, q) => a + q[1], 0) / p.pts.length;
    $("#dots").innerHTML = p.pts.map(([x, y], j) => { const l = Math.hypot(x - cx, y - cy) || 1; return `<g data-j="${j}" role="button" aria-label="Dot ${j + 1}"><circle class="h" cx="${x}" cy="${y}" r="34"/><circle class="c" cx="${x}" cy="${y}" r="9"/><text x="${x + (x - cx) / l * 30}" y="${y + (y - cy) / l * 28 + 8}">${j + 1}</text></g>` }).join("");
    mark();
  }
  const mark = () => $$("#dots g").forEach((g, j) => { g.classList.toggle("ok", j < i); g.classList.toggle("nx", j === i); g.setAttribute("tabindex", j === i ? 0 : -1) });
  function hit(j) {
    const p = pics[k]; if (j !== i || i >= p.pts.length) return;
    i++; note(i - 1); $("#line").setAttribute("d", D(p.pts.slice(0, i))); mark();
    if (i === p.pts.length) finish(); else msg.textContent = `${i}! Now find ${i + 1}.`;
  }
  function finish() {
    down = false; $("#live").setAttribute("d", ""); $("#line").setAttribute("d", D(pics[k].pts, 1));
    let z = "M20 60"; for (let y = 60, s = 0; y < 760; y += 17, s ^= 1) z += s ? `L-40 ${y}` : `L640 ${y - 250}`;
    const f = document.createElementNS(NS, "path"); f.setAttribute("d", z); f.setAttribute("style", `fill:none;stroke:${cols[cr][1]};stroke-width:19;stroke-linejoin:round`); f.setAttribute("filter", "url(#wax)"); $("#fill").append(f);
    const L = f.getTotalLength(); f.style.strokeDasharray = L;
    if (!calm) f.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 1500, easing: "linear" });
    board.classList.add("done"); msg.textContent = `Look, it’s ${pics[k].name}!`; next.classList.add("show"); setTimeout(() => tune(0, 2, 4, 5), 350);
    const h = $("#draw"); burst(h, ...at(h, board));
  }
  const pt = e => { const m = board.getScreenCTM().inverse(); return [e.clientX * m.a + m.e, e.clientY * m.d + m.f] };
  const test = ([x, y]) => { const q = pics[k].pts[i]; if (q && Math.hypot(q[0] - x, q[1] - y) < 34) hit(i) };
  board.onpointerdown = e => { if (board.classList.contains("done")) return; down = true; try { board.setPointerCapture(e.pointerId) } catch {} test(pt(e)) };
  board.onpointermove = e => { if (!down || !i || i >= pics[k].pts.length) return; const q = pt(e); $("#live").setAttribute("d", D([pics[k].pts[i - 1], q])); test(q) };
  board.onpointerup = board.onpointercancel = () => { down = false; $("#live").setAttribute("d", "") };
  // while a finger is on the picture, draw instead of scrolling
  board.addEventListener("touchmove", e => { if (down) e.preventDefault() }, { passive: false });
  board.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { const g = e.target.closest("g[data-j]"); if (g) { e.preventDefault(); hit(+g.dataset.j); $("#dots .nx")?.focus() } } };
  next.onclick = () => { k = (k + 1) % pics.length; load(); msg.textContent = "Pick a crayon, then start at number 1." };
  load();
}
function radios(bs, fn) { bs.forEach((b, i) => { b.onclick = () => fn(i); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const j = (i + d + bs.length) % bs.length; bs[j].focus(); fn(j) } } }) }

/* ------- handwriting loops ------- */
const ink = $("#loopink"), pen = $("#pencil"), book = $("#copybook"); let inkL = 1, wide = null;
function loops() {
  const w = innerWidth > 800; if (w === wide) return; wide = w;
  const W = w ? 1200 : 560, n = w ? 9 : 4, a = w ? 90 : 70, step = (W - 2 * a - 60) / n; book.setAttribute("viewBox", `0 0 ${W} 340`);
  let d = ""; for (let s = 0; s <= n * 48; s++) { const t = s / 48 * 6.2832; d += `${s ? "L" : "M"}${(a + step * s / 48 - Math.sin(t) * step * .42).toFixed(1)} ${(175 + Math.cos(t) * 114).toFixed(1)}` }
  ink.setAttribute("d", d); $("#loopdots").setAttribute("d", d); inkL = ink.getTotalLength(); ink.style.strokeDasharray = inkL;
}

/* ------- unicorn ------- */
const uni = $("#unicorn"), road = $("#road"); let push = 0, vel = 0, drag = null, moved = 0;
uni.onpointerdown = e => { drag = e.clientX; moved = 0; vel = 0; uni.setPointerCapture(e.pointerId) };
uni.onpointermove = e => { if (drag === null) return; vel = e.clientX - drag; push += vel; moved += Math.abs(vel); drag = e.clientX; tick() };
uni.onpointerup = uni.onpointercancel = () => { if (drag === null) return; drag = null; if (moved < 6) vel = -26; tune(4, 3, 2); const u = $(".uni"), [x, y] = at(u, uni, .72); burst(u, x + 20, y, ["#f0c794", "#d81b60", "#e8b27a", "#f7d9b0"], 14); (function roll() { push += vel; vel *= .93; tick(); if (Math.abs(vel) > .3 && drag === null) requestAnimationFrame(roll) })() };

/* ------- ludo ------- */
{
  const tr = $("#track"), cube = $(".cube"), g = $("#gmsg"), N = 18; let pos = 0, busy = false, sx = 0, sy = 0;
  tr.innerHTML = "<i></i>".repeat(N); const cells = [...tr.children], paint = () => cells.forEach((c, i) => { c.className = i === pos ? "at" : i < pos ? "p" : "" }); paint();
  const spots = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const face = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
  const tf = { 1: "", 2: "rotateY(90deg)", 3: "rotateX(90deg)", 4: "rotateX(-90deg)", 5: "rotateY(-90deg)", 6: "rotateY(180deg)" };
  cube.innerHTML = Object.entries(spots).map(([n, s]) => `<i style="transform:${tf[n]} translateZ(35px)">${s.map(q => `<u style="grid-area:${Math.ceil(q / 3)}/${(q - 1) % 3 + 1}"></u>`).join("")}</i>`).join("");
  $("#die").onclick = () => {
    if (busy) return; busy = true; if (pos === N - 1) { pos = 0; paint() }
    const r = 1 + Math.floor(Math.random() * 6); sx += 360; sy += 720; cube.style.transform = `rotateX(${sx + face[r][0] - 14}deg) rotateY(${sy + face[r][1] - (r === 3 || r === 4 ? 0 : 14)}deg)`; g.textContent = "Rolling…"; note(1, "square", .08, .05); setTimeout(() => note(3, "square", .08, .05), 180);
    setTimeout(() => { let left = r; const hop = () => { if (!left || pos === N - 1) { busy = false; if (pos === N - 1) { g.textContent = "Home! Roll again to restart."; tune(0, 2, 4, 5); burst($(".ludo"), ...at($(".ludo"), tr)) } else g.textContent = `${r}! ${r === 1 ? "One hop" : r + " hops"}. ${N - 1 - pos} to go.`; return } left--; pos++; paint(); note(Math.min(pos, 13)); setTimeout(hop, 190) }; hop() }, 900);
  };
}

/* ------- torch ------- */
const night = $("#night"); let beam = 0, held = false;
night.onpointermove = night.onpointerdown = e => { held = true; const r = night.getBoundingClientRect(); night.style.setProperty("--x", e.clientX - r.left + "px"); night.style.setProperty("--y", e.clientY - r.top + "px") };
if (!calm) new IntersectionObserver(es => { const on = es[0].isIntersecting; cancelAnimationFrame(beam); if (!on) { held = false; return } const go = t => { if (!held) { const m = innerWidth < 800, w = night.clientWidth, h = night.clientHeight; night.style.setProperty("--x", w * ((m ? .42 : .5) + (m ? .3 : .28) * Math.sin(t / 1700)) + "px"); night.style.setProperty("--y", h * ((m ? .36 : .62) + .1 * Math.sin(t / 1100)) + "px") } beam = requestAnimationFrame(go) }; beam = requestAnimationFrame(go) }).observe(night);

/* ------- flavours ------- */
{
  const F = [
    ["Filter Coffee", "#edcfa6", "#5b2f17", `<path d="M40 214H180L168 236H52Z" fill="#c8a24a"/><path d="M60 214L50 150H170L160 214Z" fill="#e3c069"/><path d="M70 60H150L142 176H78Z" fill="#d9b04f"/><path d="M70 60H150L146 118H74Z" fill="#7a4326"/><path d="M70 60H150L149 82H71Z" fill="#fff3dc"/><path d="M66 52H154V66H66Z" fill="#edce82"/><path d="M84 84L90 168" stroke="#f3dd9f" stroke-width="7"/>`, 1],
    ["Assam Tea", "#f8d3a4", "#a8480f", `<path d="M66 60H154L142 224H78Z" fill="#fff8" stroke="#fffdf6" stroke-width="6"/><path d="M71 92H149L140 216H80Z" fill="#c8641d"/><path d="M71 92H149L148 106H72Z" fill="#e59a55"/><path d="M86 118V206M103 118V208M120 118V208M136 118V206" stroke="#e08a45" stroke-width="5"/>`, 1],
    ["Aam", "#ffe58a", "#d96a00", `<path d="M120 44C190 40 216 120 186 180 160 232 84 236 50 190 26 150 58 128 72 96 82 66 96 46 120 44Z" fill="#ffab1f"/><path d="M120 44C190 40 216 120 186 180 176 200 160 214 142 220 190 160 170 80 120 44Z" fill="#f47b20"/><path d="M118 46Q116 26 128 14" stroke="#7b4a1f" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M126 30Q160 0 196 22 168 48 126 30Z" fill="#4fa53a"/>`],
    ["Litchi", "#ffd3da", "#c22347", `<g><circle cx="86" cy="160" r="60" fill="#d93a57"/><g fill="#b32442">${[[60, 130], [90, 118], [116, 140], [52, 162], [82, 152], [110, 176], [64, 190], [92, 196]].map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="7"/>`).join("")}</g></g><circle cx="162" cy="166" r="52" fill="#fff4f1"/><path d="M110 166A52 52 0 0 0 214 166L200 176 186 164 172 178 158 164 142 178 126 164Z" fill="#d93a57"/><path d="M90 102Q110 50 150 34" stroke="#7b4a1f" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M112 66Q70 30 48 56 76 84 112 66Z" fill="#4fa53a"/>`],
    ["Narangi", "#ffd09a", "#d94f00", `<circle cx="120" cy="140" r="90" fill="#f5822a"/><circle cx="120" cy="140" r="76" fill="#fff0d6"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path transform="rotate(${a} 120 140)" d="M124 132L148 76Q172 88 184 116L128 137Z" fill="#ff9d3b"/>`).join("")}<path d="M116 50Q130 8 176 16 166 52 116 50Z" fill="#4fa53a"/>`],
    ["Grape", "#dccbf3", "#57268c", `<path d="M120 66Q118 36 136 16" stroke="#7b4a1f" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M122 50Q62 6 40 56 78 84 122 50Z" fill="#4fa53a"/>${[[72, 92], [120, 88], [168, 92], [96, 130], [144, 130], [72, 128], [168, 130], [120, 166], [92, 168], [148, 168], [120, 206]].map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="27" fill="${i % 2 ? "#7b45b5" : "#6a35a3"}"/><circle cx="${q[0] - 9}" cy="${q[1] - 10}" r="6" fill="#b48be0"/>`).join("")}`]
  ];
  const steam = `<g fill="none" stroke="#fffdf6" stroke-width="8" stroke-linecap="round"><path d="M95 38q-12-14 0-28t0-28"><animateTransform attributeName="transform" type="translate" values="0 6;0 -6;0 6" dur="2.600s" repeatCount="indefinite"/></path><path d="M126 38q-12-14 0-28t0-28"><animateTransform attributeName="transform" type="translate" values="0 -5;0 7;0 -5" dur="3s" repeatCount="indefinite"/></path></g>`;
  const sec = $("#flav"), nm = $("#flname"), art = $("#flart"), cv = $("#scribble"), cx = cv.getContext("2d"); let col = F[0][2], lp = null;
  $("#markers").innerHTML = F.map(([n, , c]) => `<button role="radio" aria-label="${n}"><svg viewBox="0 0 84 300"><path d="M34 6L52 0V34H34Z" fill="${c}"/><path d="M26 30H58L64 62H20Z" fill="#fffdf6"/><path d="M12 60H72V300H12Z" fill="${c}"/><path d="M12 60H26V300H12Z" fill="#fff" opacity=".22"/><path d="M12 84H72V150H12Z" fill="#fffdf6"/><g fill="${c}"><circle cx="28" cy="117" r="7"/><circle cx="42" cy="111" r="7"/><circle cx="56" cy="117" r="7"/></g></svg></button>`).join("");
  const bs = $$("#markers button"), set = i => { const [n, bg, c, a, hot] = F[i]; col = c; sec.style.setProperty("--bg", bg); sec.style.setProperty("--mk", c); nm.innerHTML = `<span>${n}</span>`; fit(); nm.classList.remove("pop"); void nm.offsetWidth; nm.classList.add("pop"); art.innerHTML = `<svg viewBox="0 0 240 240">${hot && !calm ? steam : ""}${a}</svg>`; bs.forEach((b, j) => { b.setAttribute("aria-checked", i === j); b.tabIndex = i === j ? 0 : -1 }) };
  // each flavour name grows to fill the width
  function fit() { nm.style.fontSize = "100px"; const w = nm.firstChild.offsetWidth || 1; nm.style.fontSize = Math.min(100 * nm.parentNode.clientWidth / w, nm.clientHeight * 1.05) + "px" }
  addEventListener("resize", fit); document.fonts?.ready.then(fit);
  radios(bs, i => { set(i); note(i + 1) }); set(0);
  const size = () => { const d = Math.min(devicePixelRatio, 2), w = sec.clientWidth * d, h = sec.clientHeight * d; if (cv.width === Math.round(w)) return; cv.width = w; cv.height = h; cx.scale(d, d); cx.lineCap = cx.lineJoin = "round" }; size(); addEventListener("resize", size); addEventListener("load", size); new ResizeObserver(size).observe(sec);
  const xy = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] };
  cv.onpointerdown = e => { lp = xy(e); cv.setPointerCapture(e.pointerId) };
  cv.onpointermove = e => { if (!lp) return; const p = xy(e); cx.strokeStyle = col; cx.lineWidth = 24; cx.beginPath(); cx.moveTo(...lp); cx.lineTo(...p); cx.stroke(); lp = p };
  cv.onpointerup = cv.onpointercancel = () => lp = null;
}

/* ------- hearts ------- */
const loved = new Set(store.get("dottie_box", []));
function hearts(b) {
  $$(".heart").forEach(h => { const on = loved.has(h.dataset.p); h.setAttribute("aria-pressed", on); if (!h.firstChild) h.innerHTML = `<svg viewBox="0 0 28 26"><path d="M14 23.500C3 16 2 10.500 2.500 7.500 3.500 2 10.500 1 14 6.500 17.500 1 24.500 2 25.500 7.500 26 10.500 25 16 14 23.500Z"/></svg><span></span>`; h.setAttribute("aria-label", h.dataset.p); $("span", h).textContent = h.dataset.l || (on ? "In your box" : "We’d love this") });
  const c = $("#count"); c.hidden = !loved.size; c.textContent = loved.size; if (b) { c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump") }
  $("#chips").replaceChildren(...[...loved].map(t => Object.assign(document.createElement("span"), { textContent: t })));
}
$$(".heart").forEach(h => h.onclick = () => { const p = h.dataset.p, on = !loved.has(p); on ? loved.add(p) : loved.delete(p); store.set("dottie_box", [...loved]); hearts(true); note(on ? 5 : 1); if (on) { const s = h.closest("section"); burst(s, ...at(s, h), ["#d81b60", "#fffdf6", "#ffc93c"], 10) } });
hearts();

/* ------- waitlist ------- */
if (CONFIG.instagram) { const a = $("#insta"); a.href = CONFIG.instagram; a.hidden = false }
$("#form").onsubmit = async e => {
  e.preventDefault(); const f = e.target, m = $("#fmsg"), d = Object.fromEntries(new FormData(f)), b = $("button[type=submit]", f), c = d.contact.trim();
  if (d.website) return;
  if (!d.name.trim()) { m.textContent = "Please add your name."; return f.elements.name.focus() }
  if (!/^\S+@\S+\.\S+$/.test(c) && c.replace(/\D/g, "").length < 10) { m.textContent = "Please add a 10-digit WhatsApp number or an email address."; return f.elements.contact.focus() }
  if (!CONFIG.sheetUrl) { m.textContent = "The list isn’t open just yet, so nothing was sent. Please try again in a few days."; return }
  b.disabled = true; b.textContent = "Joining…";
  try {
    await fetch(CONFIG.sheetUrl, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ name: d.name.trim(), contact: c, age: d.age, loves: [...loved].join(", ") }) });
    f.reset(); m.textContent = "You’re on the list! Dottie will be in touch."; say("dotdot", "duo"); burst($("#join"), ...at($("#join"), b));
  } catch { m.textContent = "That didn’t go through. Please check your internet and try again." }
  b.disabled = false; b.textContent = "Join the list";
};

/* ------- everything that follows the scroll ------- */
const portals = $$(".portal"), depth = $$("[data-depth]"), thread = $("#thread"), write = $("#write"), hero = $("#hero"), dot = $("#dottie"), title = $(".title");
let queued = false;
function tick() {
  if (queued) return; queued = true;
  requestAnimationFrame(() => {
    queued = false; const vh = innerHeight;
    if (!calm && scrollY < hero.offsetHeight) { const y = scrollY; depth.forEach(e => e.style.translate = `0 ${y * e.dataset.depth * 1.6}px`); title.style.translate = `0 ${y * .3}px`; dot.style.translate = `0 ${y * .12}px` }
    if (!calm) portals.forEach(p => { const r = p.parentNode.getBoundingClientRect(); p.style.setProperty("--s", clamp((vh * 1.02 - r.top) / (vh * .45), .12)) });
    const wr = write.getBoundingClientRect(), span = write.offsetHeight - vh, p = calm ? 1 : clamp((-wr.top + vh * .25) / (span + vh * .05));
    if (wr.top < vh && wr.bottom > 0) { const q = ink.getPointAtLength(inkL * p); ink.style.strokeDashoffset = inkL * (1 - p); pen.setAttribute("transform", `translate(${q.x} ${q.y}) rotate(${-50 + Math.sin(p * 60) * 4}) scale(${wide ? 1 : .72})`) }
    const rr = road.getBoundingClientRect(), room = road.clientWidth - uni.clientWidth, k = calm ? .5 : clamp((vh - rr.top) / (vh + rr.height)); let x = room * (1.08 - k * 1.05) + push; const lim = innerWidth < 800 ? .35 : .2;
    const lo = -uni.clientWidth * lim, hi = road.clientWidth - uni.clientWidth * (1 - lim); if (x < lo) { push += lo - x; x = lo; vel *= -.6 } if (x > hi && push > 0) { push -= x - hi; x = hi; vel *= -.6 }
    uni.style.transform = `translateX(${x}px) translateY(${calm ? 0 : -Math.abs(Math.sin(x / 26)) * 5}px) rotate(${calm ? 0 : Math.sin(x / 40) * 1.2}deg)`;
  });
}
loops(); addEventListener("scroll", tick, { passive: true }); addEventListener("resize", () => { loops(); tick() }); addEventListener("load", tick); tick();
