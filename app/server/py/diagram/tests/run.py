"""aetem 시험을 pytest 없이 돌린다 (venv 에 pytest 가 없다) — parametrize · monkeypatch · raises · 픽스처(이름으로 이어 받기,
scope="module" 은 모듈마다 한 번)만 흉내.

usage: <venv python> -I tests/run.py [모듈 이름 …]   (없으면 test_diagram_units · test_task_org_read · test_task_org_chart ·
       test_task_org_chart_red · test_task_org_rows)
"""
import importlib
import inspect
import sys
import traceback
import types
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))


class _Mark:
    @staticmethod
    def parametrize(name, values):
        def deco(fn):
            fn._params = (name, values)
            return fn
        return deco


class _Raises:
    value = None


@contextmanager
def _raises(exc):
    box = _Raises()
    try:
        yield box
    except exc as e:  # noqa: BLE001
        box.value = e
        return
    raise AssertionError(f"{exc.__name__} 이 나지 않았다")


def _fixture(fn=None, *, scope="function"):
    def deco(f):
        f._fixture = scope
        return f
    return deco(fn) if fn else deco


pytest = types.ModuleType("pytest")
pytest.mark = _Mark()
pytest.raises = _raises
pytest.fixture = _fixture
sys.modules["pytest"] = pytest


class MonkeyPatch:
    def __init__(self):
        self.undo = []

    def setattr(self, obj, name, value):
        self.undo.append((obj, name, getattr(obj, name)))
        setattr(obj, name, value)

    def close(self):
        for obj, name, old in reversed(self.undo):
            setattr(obj, name, old)


def run(mod) -> int:
    fixtures = {n: f for n, f in vars(mod).items() if hasattr(f, "_fixture")}
    module_cache: dict = {}
    fails = 0

    def resolve(name, mp, cache):
        if name == "monkeypatch":
            return mp
        if name in cache:
            return cache[name]
        fx = fixtures[name]
        args = {p: resolve(p, mp, cache) for p in inspect.signature(fx).parameters}
        val = fx(**args)
        (module_cache if fx._fixture == "module" else cache)[name] = val
        return val

    for name, fn in [(n, f) for n, f in vars(mod).items() if n.startswith("test_") and callable(f)]:
        cases = [{}]
        if hasattr(fn, "_params"):
            p, vals = fn._params
            cases = [{p: v} for v in vals]
        for kw in cases:
            mp = MonkeyPatch()
            try:
                cache = dict(module_cache)
                args = dict(kw)
                for p in inspect.signature(fn).parameters:
                    if p not in args:
                        args[p] = resolve(p, mp, cache)
                fn(**args)
                print("PASS", mod.__name__.rsplit(".", 1)[-1], name, kw or "")
            except Exception:  # noqa: BLE001
                fails += 1
                print("FAIL", mod.__name__.rsplit(".", 1)[-1], name, kw or "")
                traceback.print_exc()
            finally:
                mp.close()
    return fails


fails = 0
for m in sys.argv[1:] or ["test_diagram_units", "test_task_org_read", "test_task_org_chart", "test_task_org_chart_red", "test_task_org_rows"]:
    fails += run(importlib.import_module(f"diagram.tests.{m}"))
print("ALL PASS" if not fails else f"{fails} FAIL")
sys.exit(1 if fails else 0)
