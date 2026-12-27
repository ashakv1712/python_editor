/* Page side of the Python player. Receives {type:"run", code, files, base} from the parent page. */
(() => {
  const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
  const P5 = "https://cdn.jsdelivr.net/npm/p5@1.11.13/lib/";
  const $ = (id) => document.getElementById(id);
  const stage = $("stage"), out = $("out"), con = $("console");
  const tell = (type, extra) => parent.postMessage({ source: "python-player", type, ...extra }, "*");

  // ------------------------------------------------------------ console
  let pending = [], scheduled = false, muted = false;
  function flush() {
    scheduled = false;
    const frag = document.createDocumentFragment();
    for (const [text, cls] of pending) {
      const s = document.createElement("span");
      s.className = cls; s.textContent = text; frag.append(s);
    }
    if (pending.length) tell("output", { text: pending.map((p) => p[0]).join("") });
    pending = [];
    out.insertBefore(frag, out.querySelector("input"));
    while (out.childNodes.length > 1500) out.firstChild.remove();
    out.scrollTop = out.scrollHeight;
  }
  function print(text, cls) {
    if (muted || !text) return;
    const last = pending[pending.length - 1];
    if (last && last[1] === cls && last[0].length < 4000) last[0] += text; else pending.push([text, cls]);
    if (pending.length > 1500) pending.splice(0, pending.length - 1500);
    if (!scheduled) { scheduled = true; setTimeout(flush, 30); }
  }
  /** Which screen is showing. A choice made with the tabs sticks until a different kind of program runs. */
  let view = "canvas", chosen = null;
  function show(v, byUser) {
    if (byUser) chosen = { mode, v };
    view = v; con.hidden = v !== "output";
    tell("view", { view: v });
    if (v === "output") { out.scrollTop = out.scrollHeight; focusInput(); }
  }
  const focusInput = () => out.querySelector("input")?.focus({ preventScroll: true });
  addEventListener("focus", () => setTimeout(focusInput));
  con.addEventListener("click", () => { if (!String(getSelection())) focusInput(); });

  // ------------------------------------------------------------ shared state
  let py, runtime, turtleMod, p5i = null, mode = "text", files = {}, base = "", timers = new Set(), frames = new Set(), run = 0;
  const loading = (msg) => { $("loading").hidden = !msg; if (msg) $("loadmsg").textContent = msg; };
  const scripts = {};
  const script = (src) => (scripts[src] ??= new Promise((ok, bad) => {
    const s = document.createElement("script");
    s.src = src; s.crossOrigin = "anonymous"; s.onload = ok;
    s.onerror = () => { delete scripts[src]; bad(new Error("Couldn't load " + src + ". Check the internet connection.")); };
    document.head.append(s);
  }));
  const clean = (p) => String(p).replace(/^\.?\//, "");
  /** Turns "assets/cat.png" into a URL: uploaded files first, then the project's folder. */
  function url(path) {
    if (/^(https?:|data:|blob:)/.test(path)) return path;
    const p = clean(path);
    const hit = files[p] ? p : Object.keys(files).find((k) => k.split("/").pop() === p.split("/").pop());
    if (hit) {
      const f = files[hit];
      if (f.url) return f.url;
      return (f.blob ??= URL.createObjectURL(new Blob([f.data], { type: f.type || "" })));
    }
    if (!base) throw new Error(`Can't find the file "${path}". Has it been added to the project?`);
    return new URL(p, base).href;
  }
  function fit(w, h) { return Math.min(innerWidth / w, innerHeight / h); }

  // ------------------------------------------------------------ p5
  const P = () => window.p5;
  const LIVE = ["frameCount", "deltaTime", "focused", "width", "height", "windowWidth", "windowHeight", "displayWidth",
    "displayHeight", "mouseX", "mouseY", "pmouseX", "pmouseY", "winMouseX", "winMouseY", "pwinMouseX", "pwinMouseY", "movedX",
    "movedY", "mouseButton", "mouseIsPressed", "key", "keyCode", "keyIsPressed", "touches", "pixels", "deviceOrientation",
    "accelerationX", "accelerationY", "accelerationZ", "rotationX_", "turnAxis"];
  async function loadP5(code) {
    if (!window.p5) {
      await script(P5 + "p5.min.js");
      new Function($("p5learn").textContent)();
      const proto = p5.prototype;
      // The canvas may be scaled to fit, so flip the mouse after p5 has worked out its position.
      proto._updateNextMouseCoords = function (e) {
        this.__updateNextMouseCoords(e);
        if (this._coordinateMode === this.BOTTOM_LEFT && !this._renderer?.isP3D && this._curElement !== null
          && (!e.touches || e.touches.length)) {
          this._setProperty("mouseY", this.height - this.mouseY);
          this._setProperty("movedY", this.mouseY - this.pmouseY);
        }
      };
      const redraw = proto.redraw;
      proto.redraw = function () { if (!host.busy) redraw.apply(this, arguments); };
      for (const [kind, raw] of [["loadImage", "_loadImage"], ["loadFont", "_loadFont"], ["loadSound", "_loadSound"]])
        proto[kind] = function (path, name) {
          const src = path === "Press Start 2P" ? "https://cdn.jsdelivr.net/gh/StriveMath/fonts/Press_Start_2P/PressStart2P-Regular.ttf" : url(path);
          this._assetsRemaining++;
          const done = (x) => { this._assetsRemaining--; if (typeof name === "function") name(x); };
          const load = kind === "loadSound" ? p5.prototype._loadSound ?? this.__sound : p5.prototype[raw];
          const r = load.call(this, src, done, () => host.error(`Couldn't load "${path}"`, null, true));
          if (typeof name !== "function") this.assets[name ?? path] = r;
          return r;
        };
      proto.mouse ??= proto.mouseAfterTransform;
    }
    if (/\b(loadSound|p5\.\w*(Oscillator|Sound|Mic|Amplitude|FFT|Env|Noise)|userStartAudio)\b/.test(code) && !p5.SoundFile) {
      const mine = p5.prototype.loadSound;
      await script(P5 + "addons/p5.sound.min.js");
      p5.prototype._loadSound = p5.prototype.loadSound; p5.prototype.loadSound = mine;
    }
  }
  function startP5() {
    p5.prototype.assets = {};
    const node = document.createElement("div");
    node.id = "sketch"; stage.append(node);
    const started = new Promise((ok) => { p5i = new p5((s) => { s.setup = () => { s.noLoop(); setTimeout(ok, 0); }; }, node); });
    p5i._assetsRemaining = 0;
    node.querySelectorAll("canvas").forEach((c) => (c.style.visibility = "hidden"));
    for (const n of ["createCanvas", "resizeCanvas"]) {
      const f = p5i[n].bind(p5i);
      p5i[n] = (...a) => { const r = f(...a); p5i.canvas.style.visibility = "visible"; fitP5(); return r; };
    }
    return started;
  }
  function fitP5() {
    if (!p5i?.canvas || p5i.canvas.style.visibility === "hidden") return;
    const { width: w, height: h } = p5i, k = Math.min(fit(w, h), 3);
    p5i.canvas.style.width = w * k + "px"; p5i.canvas.style.height = h * k + "px";
  }
  let ready = false;

  // ------------------------------------------------------------ turtle
  const T = {};
  const POLY = {
    arrow: [[-10, 0], [10, 0], [0, 10]],
    turtle: [[0, 16], [-2, 14], [-1, 10], [-4, 7], [-7, 9], [-9, 8], [-6, 5], [-7, 1], [-5, -3], [-8, -6], [-6, -8], [-4, -5], [0, -7],
      [4, -5], [6, -8], [8, -6], [5, -3], [7, 1], [6, 5], [9, 8], [7, 9], [4, 7], [1, 10], [2, 14]],
    circle: Array.from({ length: 24 }, (_, i) => [10 * Math.cos(i * Math.PI / 12), 10 * Math.sin(i * Math.PI / 12)]),
    square: [[10, -10], [10, 10], [-10, 10], [-10, -10]],
    triangle: [[10, -5.77], [0, 11.55], [-10, -5.77]],
    classic: [[0, 0], [-5, -9], [0, -7], [5, -9]], blank: [],
  };
  function startTurtle() {
    const c = document.createElement("canvas"); c.id = "turtle"; stage.append(c);
    Object.assign(T, { c, g: c.getContext("2d"), back: document.createElement("canvas"), items: new Map(), turtles: new Map(), q: [], qms: 0,
      used: 0, waits: [], tracer: 1, bg: "#ffffff", pic: null, next: 1, dirty: true, rebuild: true, size: null, world: null, images: {},
      shapes: Object.fromEntries(Object.entries(POLY).map(([k, v]) => [k, [[v, null, null]]])), last: performance.now(), on: true });
    layout();
    const pos = (e) => { const r = c.getBoundingClientRect(); return toWorld((e.clientX - r.left) * T.W / r.width, (e.clientY - r.top) * T.H / r.height); };
    const send = (kind, e) => ready && turtleMod._event(kind, ...pos(e), [1, 2, 3][e.button] ?? 1);
    c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); send("down", e); };
    c.onpointermove = (e) => e.buttons && send("move", e);
    c.onpointerup = (e) => send("up", e);
    c.oncontextmenu = (e) => e.preventDefault();
    requestAnimationFrame(loop);
  }
  function layout() {
    const s = T.size;
    // Default window: at least 700 x 600 turtle steps, more if there is room.
    const k = s ? fit(...s) : Math.min(1, fit(700, 600));
    [T.W, T.H] = s ?? [Math.floor(innerWidth / k), Math.floor(innerHeight / k)];
    T.k = Math.min(k, 2) * devicePixelRatio;
    T.c.style.width = T.W * Math.min(k, 2) + "px"; T.c.style.height = T.H * Math.min(k, 2) + "px";
    for (const c of [T.c, T.back]) { c.width = Math.round(T.W * T.k); c.height = Math.round(T.H * T.k); }
    T.rebuild = T.dirty = true;
  }
  const sx = () => (T.world ? T.W / (T.world[2] - T.world[0]) : 1), sy = () => (T.world ? T.H / (T.world[3] - T.world[1]) : 1);
  const X = (x) => (T.world ? (x - T.world[0]) * sx() : T.W / 2 + x), Y = (y) => (T.world ? T.H - (y - T.world[1]) * sy() : T.H / 2 - y);
  const toWorld = (px, py) => (T.world ? [T.world[0] + px / sx(), T.world[1] + (T.H - py) / sy()] : [px - T.W / 2, T.H / 2 - py]);
  function sprite(g, t) {
    const parts = T.shapes[t.shape], img = T.images[t.shape];
    if (img) { if (img.complete && img.naturalWidth) g.drawImage(img, X(t.x) - img.width / 2, Y(t.y) - img.height / 2); return; }
    const a = (t.h + t.tilt) * Math.PI / 180, f = [Math.cos(a), -Math.sin(a)], r = [Math.sin(a), Math.cos(a)];
    for (const [pts, fill, line] of parts ?? []) {
      if (!pts.length) continue;
      g.beginPath();
      for (const [u, v] of pts) g.lineTo(X(t.x) + v * t.sl * f[0] + u * t.sw * r[0], Y(t.y) + v * t.sl * f[1] + u * t.sw * r[1]);
      g.closePath();
      g.fillStyle = fill ?? t.fc; g.fill();
      g.strokeStyle = line ?? t.pc; g.lineWidth = t.o; g.lineJoin = "round"; if (t.o > 0) g.stroke();
    }
  }
  function draw(g, i) {
    if (i.k === "line") {
      g.beginPath(); g.moveTo(X(i.a), Y(i.b)); g.lineTo(X(i.x), Y(i.y));
      g.strokeStyle = i.c; g.lineWidth = i.w; g.lineCap = "round"; g.stroke();
    } else if (i.k === "fill") {
      g.beginPath(); i.p.forEach(([x, y]) => g.lineTo(X(x), Y(y))); g.closePath(); g.fillStyle = i.c; g.fill("evenodd");
    } else if (i.k === "dot") {
      g.beginPath(); g.arc(X(i.x), Y(i.y), i.d / 2, 0, 7); g.fillStyle = i.c; g.fill();
    } else if (i.k === "text") {
      g.font = i.f; g.textAlign = i.al; g.textBaseline = "alphabetic"; g.fillStyle = i.c;
      const ls = i.s.split("\n"); ls.forEach((s, n) => g.fillText(s, X(i.x), Y(i.y) - i.d * 0.22 - (ls.length - 1 - n) * i.d * 1.2));
    } else if (i.k === "stamp") sprite(g, i.t);
  }
  const add = (id, item) => { T.items.set(id, item); if (!T.rebuild) { const g = T.back.getContext("2d"); g.setTransform(T.k, 0, 0, T.k, 0, 0); draw(g, item); } T.dirty = true; };
  function paint() {
    if (T.rebuild) {
      const g = T.back.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, T.back.width, T.back.height); g.setTransform(T.k, 0, 0, T.k, 0, 0);
      T.items.forEach((i) => draw(g, i)); T.rebuild = false;
    }
    const g = T.g;
    g.setTransform(T.k, 0, 0, T.k, 0, 0); g.fillStyle = T.bg; g.fillRect(0, 0, T.W, T.H);
    if (T.pic?.complete && T.pic.naturalWidth) g.drawImage(T.pic, (T.W - T.pic.width) / 2, (T.H - T.pic.height) / 2);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(T.back, 0, 0); g.setTransform(T.k, 0, 0, T.k, 0, 0);
    if (T.live) draw(g, T.live);
    T.turtles.forEach((t) => t.vis && sprite(g, t));
    T.dirty = false;
  }
  /** Applies one queued step; f (0-1) is how far through its animation it is. */
  function apply(o, f) {
    const t = T.turtles.get(o.id), v = o.v;
    if (o.op === "move" && t) {
      o.from ??= [t.x, t.y];
      const [a, b] = o.from; t.x = a + (v.x - a) * f; t.y = b + (v.y - b) * f;
      const line = v.item && { k: "line", o: o.id, a, b, x: t.x, y: t.y, c: v.c, w: v.w };
      if (f < 1) T.live = line || null; else { T.live = null; if (line) add(v.item, line); }
    } else if (o.op === "turn" && t) { o.from ??= t.h; t.h = o.from + v * f; }
    else if (o.op === "jump" && t) [t.x, t.y, t.h] = v;
    else if (o.op === "look" && t) [t.shape, t.pc, t.fc, t.vis, t.sw, t.sl, t.o, t.tilt] = v;
    else if (o.op === "bg") T.bg = v;
    else if (o.op === "hold") T.items.set(v, { k: "none", o: o.id });
    else if (o.op === "fill") { T.items.set(v[0], { k: "fill", o: o.id, c: v[1], p: v[2] }); T.rebuild = true; }
    else if (o.op === "dot") add(v[0], { k: "dot", o: o.id, x: v[1], y: v[2], d: v[3], c: v[4] });
    else if (o.op === "text") add(v.i, { ...v, o: o.id });
    else if (o.op === "stamp" && t) add(v, { k: "stamp", o: o.id, t: { ...t } });
    else if (o.op === "drop") { T.items.delete(v); T.rebuild = true; }
    else if (o.op === "dropstamps") {
      let ids = [...T.items].filter(([, i]) => i.k === "stamp" && i.o === o.id).map(([k]) => k);
      if (v != null) ids = v >= 0 ? ids.slice(0, v) : ids.slice(v);
      ids.forEach((i) => T.items.delete(i)); T.rebuild = true;
    } else if (o.op === "clear") { T.items.forEach((i, k) => i.o === o.id && T.items.delete(k)); T.rebuild = true; }
    else if (o.op === "wipe") { T.items.clear(); T.rebuild = true; }
    else if (o.op === "remove") T.turtles.delete(o.id);
    else if (o.op === "tracer") { T.tracer = v; if (v) T.dirty = true; }
    else if (o.op === "render") { T.dirty = true; paint(); return; }
    if (T.tracer) T.dirty = true;
  }
  const cost = (o) => (T.tracer === 1 || T.tracer === true ? o.ms : 0);
  function pump(ms) {
    while (T.q.length) {
      const o = T.q[0], need = cost(o);
      if (T.used + ms < need) { T.used += ms; apply(o, T.used / need); break; }
      ms -= need - T.used; T.used = 0; apply(o, 1); T.q.shift(); T.qms -= o.ms;
    }
    if (!T.q.length) T.qms = 0;
    settle();
  }
  function settle() {
    for (const w of T.waits.splice(0)) if (!T.q.length || (w.limit > 0 && T.qms <= w.limit)) w.cb(); else T.waits.push(w);
  }
  function push(op, id, ms, v) {
    const o = { op, id, ms, v };
    if (!T.q.length && !cost(o)) return apply(o, 1);
    T.q.push(o); T.qms += cost(o);
  }
  function loop(now) {
    if (mode !== "turtle" || !T.on) return;
    pump(Math.min(now - T.last, 50)); T.last = now;
    if (T.dirty && T.tracer) paint();
    requestAnimationFrame(loop);
  }
  const probe = document.createElement("canvas").getContext("2d");
  const image = (path) => { const i = new Image(); i.onload = () => (T.dirty = T.rebuild = true); i.onerror = () => host.error(`Couldn't load "${path}"`, null, true); i.src = url(path); return i; };
  const js = (v) => (v?.toJs ? v.toJs() : v);

  // ------------------------------------------------------------ what Python can call
  const host = {
    busy: false, liveNames: LIVE,
    get p5on() { return !!p5i; },
    timeout(ms, cb) { const mine = run, id = setTimeout(() => { timers.delete(id); if (mine === run) cb(); }, ms); timers.add(id); },
    frame(cb) { const mine = run, id = requestAnimationFrame(() => { frames.delete(id); if (mine === run) cb(); }); frames.add(id); },
    write: (s, kind) => print(s, kind),
    error(msg, line, stop) {
      print((msg + "\n"), "err"); tell("error", { message: msg, line: line ?? null });
      if (stop) { runtime.stop(); }
      status("error"); show("output"); loading(null);
    },
    status: (s) => status(s),
    focus: () => window.focus(), title: (t) => tell("title", { title: t }),
    /** Typed straight into the console line. Escape cancels turtle's textinput() and numinput(). */
    ask(label, canCancel, cb) {
      const mine = run, before = view;
      if (label) print(label + " ", "out");
      flush();
      const i = document.createElement("input");
      i.setAttribute("aria-label", label || "Type your answer and press Enter"); i.autocomplete = "off"; i.spellcheck = false;
      if (canCancel) i.placeholder = "Esc to cancel";
      const grow = () => { i.style.width = Math.max(i.value.length, i.placeholder.length) + 2 + "ch"; out.scrollTop = out.scrollHeight; };
      i.oninput = grow; out.append(i); grow();
      show("output"); tell("ask");
      i.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key !== "Enter" && !(e.key === "Escape" && canCancel)) return;
        e.preventDefault(); i.remove();
        if (mine !== run) return;
        const v = e.key === "Enter" ? i.value : null;
        print((v ?? "") + "\n", "in"); flush();
        if (before === "canvas" && mode !== "text") { show("canvas"); window.focus(); }
        cb(v);
      };
    },
    halt() { run++; timers.forEach(clearTimeout); frames.forEach(cancelAnimationFrame); timers.clear(); frames.clear(); host.busy = false; out.querySelector("input")?.remove(); ready = false; if (p5i) { p5i.noLoop(); } if (T.waits) { T.waits = []; } },
    // p5
    p5class: () => window.p5,
    p5call: (n) => p5i[n].bind(p5i),
    p5names() {
      const r = [], skip = new Set([...LIVE, "constructor", "remove", "setup", "draw", "preload", "canvas", "assets", "registerMethod", "registerPreloadMethod", "registerPromisePreload", "unregisterMethod"]);
      for (let o = p5i; o && o !== Object.prototype; o = Object.getPrototypeOf(o))
        for (const n of Object.getOwnPropertyNames(o)) {
          if (skip.has(n) || n[0] === "_") continue;
          skip.add(n);
          const v = p5i[n];
          if (typeof v === "function") r.push([n, "f", v.bind(p5i)]); else if (["number", "string", "boolean"].includes(typeof v)) r.push([n, "v", v]);
        }
      r.push(["assets", "v", p5.prototype.assets]);
      return r;
    },
    live: () => LIVE.map((n) => p5i[n]),
    assetsReady: () => p5i._assetsRemaining <= 0,
    on(ev, f) { p5i[ev] = (e) => f(e); ready = true; },
    draw(f) { p5i._setProperty("frameCount", 0); p5i.draw = f; if (p5i.__stopped !== true) p5i.loop(); },
    // turtle
    titem: () => T.next++, tpending: () => T.qms, tdrain(limit, cb) { T.waits.push({ limit, cb }); },
    tpush: (op, id, ms, v) => push(op, id, ms, js(v)),
    tmove: (id, ms, x, y, item, c, w) => push("move", id, ms, { x, y, item, c, w }),
    tadd: (id) => T.turtles.set(id, { x: 0, y: 0, h: 0, shape: "classic", pc: "black", fc: "black", vis: true, sw: 1, sl: 1, o: 1, tilt: 0 }),
    tdrop: (id) => push("remove", id, 0), trender: () => paint(),
    twidth: () => T.W, theight: () => T.H,
    tsize(w, h) { T.size = [w, h]; layout(); }, tworld(...w) { T.world = w; T.rebuild = T.dirty = true; },
    tcolor(c) {
      const g = /^gr[ae]y(\d{1,3})$/i.exec(c); if (g) c = `rgb(${Array(3).fill(Math.round(g[1] * 2.55))})`;
      c = c.trim().replace(/\s+/g, ""); if (!CSS.supports("color", c)) return null;
      probe.fillStyle = c; return /^#/.test(c) || g ? probe.fillStyle : c;
    },
    timage(name, src) { T.images[name] = image(src ?? name); }, tbgpic(n) { T.pic = n ? image(n) : null; T.dirty = true; },
    tshape(n, v) { T.shapes[n] = js(v); },
    twrite(id, i, x, y, s, al, fam, size, style, c) {
      const px = size * 4 / 3, f = `${/italic/.test(style) ? "italic " : ""}${/bold/.test(style) ? "bold " : ""}${px}px ${JSON.stringify(fam)}, sans-serif`;
      push("text", id, 0, { k: "text", i, x, y, s, al, f, d: px, c }); probe.font = f; return probe.measureText(s).width;
    },
    thit(id, x, y) {
      const t = T.turtles.get(id), i = T.images[t.shape];
      const dx = Math.abs(X(x) - X(t.x)), dy = Math.abs(Y(y) - Y(t.y));
      return i ? dx <= i.width / 2 && dy <= i.height / 2 : Math.hypot(dx, dy) <= 12 * Math.max(t.sw, t.sl);
    },
  };
  function status(s) {
    if (s !== "error") { loading(null); }
    if (s === "live") ready = true;
    tell("status", { status: s });
  }

  for (const type of ["keydown", "keyup"]) addEventListener(type, (e) => {
    if (e.target.tagName === "INPUT") return;
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
    if (mode === "turtle" && T.on && turtleMod) turtleMod._event(type, e.key, null);
  });
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (mode === "turtle" && T.c) { layout(); paint(); } if (mode === "p5") fitP5(); }, 60); });

  // ------------------------------------------------------------ loading and running
  let booting;
  const boot = () => (booting ??= (async () => {
    loading("Loading Python…");
    await script(PYODIDE + "pyodide.js");
    py = await loadPyodide({ indexURL: PYODIDE });
    py.registerJsModule("_host", host);
    py.FS.mkdirTree("/runtime"); py.FS.mkdirTree("/project");
    for (const n of ["_player", "turtle"]) py.FS.writeFile(`/runtime/${n}.py`, $("py-" + n).textContent);
    py.runPython("import sys; sys.path.insert(0, '/runtime')");
    runtime = py.pyimport("_player");
  })().catch((e) => { booting = null; throw e; }));

  function wipe(dir) {
    for (const n of py.FS.readdir(dir)) {
      if (n === "." || n === "..") continue;
      const p = dir + "/" + n;
      if (py.FS.isDir(py.FS.stat(p).mode)) { wipe(p); py.FS.rmdir(p); } else py.FS.unlink(p);
    }
  }
  function save(path, data) {
    const p = "/project/" + clean(path);
    py.FS.mkdirTree(p.slice(0, p.lastIndexOf("/"))); py.FS.writeFile(p, data);
  }
  const imports = (code) => py.runPython(`
import ast, sys
def _f(src):
    try: t = ast.parse(src)
    except SyntaxError: return []
    r = set()
    for n in ast.walk(t):
        if isinstance(n, ast.Import): r |= {a.name.split(".")[0] for a in n.names}
        elif isinstance(n, ast.ImportFrom) and n.module and not n.level: r.add(n.module.split(".")[0])
    return [x for x in r if x not in sys.stdlib_module_names and x not in ("p5", "turtle", "pygame", "tkinter", "js", "pyodide")]
_f`)(code).toJs();
  /** Finds everything the code imports: the project's own files first, then Pyodide's packages, then PyPI. */
  async function packages(code) {
    const seen = new Set(), todo = [code], names = [];
    while (todo.length) for (const n of imports(todo.pop())) {
      if (seen.has(n)) continue; seen.add(n);
      const own = files[n + ".py"];
      if (own) { todo.push(py.FS.readFile(`/project/${n}.py`, { encoding: "utf8" })); continue; }
      if (Object.keys(files).some((f) => f.startsWith(n + "/"))) continue;
      names.push(n);
    }
    const missing = () => names.filter((n) => !py.runPython("import importlib.util\nlambda n: importlib.util.find_spec(n) is not None")(n));
    if (!missing().length) return;
    loading("Loading " + missing().join(", ") + "…");
    await py.loadPackagesFromImports(names.map((n) => "import " + n).join("\n"), { messageCallback() {}, errorCallback() {} });
    for (const n of missing()) {
      if (base) {
        const r = await fetch(new URL(n + ".py", base)).catch(() => null);
        if (r?.ok) { const t = await r.text(); files[n + ".py"] = { data: t }; save(n + ".py", t); await packages(t); continue; }
      }
      try {
        muted = true;
        await py.loadPackage("micropip", { messageCallback() {}, errorCallback() {} });
        await py.pyimport("micropip").install(n);
      } catch { /* Python's own ModuleNotFoundError explains it, with a line number */ }
      finally { muted = false; }
    }
    py.runPython("import importlib; importlib.invalidate_caches()");
  }
  let last, serial = 0;
  async function start(msg) {
    last = msg;
    const me = ++serial;
    try {
      reset();
      const code = msg.code.replace(/\r\n/g, "\n");
      const wantP5 = /^\s*(async\s+)?def\s+(setup|draw)\s*\(/m.test(code) || /^\s*(import|from)\s+p5\b/m.test(code) || /\bcreateCanvas\s*\(/.test(code);
      const wantTurtle = !wantP5 && /^\s*(import\s[^#\n]*\bturtle\b|from\s+turtle\b)/m.test(code);
      tell("status", { status: "loading" });
      await Promise.all([boot(), wantP5 && loadP5(code)]);
      if (me !== serial) return;
      base = msg.base || "";
      files = {};
      wipe("/project");
      for (const [p, f] of Object.entries(msg.files || {})) {
        const o = typeof f === "string" ? { data: f } : f instanceof Uint8Array || f instanceof ArrayBuffer ? { data: new Uint8Array(f) } : { ...f };
        files[clean(p)] = o;
        if (o.data != null) save(p, typeof o.data === "string" ? o.data : new Uint8Array(o.data));
      }
      // Text files the code opens, e.g. open("words.txt")
      await Promise.all([...new Set([...code.matchAll(/["']([\w\-./]+\.(?:txt|csv|json))["']/g)].map((m) => clean(m[1])))].map(async (p) => {
        const src = files[p]?.data != null ? null : files[p]?.url ?? (base && new URL(p, base).href);
        if (!src) return;
        const r = await fetch(src).catch(() => null); if (r?.ok) save(p, new Uint8Array(await r.arrayBuffer()));
      }));
      save("main.py", code);
      await packages(code);
      if (me !== serial) return;
      mode = wantP5 ? "p5" : wantTurtle ? "turtle" : "text";
      if (mode === "p5") { await startP5(); if (me !== serial) return; }
      if (mode === "turtle") { startTurtle(); turtleMod = py.pyimport("turtle"); }
      document.pyodideMplTarget = stage;
      $("empty").hidden = mode !== "text";
      show(chosen?.mode === mode ? chosen.v : mode === "text" ? "output" : "canvas");
      loading(null); status("running");
      runtime.start(mode === "turtle", mode === "p5");
    } catch (e) {
      if (me !== serial) return;
      loading(null); print(String(e.message || e) + "\n", "err"); show("output"); tell("error", { message: String(e.message || e), line: null }); tell("status", { status: "error" });
    }
  }
  function reset() {
    if (runtime) runtime.stop();
    if (p5i) { p5i.remove(); p5i = null; }
    T.on = false; T.q = []; T.qms = 0; mode = "text";
    stage.replaceChildren(); out.replaceChildren(); pending = [];
  }
  // Charts (matplotlib) are drawn by plain programs, so bring up the canvas when one appears.
  new MutationObserver(() => { if (mode === "text" && stage.childElementCount && view === "output" && !chosen) { $("empty").hidden = true; show("canvas"); } }).observe(stage, { childList: true });
  addEventListener("message", (e) => {
    if (e.source !== parent || !e.data) return;
    if (e.data.type === "hello") tell("ready");
    if (e.data.type === "run") start(e.data);
    if (e.data.type === "restart" && last) start(last);
    if (e.data.type === "stop") { serial++; if (runtime) runtime.stop(); loading(null); tell("status", { status: "stopped" }); }
    if (e.data.type === "view") show(e.data.view, true);
  });
  tell("ready");
})();
