"""Python's turtle, redrawn for the browser. Moves update instantly here and are queued for
animation by the page (player.js)."""
import math, types
import _host
from pyodide.ffi import create_once_callable, to_js
import _player as P

Vec2D = None


class Vec2D(tuple):
    def __new__(cls, x, y): return tuple.__new__(cls, (x, y))
    def __add__(self, o): return Vec2D(self[0] + o[0], self[1] + o[1])
    def __sub__(self, o): return Vec2D(self[0] - o[0], self[1] - o[1])
    def __mul__(self, o):
        return self[0] * o[0] + self[1] * o[1] if isinstance(o, Vec2D) else Vec2D(self[0] * o, self[1] * o)
    def __rmul__(self, o): return Vec2D(self[0] * o, self[1] * o)
    def __neg__(self): return Vec2D(-self[0], -self[1])
    def __abs__(self): return math.hypot(*self)
    def rotate(self, a):
        a = math.radians(a); c, s = math.cos(a), math.sin(a)
        return Vec2D(self[0] * c - self[1] * s, self[0] * s + self[1] * c)
    def __repr__(self): return "(%.2f,%.2f)" % self


class TurtleGraphicsError(Exception): pass
class Terminator(Exception): pass


SPEEDS = {"fastest": 0, "fast": 10, "normal": 6, "slow": 3, "slowest": 1}
KEYS = {"space": " ", "Return": "Enter", "BackSpace": "Backspace", "Up": "ArrowUp", "Down": "ArrowDown",
        "Left": "ArrowLeft", "Right": "ArrowRight", "Shift_L": "Shift", "Shift_R": "Shift", "Control_L": "Control",
        "Control_R": "Control", "Alt_L": "Alt", "Prior": "PageUp", "Next": "PageDown", "period": ".", "comma": ",",
        "plus": "+", "minus": "-", "slash": "/", "equal": "="}


class Shape:
    def __init__(self, type_, data=None):
        self._type, self._data = type_, [] if type_ == "compound" else data
    def addcomponent(self, poly, fill, outline=None): self._data.append((poly, fill, outline or fill))


class _Screen:
    def __init__(self): self._reset()

    def _reset(self):
        self._turtles, self._tracer, self._mode, self._cmode = [], 1, "standard", 1.0
        self._bg, self._bgpic, self._delay = "white", "nopic", 10
        self._press, self._release, self._click, self._on, self._never = {}, {}, {}, False, None
        self._shapes = {"classic", "arrow", "turtle", "circle", "square", "triangle", "blank"}

    # window
    def setup(self, width=0.5, height=0.75, startx=None, starty=None):
        f = lambda v, full: int(v * full) if isinstance(v, float) and v <= 1 else int(v)
        _host.tsize(f(width, 1000), f(height, 800))
    def screensize(self, canvwidth=None, canvheight=None, bg=None):
        if bg: self.bgcolor(bg)
        if canvwidth is None: return self.window_width(), self.window_height()
    def window_width(self): return _host.twidth()
    def window_height(self): return _host.theight()
    def title(self, t): _host.title(str(t))
    def bgcolor(self, *c):
        if not c: return self._bg
        self._bg = self._color(c); _host.tpush("bg", 0, 0, self._bg)
    def bgpic(self, name=None):
        if name is None: return self._bgpic
        self._bgpic = name; _host.tbgpic(None if name == "nopic" else name)
    def mode(self, m=None):
        if m is None: return self._mode
        self._mode = m; self.reset()
    def setworldcoordinates(self, llx, lly, urx, ury):
        self._mode = "world"; _host.tworld(llx, lly, urx, ury)
    def colormode(self, m=None):
        if m is None: return self._cmode
        if m not in (1, 1.0, 255): raise TurtleGraphicsError("colormode must be 1.0 or 255")
        self._cmode = m
    def _color(self, c):
        if len(c) == 1: c = c[0]
        if isinstance(c, str):
            r = _host.tcolor(c)
            if not r: raise TurtleGraphicsError(f"bad color string: {c}")
            return r
        try: r = [round(v * (255 if self._cmode != 255 else 1)) for v in c]
        except TypeError: raise TurtleGraphicsError(f"bad color arguments: {c}") from None
        if len(r) != 3 or not all(0 <= v <= 255 for v in r):
            raise TurtleGraphicsError(f"bad color sequence: {c}" + (
                " (call colormode(255) first to use 0-255 values)" if self._cmode != 255 else ""))
        return "#%02x%02x%02x" % tuple(r)

    # animation
    def tracer(self, n=None, delay=None):
        if n is None: return self._tracer
        self._tracer = n; _host.tpush("tracer", 0, 0, n)
    def delay(self, d=None):
        if d is None: return self._delay
        self._delay = d
    def update(self):
        _host.tpush("render", 0, 0, None)
        async def go():
            await P._drain(); await P.next_frame()
        return go()

    # drawing surface
    def turtles(self): return list(self._turtles)
    def clear(self):
        for t in self._turtles: _host.tdrop(t._id)
        self._turtles.clear(); _host.tpush("wipe", 0, 0, None)
        self._press.clear(); self._release.clear(); self._click.clear()
        self.bgcolor("white"); self.bgpic("nopic"); self.tracer(1)
        if _anon[0]: _anon[0] = None
    clearscreen = clear
    def reset(self):
        for t in self._turtles: t.reset()
    resetscreen = reset
    def register_shape(self, name, shape=None):
        if shape is None: _host.timage(name)
        elif isinstance(shape, Shape):
            if shape._type == "image": _host.timage(name, shape._data)
            else: _host.tshape(name, to_js([[list(map(list, p)), f, o] for p, f, o in shape._data]
                               if shape._type == "compound" else [[list(map(list, shape._data)), None, None]]))
        else: _host.tshape(name, to_js([[list(map(list, shape)), None, None]]))
        self._shapes.add(name)
    addshape = register_shape
    def getshapes(self): return sorted(self._shapes)

    # events
    def listen(self, *_): self._on = True; _host.focus()
    def _key(self, table, fun, key):
        k = None if key is None else KEYS.get(key, key)
        if fun is None: table.pop(k, None)
        else: table[k] = fun
        self._on = True
    def onkey(self, fun, key): self._key(self._release, fun, key)
    onkeyrelease = onkey
    def onkeypress(self, fun, key=None): self._key(self._press, fun, key)
    def onclick(self, fun, btn=1, add=None): self._click[btn] = [fun] if fun else []
    onscreenclick = onclick
    def ontimer(self, fun, t=0):
        gen = P._state.gen
        self._on = True
        _host.timeout(t, create_once_callable(lambda *_: gen == P._state.gen and P.call(fun) and None))
    def mainloop(self):
        async def go():
            await P._drain(); _host.trender(); _host.status("live")
            await P.Wait(lambda ok, bad: setattr(self, "_never", ok))
        return go()
    done = mainloop
    def bye(self):
        n, self._never = self._never, None
        if n: n()
        else: raise SystemExit
    def exitonclick(self):
        self.onclick(lambda x, y: self.bye()); return self.mainloop()
    def textinput(self, title, prompt):
        async def go():
            await P._drain(); return await P.ask(f"{title}: {prompt}", True)
        return go()
    def numinput(self, title, prompt, default=None, minval=None, maxval=None):
        async def go():
            await P._drain()
            extra = ""
            while True:
                v = await P.ask(f"{title}: {prompt}{extra}", True)
                if v is None: return None
                if v == "" and default is not None: return float(default)
                try: v = float(v)
                except ValueError: extra = " (type a number)"; continue
                if minval is not None and v < minval: extra = f" ({minval} or more)"
                elif maxval is not None and v > maxval: extra = f" ({maxval} or less)"
                else: return v
        return go()
    def getcanvas(self): raise TurtleGraphicsError("getcanvas() needs tkinter, which isn't available in the browser")


class Turtle:
    _next = 1

    def __init__(self, shape="classic", undobuffersize=1000, visible=True):
        self._id = Turtle._next; Turtle._next += 1
        self.screen = _scr
        _scr._turtles.append(self)
        _host.tadd(self._id)
        self._handlers = {"click": [], "release": [], "drag": []}
        self._full = 360.0
        self._start()
        self.shape(shape)
        if not visible: self.hideturtle()

    def _start(self):
        self._x = self._y = 0.0
        self._h = 90.0 if _scr._mode == "logo" else 0.0      # degrees, anticlockwise from east
        self._pen, self._size, self._pc, self._fc, self._speed = True, 1, "black", "black", 3
        self._vis, self._stretch, self._tilt, self._fill, self._poly = True, (1, 1, 1), 0.0, None, None
        self._undo, self._shape = [], getattr(self, "_shape", "classic")
        self._look(); _host.tpush("jump", self._id, 0, to_js([0, 0, self._h]))

    def _look(self):
        _host.tpush("look", self._id, 0, to_js([self._shape, self._pc, self._fc, self._vis, *self._stretch, self._tilt]))

    def _save(self, item=0):
        self._undo.append((self._x, self._y, self._h, item)); del self._undo[:-1000]

    # moving
    def _move(self, x, y, undo=True):
        x, y = float(x), float(y)
        d = math.hypot(x - self._x, y - self._y)
        s = self._speed
        ms = (1 + int(d / (3 * 1.1 ** s * s))) * 10 if s else 2
        item = _host.titem() if self._pen else 0
        if undo: self._save(item)
        _host.tmove(self._id, ms, x, y, item, self._pc, self._size)
        self._x, self._y = x, y
        if self._fill is not None: self._fill[1].append((x, y))
        if self._poly is not None: self._poly.append((x, y))
    def _turn(self, deg, undo=True):
        if undo: self._save()
        s = self._speed
        self._h = (self._h + deg) % 360
        _host.tpush("turn", self._id, (1 + int(abs(deg) / (3 * s))) * 10 if s else 0, deg)
    def _deg(self, a): return a * 360.0 / self._full

    def forward(self, distance):
        a = math.radians(self._h)
        self._move(self._x + distance * math.cos(a), self._y + distance * math.sin(a))
    fd = forward
    def back(self, distance): self.forward(-distance)
    bk = backward = back
    def left(self, angle): self._turn(self._deg(angle))
    lt = left
    def right(self, angle): self._turn(-self._deg(angle))
    rt = right
    def goto(self, x, y=None):
        if y is None: x, y = x
        self._move(x, y)
    setpos = setposition = goto
    def teleport(self, x=None, y=None, *, fill_gap=False):
        p, self._pen = self._pen, False
        s, self._speed = self._speed, 0
        self._move(self._x if x is None else x, self._y if y is None else y)
        self._pen, self._speed = p, s
    def setx(self, x): self._move(x, self._y)
    def sety(self, y): self._move(self._x, y)
    def setheading(self, a):
        a = self._deg(a)
        a = 90 - a if _scr._mode == "logo" else a
        self._turn((a - self._h + 180) % 360 - 180)
    seth = setheading
    def home(self): self._move(0, 0); self.setheading(0)
    def circle(self, radius, extent=None, steps=None):
        e = 360.0 if extent is None else self._deg(extent)
        if steps is None: steps = 1 + int(min(11 + abs(radius) / 6.0, 59.0) * abs(e) / 360)
        w = e / steps
        l = 2 * radius * math.sin(math.radians(w / 2))
        if radius < 0: l, w = -l, -w
        l = abs(l) if e >= 0 else -abs(l)
        s = self._speed
        self._h = (self._h + w / 2) % 360; _host.tpush("turn", self._id, 0, w / 2)
        for _ in range(steps):
            self.forward(l)
            self._h = (self._h + w) % 360; _host.tpush("turn", self._id, 0, w)
        self._h = (self._h - w / 2) % 360; _host.tpush("turn", self._id, 0, -w / 2)
    def speed(self, s=None):
        if s is None: return self._speed
        s = SPEEDS.get(s, s)
        self._speed = round(s) if 0.5 < s < 10.5 else 0
    def undo(self):
        if not self._undo: return
        x, y, h, item = self._undo.pop()
        if item: _host.tpush("drop", 0, 0, item)
        self._x, self._y, self._h = x, y, h
        _host.tpush("jump", self._id, 0 if not self._speed else 20, to_js([x, y, h]))
    def undobufferentries(self): return len(self._undo)
    def setundobuffer(self, size): self._undo.clear()

    # asking
    def position(self): return Vec2D(self._x, self._y)
    pos = position
    def xcor(self): return self._x
    def ycor(self): return self._y
    def heading(self):
        h = (90 - self._h) % 360 if _scr._mode == "logo" else self._h
        return round(h * self._full / 360, 10) % self._full
    def _xy(self, x, y):
        if isinstance(x, Turtle): return x._x, x._y
        return x if y is None else (x, y)
    def distance(self, x, y=None):
        x, y = self._xy(x, y); return math.hypot(x - self._x, y - self._y)
    def towards(self, x, y=None):
        x, y = self._xy(x, y)
        a = math.degrees(math.atan2(y - self._y, x - self._x)) % 360
        return ((90 - a) % 360 if _scr._mode == "logo" else a) * self._full / 360
    def degrees(self, full=360.0): self._full = float(full)
    def radians(self): self._full = 2 * math.pi

    # pen
    def pendown(self): self._pen = True
    pd = down = pendown
    def penup(self): self._pen = False
    pu = up = penup
    def isdown(self): return self._pen
    def pensize(self, w=None):
        if w is None: return self._size
        self._size = w
    width = pensize
    def pencolor(self, *c):
        if not c: return self._pc
        self._pc = _scr._color(c); self._look()
    def fillcolor(self, *c):
        if not c: return self._fc
        self._fc = _scr._color(c); self._look()
    def color(self, *c):
        if not c: return self._pc, self._fc
        if len(c) == 2: self._pc, self._fc = _scr._color(c[:1]), _scr._color(c[1:])
        else: self._pc = self._fc = _scr._color(c)
        self._look()
    def pen(self, pen=None, **kw):
        if not pen and not kw:
            return dict(shown=self._vis, pendown=self._pen, pencolor=self._pc, fillcolor=self._fc,
                        pensize=self._size, speed=self._speed)
        d = {**(pen or {}), **kw}
        for k, f in (("pencolor", self.pencolor), ("fillcolor", self.fillcolor), ("pensize", self.pensize), ("speed", self.speed)):
            if k in d: f(d[k])
        if "pendown" in d: self._pen = d["pendown"]
        if "shown" in d: self._vis = d["shown"]; self._look()

    # filling and marks
    def filling(self): return self._fill is not None
    def begin_fill(self):
        i = _host.titem(); self._fill = (i, [(self._x, self._y)])
        _host.tpush("hold", self._id, 0, i)
    def end_fill(self):
        if self._fill is None: return
        i, pts = self._fill; self._fill = None
        if len(pts) > 2: _host.tpush("fill", self._id, 0, to_js([i, self._fc, [list(p) for p in pts]]))
    def dot(self, size=None, *c):
        if size is not None and not isinstance(size, (int, float)): c, size = (size, *c), None
        size = max(self._size + 4, 2 * self._size) if size is None else size
        i = _host.titem(); self._save(i)
        _host.tpush("dot", self._id, 0, to_js([i, self._x, self._y, size, _scr._color(c) if c else self._pc]))
    def stamp(self):
        i = _host.titem(); self._save(i)
        _host.tpush("stamp", self._id, 0, i); return i
    def clearstamp(self, i): _host.tpush("drop", 0, 0, i)
    def clearstamps(self, n=None): _host.tpush("dropstamps", self._id, 0, n)
    def write(self, arg, move=False, align="left", font=("Arial", 8, "normal")):
        font = (font,) if isinstance(font, str) else tuple(font)
        fam, size, style = (font + ("Arial", 8, "normal")[len(font):])[:3]
        i = _host.titem(); self._save(i)
        w = _host.twrite(self._id, i, self._x, self._y, str(arg), align.lower(), str(fam), abs(size),
                         " ".join(font[2:]) or style, self._pc)
        if move: self._move(self._x + w * {"left": 1, "center": .5, "right": 0}.get(align, 1), self._y, False)
    def clear(self): self._fill = None; self._undo.clear(); _host.tpush("clear", self._id, 0, None)
    def reset(self): self.clear(); self._start()

    # look
    def hideturtle(self): self._vis = False; self._look()
    ht = hideturtle
    def showturtle(self): self._vis = True; self._look()
    st = showturtle
    def isvisible(self): return self._vis
    def shape(self, name=None):
        if name is None: return self._shape
        if name not in _scr._shapes: raise TurtleGraphicsError(f"There is no shape named {name}")
        self._shape = name; self._look()
    def shapesize(self, wid=None, len_=None, outline=None, *, stretch_wid=None, stretch_len=None):
        w, l = wid if wid is not None else stretch_wid, len_ if len_ is not None else stretch_len
        if w is None and l is None and outline is None: return self._stretch
        a, b, o = self._stretch
        self._stretch = (w if w is not None else a, l if l is not None else w if w is not None else b,
                         outline if outline is not None else o)
        self._look()
    turtlesize = shapesize
    def resizemode(self, m=None): return "user" if m is None else None
    def tilt(self, a): self._tilt += self._deg(a); self._look()
    def tiltangle(self, a=None):
        if a is None: return self._tilt
        self._tilt = self._deg(a); self._look()
    settiltangle = tiltangle
    def begin_poly(self): self._poly = [(self._x, self._y)]
    def end_poly(self): self._last = tuple(self._poly or ()); self._poly = None
    def get_poly(self): return getattr(self, "_last", None)

    # events and copies
    def onclick(self, fun, btn=1, add=None): self._on("click", fun, add)
    def onrelease(self, fun, btn=1, add=None): self._on("release", fun, add)
    def ondrag(self, fun, btn=1, add=None): self._on("drag", fun, add)
    def _on(self, k, fun, add):
        self._handlers[k] = (self._handlers[k] if add else []) + ([fun] if fun else []); _scr._on = True
    def clone(self):
        t = Turtle(self._shape)
        for k in "_pen _size _pc _fc _speed _vis _stretch _tilt _full _x _y _h".split(): setattr(t, k, getattr(self, k))
        t._look(); _host.tpush("jump", t._id, 0, to_js([t._x, t._y, t._h])); return t
    def getscreen(self): return _scr
    def getturtle(self): return self
    getpen = getturtle


Pen = RawTurtle = RawPen = Turtle
_scr = _Screen()
_anon = [None]
_drag = [None]


def Screen(): return _scr


def _restart():
    _scr._reset(); _anon[0] = _drag[0] = None


def _listening():
    return bool(_scr._on or _scr._press or _scr._release or any(_scr._click.values()))


def _event(kind, a, b, btn=1):
    if kind in ("keydown", "keyup"):
        t = _scr._press if kind == "keydown" else _scr._release
        f = t.get(a) or t.get(None)
        if f: P.call(f)
        return
    if kind == "down":
        for t in reversed(_scr._turtles):
            if t._vis and _host.thit(t._id, a, b) and any(t._handlers.values()):
                _drag[0] = t
                for f in t._handlers["click"]: P.call(f, a, b)
                break
        for f in _scr._click.get(btn, []): P.call(f, a, b)
    elif _drag[0]:
        for f in _drag[0]._handlers["drag" if kind == "move" else "release"]: P.call(f, a, b)
        if kind == "up": _drag[0] = None


def _expose():
    def for_turtle(n):
        def f(*a, **k):
            if _anon[0] is None: _anon[0] = Turtle()
            return getattr(_anon[0], n)(*a, **k)
        f.__name__ = n; return f
    def for_screen(n):
        def f(*a, **k): return getattr(_scr, n)(*a, **k)
        f.__name__ = n; return f
    g = globals()
    for n in dir(_Screen):
        if not n.startswith("_") and n not in ("clear", "reset", "onclick"): g[n] = for_screen(n)
    for n in dir(Turtle):
        if not n.startswith("_"): g[n] = for_turtle(n)
    return [k for k in g if not k.startswith("_") and k not in ("math", "types", "to_js", "create_once_callable", "P")]


__all__ = _expose()
