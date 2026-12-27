"""Runs student code in the browser. Blocking calls such as time.sleep(), input() and turtle
moves are turned into awaits before the code runs, so the page never freezes."""
import ast, builtins, importlib.abc, importlib.util, inspect, linecache, os, sys, time, traceback, types
import _host
from pyodide.ffi import JsException, JsProxy, create_once_callable, create_proxy, to_js
from js import Array, Object

ROOT = "/project"
B = dict(vars(builtins))          # what student code sees as builtins; p5 names are added here
_state = types.SimpleNamespace(gen=0, ns={}, last=0.0, turtle=False)


# ---------------------------------------------------------------- waiting
class Wait:
    def __init__(self, start): self.start = start
    def __await__(self): return (yield self)


def sleep_ms(ms): return Wait(lambda ok, bad: _host.timeout(max(0, ms), create_once_callable(lambda *_: ok())))
def next_frame(): return Wait(lambda ok, bad: _host.frame(create_once_callable(lambda *_: ok())))
def forever(): return Wait(lambda ok, bad: None)


class Task:
    """Drives one coroutine. Finishes synchronously when nothing actually waits."""
    def __init__(self, coro, done=None):
        self.coro, self.done, self.gen, self.finished, self.value = coro, done, _state.gen, False, None
        self.step()

    def step(self, value=None, exc=None):
        if self.gen != _state.gen:
            self.coro.close(); return
        refresh()
        try:
            w = self.coro.throw(exc) if exc else self.coro.send(value)
        except StopIteration as e:
            self.finished, self.value = True, e.value
            if self.done: self.done()
        except BaseException as e:
            self.finished = True
            report(e)
        else:
            sys.stdout.flush()
            if isinstance(w, Wait):
                w.start(self.step, lambda e: self.step(exc=e))
            else:                                   # an asyncio future
                w._asyncio_future_blocking = False
                w.add_done_callback(lambda f: self.step())


def run_now(coro):
    """For places Python cannot wait (lambdas, sort keys, __init__): run on without pausing."""
    try:
        while True: coro.send(None)
    except StopIteration as e: return e.value


def call(fn, *args, done=None):
    """Call a student function from an event, passing only as many arguments as it accepts."""
    try:
        try:
            ps = inspect.signature(fn).parameters.values()
            if not any(p.kind == p.VAR_POSITIONAL for p in ps):
                args = args[:sum(p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD) for p in ps)]
        except (TypeError, ValueError): pass
        refresh()
        r = fn(*args)
    except BaseException as e:
        report(e); return None
    if inspect.iscoroutine(r):
        return Task(r, done).value
    if done: done()
    return r


async def _w(x):                                    # wraps calls that might wait
    if inspect.isawaitable(x): x = await x
    if _state.turtle and _host.tpending() > 50:
        await Wait(lambda ok, bad: _host.tdrain(25, create_once_callable(lambda *_: ok())))
        _state.last = time.perf_counter()
    return x


def _s(x): return run_now(x) if inspect.iscoroutine(x) else None if isinstance(x, Wait) else x
def _cb(f): return (lambda *a, **k: _s(f(*a, **k))) if callable(f) else f


async def _t():                                     # start of every while loop
    if time.perf_counter() - _state.last > 0.08:
        await sleep_ms(0)
        _state.last = time.perf_counter()


async def _drain():
    if _state.turtle and _host.tpending() > 0:
        await Wait(lambda ok, bad: _host.tdrain(0, create_once_callable(lambda *_: ok())))


def _sleep(seconds=0):
    async def go():
        await _drain()
        await sleep_ms(seconds * 1000)
        _state.last = time.perf_counter()
    return go()


def _input(prompt=""):
    async def go():
        await _drain()
        sys.stdout.write(str(prompt))
        r = await ask()
        return "" if r is None else r
    return go()


def ask(label="", can_cancel=False):
    return Wait(lambda ok, bad: _host.ask(label, can_cancel, create_once_callable(lambda v=None: ok(v))))


def _exit(code=None): raise SystemExit(code)


time.sleep = _sleep
B.update(input=_input, exit=_exit, quit=_exit, __w__=_w, __s__=_s, __t__=_t, __cb__=_cb)


# ---------------------------------------------------------------- code transform
TURTLE_WAITS = set("""forward fd back bk backward right rt left lt goto setpos setposition setx sety setheading seth
home circle dot write stamp teleport undo update mainloop done exitonclick textinput numinput""".split())
SYNC_CONSUMERS = {"sorted", "map", "filter", "min", "max", "sort", "reduce"}
FN = (ast.FunctionDef, ast.AsyncFunctionDef)
SCOPES = FN + (ast.Lambda, ast.ClassDef)


def _name(f): return f.id if isinstance(f, ast.Name) else f.attr if isinstance(f, ast.Attribute) else None


def _inside(fn):
    """Nodes that run as part of this function itself (not nested functions)."""
    todo = list(fn.body)
    while todo:
        n = todo.pop()
        yield n
        if not isinstance(n, SCOPES): todo.extend(ast.iter_child_nodes(n))


def _forced_sync(fn):
    if fn.name.startswith("__") and fn.name.endswith("__"): return True
    if any(_name(d) in ("property", "setter", "getter", "cached_property") for d in fn.decorator_list): return True
    return any(isinstance(n, (ast.Yield, ast.YieldFrom)) for n in _inside(fn))


def find_waiting(trees, turtle):
    names = {"sleep", "input"} | (TURTLE_WAITS if turtle else set())
    fns, stored, loads = [], set(), set()
    for tree in trees:
        callees = {id(n.func) for n in ast.walk(tree) if isinstance(n, ast.Call)}
        for n in ast.walk(tree):
            if isinstance(n, FN): fns.append(n)
            elif isinstance(n, ast.ImportFrom):
                names |= {a.asname for a in n.names if a.asname and a.name in names}
            elif isinstance(n, ast.arg): stored.add(n.arg)
            elif isinstance(n, (ast.Name, ast.Attribute)):
                nm = _name(n)
                if isinstance(n.ctx, ast.Store): stored.add(nm)
                elif id(n) not in callees: loads.add(nm)
    dyn = False
    marked = set()
    while True:
        size = len(names), len(marked), dyn
        for fn in fns:
            if fn in marked or _forced_sync(fn): continue
            for n in _inside(fn):
                if isinstance(n, ast.While) or isinstance(n, ast.Call) and (
                        _name(n.func) in names or dyn and _name(n.func) is None):
                    marked.add(fn); names.add(fn.name)
                    if fn.name in loads: dyn = True     # passed around as a value
                    break
        if dyn: names |= stored
        if size == (len(names), len(marked), dyn): return names, marked, dyn


class Rewrite(ast.NodeTransformer):
    def __init__(self, names, marked, dyn, top):
        self.names, self.marked, self.dyn, self.can = names, marked, dyn, top

    def scoped(self, nodes, can):
        old, self.can = self.can, can
        out = []
        for n in nodes:
            r = self.visit(n)
            out.extend(r if isinstance(r, list) else [r] if r is not None else [])
        self.can = old
        return out

    def visit_FunctionDef(self, n):
        n.decorator_list = [self.visit(d) for d in n.decorator_list]
        n.args = self.visit(n.args)
        is_async = isinstance(n, ast.AsyncFunctionDef) or n in self.marked
        n.body = self.scoped(n.body, is_async)
        if is_async and isinstance(n, ast.FunctionDef):
            n = ast.copy_location(ast.AsyncFunctionDef(**{f: getattr(n, f, None) for f in n._fields}), n)
        return n
    visit_AsyncFunctionDef = visit_FunctionDef

    def visit_ClassDef(self, n):
        n.bases = [self.visit(b) for b in n.bases]
        n.body = self.scoped(n.body, False)
        return n

    def visit_Lambda(self, n):
        n.body = self.scoped([n.body], False)[0]
        return n

    def visit_GeneratorExp(self, n):
        old, self.can = self.can, False
        self.generic_visit(n); self.can = old
        return n

    def visit_Await(self, n):
        if isinstance(n.value, ast.Call): self.generic_visit(n.value)
        else: self.generic_visit(n)
        return n

    def visit_While(self, n):
        self.generic_visit(n)
        if self.can:
            t = ast.Expr(ast.Await(ast.Call(ast.Name("__t__", ast.Load()), [], [])))
            n.body.insert(0, ast.fix_missing_locations(ast.copy_location(t, n)))
        return n

    def visit_Call(self, n):
        self.generic_visit(n)
        nm = _name(n.func)
        wrap = lambda f, v: ast.copy_location(ast.Call(ast.copy_location(ast.Name(f, ast.Load()), n), [v], []), n)
        if nm in SYNC_CONSUMERS:
            fix = lambda a: wrap("__cb__", a) if _name(a) in self.names else a
            n.args = [fix(a) for a in n.args]
            for k in n.keywords: k.value = fix(k.value)
        if nm in self.names or (nm is None and self.dyn):
            return ast.copy_location(ast.Await(wrap("__w__", n)), n) if self.can else wrap("__s__", n)
        return n

    def visit_ImportFrom(self, n):
        """p5 names are always available and mouseX etc. must stay live, so don't copy them."""
        if n.module != "p5": return n
        out = [ast.copy_location(ast.Assign([ast.Name(a.asname, ast.Store())], ast.Name(a.name, ast.Load())), n)
               for a in n.names if a.asname and a.asname != a.name]
        return [ast.fix_missing_locations(x) for x in out] or ast.copy_location(ast.Pass(), n)


def build(tree, path, analysis, top):
    tree = Rewrite(*analysis, top).visit(tree)
    return compile(ast.fix_missing_locations(tree), path, "exec",
                   flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT if top else 0, dont_inherit=True)


# ---------------------------------------------------------------- student's own modules
class Finder(importlib.abc.MetaPathFinder, importlib.abc.Loader):
    def find_spec(self, name, path=None, target=None):
        p = f"{ROOT}/{name.replace('.', '/')}"
        for f, pkg in ((p + ".py", False), (p + "/__init__.py", True)):
            if os.path.isfile(f):
                s = importlib.util.spec_from_file_location(name, f, loader=self,
                                                           submodule_search_locations=[p] if pkg else None)
                return s
        hint = {"pygame": "pygame can't run in this player. Use p5 or turtle instead.",
                "tkinter": "tkinter windows can't open in a web page. Use p5 or turtle instead."}.get(name)
        if hint: raise ModuleNotFoundError(hint, name=name)

    def create_module(self, spec): return None

    def exec_module(self, m):
        m.__dict__["__builtins__"] = B
        if m.__file__ not in _state.code:
            _state.code[m.__file__] = build(_state.trees[m.__file__], m.__file__, _state.analysis, False)
        exec(_state.code[m.__file__], m.__dict__)


sys.meta_path.insert(0, Finder())


# ---------------------------------------------------------------- p5
class P5Object:
    """A p5 thing (image, vector, slider, sound...) usable from Python."""
    def __init__(self, js): object.__setattr__(self, "_js", js)
    def __getattr__(self, k):
        if k.startswith("__"): raise AttributeError(k)
        return wrap(getattr(self._js, k))
    def __setattr__(self, k, v): setattr(self._js, k, unwrap(v))
    def __getitem__(self, k):
        v = getattr(self._js, k, None) if isinstance(k, str) else self._js[k]
        if v is None: raise KeyError(k)
        return wrap(v)
    def __setitem__(self, k, v): setattr(self._js, k, unwrap(v)) if isinstance(k, str) else self._js.__setitem__(k, v)
    def __contains__(self, k): return hasattr(self._js, k)
    def __call__(self, *a): return wrap(self._js(*map(unwrap, a)))
    def __eq__(self, o): return isinstance(o, P5Object) and self._js.js_id == o._js.js_id
    def __hash__(self): return self._js.js_id
    def __str__(self): return self._js.toString()
    __repr__ = __str__
    def _op(self, name, o):
        c = self._js.copy(); getattr(c, name)(unwrap(o)); return P5Object(c)
    def __add__(self, o): return self._op("add", o)
    def __sub__(self, o): return self._op("sub", o)
    def __mul__(self, o): return self._op("mult", o)
    __rmul__ = __mul__
    def __truediv__(self, o): return self._op("div", o)
    def __neg__(self): return self._op("mult", -1)


def wrap(v):
    if not isinstance(v, JsProxy): return v
    if Array.isArray(v): return [wrap(x) for x in v]
    return v if hasattr(v, "BYTES_PER_ELEMENT") else P5Object(v)


_PLAIN = (int, float, str, bool, type(None))


def unwrap(v):
    if isinstance(v, _PLAIN): return v
    if isinstance(v, P5Object): return v._js
    if isinstance(v, (list, tuple, range)): return to_js([unwrap(x) for x in v])
    if isinstance(v, dict): return to_js({k: unwrap(x) for k, x in v.items()}, dict_converter=Object.fromEntries)
    if callable(v): return create_proxy(lambda *a: call(v, *map(wrap, a)))
    if hasattr(v, "__float__"): return float(v)
    return v


def _bind(f, name):
    def g(*a, **kw):
        if kw: raise TypeError(f"{name}() doesn't take named arguments")
        for x in a:
            if type(x) not in _PLAIN: a = [unwrap(x) for x in a]; break
        return wrap(f(*a))
    g.__name__ = g.__qualname__ = name
    return g


def refresh():
    if _host.p5on: B.update(zip(LIVE, _host.live()))


LIVE = list(_host.liveNames)
EVENTS = """keyPressed keyReleased keyTyped mousePressed mouseReleased mouseClicked mouseMoved mouseDragged mouseWheel
doubleClicked touchStarted touchMoved touchEnded windowResized""".split()


def setup_p5():
    for name, kind, val in _host.p5names():
        if hasattr(builtins, name): continue        # keep Python's own print, map, min...
        B[name] = _bind(val, name) if kind == "f" else wrap(val)
    js_random, js_text = _host.p5call("random"), B["text"]
    def random(*a):
        if a and isinstance(a[0], (list, tuple, str, range)):
            return a[0][int(js_random() * len(a[0]))] if a[0] else None
        return js_random(*a)
    def shuffle(xs, *_):
        out = list(xs)
        for i in range(len(out) - 1, 0, -1):
            j = int(js_random() * (i + 1)); out[i], out[j] = out[j], out[i]
        return out
    def text(s, *a): return js_text(s if type(s) in (int, float, str) else str(s), *a)
    def createCanvas(*a, _f=B["createCanvas"]):
        r = _f(*a); refresh(); return r
    def resizeCanvas(*a, _f=B["resizeCanvas"]): _f(*a); refresh()
    def loadPixels(_f=B["loadPixels"]): _f(); refresh()
    B.update(random=random, shuffle=shuffle, text=text, createCanvas=createCanvas, resizeCanvas=resizeCanvas,
             loadPixels=loadPixels, run=lambda *a, **k: None)
    refresh()


class P5Module(types.ModuleType):
    def __getattr__(self, k):
        if k in B: return B[k]
        try: return wrap(getattr(_host.p5class(), k))
        except AttributeError: raise AttributeError(f"p5 has no command called '{k}'") from None


sys.modules["p5"] = P5Module("p5")


# ---------------------------------------------------------------- running
class Out:
    encoding = "utf-8"
    def __init__(self, kind): self.kind = kind
    def write(self, s): _host.write(s, self.kind); return len(s)
    def flush(self): pass
    def isatty(self): return False
    def writable(self): return True


sys.stdout, sys.stderr = Out("out"), Out("err")


def report(e):
    if isinstance(e, SystemExit):
        stop(); _host.status("done"); return
    line, where = None, "main.py"
    if isinstance(e, SyntaxError) and (e.filename or "").startswith(ROOT):
        line, where = e.lineno, os.path.relpath(e.filename, ROOT)
    else:
        for f in traceback.extract_tb(e.__traceback__):
            if f.filename.startswith(ROOT): line, where = f.lineno, os.path.relpath(f.filename, ROOT)
    msg = str(getattr(e, "message", e)) if isinstance(e, JsException) else \
        "".join(traceback.TracebackException.from_exception(e).format_exception_only()).strip().split("\n")[-1]
    src = linecache.getline(f"{ROOT}/{where}", line).strip() if line else ""
    head = f"Error on line {line}" + (f" of {where}" if where != "main.py" else "") if line else "Error"
    stop()
    _host.error(f"{head}: {msg}" + (f"\n    {src}" if src else ""), line if where == "main.py" else None)


def stop():
    _state.gen += 1
    _host.halt()


def start(turtle, p5):
    _state.gen += 1
    _state.last = time.perf_counter()
    _state.turtle = turtle
    linecache.clearcache()
    for k, m in list(sys.modules.items()):
        if (getattr(m, "__file__", None) or "").startswith(ROOT): del sys.modules[k]
    if "turtle" in sys.modules: sys.modules["turtle"]._restart()
    os.chdir(ROOT)
    for k in [k for k in B if k not in BASE]: del B[k]
    try:
        trees = _state.trees = {}
        _state.code = {}
        for d, _, fs in os.walk(ROOT):
            for f in fs:
                if f.endswith(".py"):
                    p = f"{d}/{f}"
                    with open(p, encoding="utf-8") as h: trees[p] = ast.parse(h.read(), p)
        _state.analysis = find_waiting(trees.values(), turtle)
        main = f"{ROOT}/main.py"
        code = build(trees[main], main, _state.analysis, True)
    except BaseException as e:
        report(e); return
    if p5: setup_p5()
    ns = _state.ns = {"__name__": "__main__", "__file__": main, "__builtins__": B}
    Task(_main(code, ns, p5))


BASE = set(B)


async def _main(code, ns, p5):
    r = eval(code, ns)
    if inspect.iscoroutine(r): await r
    if p5:
        async def user(name):
            f = ns.get(name)
            if callable(f):
                r = f()
                if inspect.isawaitable(r): await r
        await user("preload")
        while not _host.assetsReady(): await sleep_ms(15)
        await user("setup")
        for ev in EVENTS:
            if callable(ns.get(ev)):
                _host.on(ev, create_proxy(lambda e=None, ev=ev: call(ns[ev], wrap(e))))
        draw = ns.get("draw")
        if callable(draw):
            def frame(*_):
                _host.busy = True
                call(draw, done=lambda: setattr(_host, "busy", False))
            _host.draw(create_proxy(frame))
            return _host.status("live")
        if any(callable(ns.get(e)) for e in EVENTS): return _host.status("live")
    await _drain()
    if _state.turtle:
        _host.trender()
        if sys.modules["turtle"]._listening(): return _host.status("live")
    _host.status("done")
