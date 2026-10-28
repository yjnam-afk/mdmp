"""aetem 작전지역 분석 시험(test_ao_zones)을 pytest 없이 돌린다 (venv 에 pytest 가 없다) — parametrize · monkeypatch 만 흉내.

usage: <venv python> -I tests/run.py
"""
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


pytest = types.ModuleType("pytest")
pytest.mark = _Mark()
pytest.raises = _raises
pytest.fixture = lambda fn: fn
sys.modules["pytest"] = pytest

from aozones.tests import test_ao_zones as T  # noqa: E402


class MonkeyPatch:
    def __init__(self):
        self.undo = []

    def setattr(self, obj, name, value):
        self.undo.append((obj, name, getattr(obj, name)))
        setattr(obj, name, value)

    def close(self):
        for obj, name, old in reversed(self.undo):
            setattr(obj, name, old)


fails = 0
for name, fn in [(n, f) for n, f in vars(T).items() if n.startswith("test_") and callable(f)]:
    cases = [{}]
    if hasattr(fn, "_params"):
        p, vals = fn._params
        cases = [{p: v} for v in vals]
    for kw in cases:
        mp = MonkeyPatch()
        args = dict(kw)
        sig = inspect.signature(fn).parameters
        if "monkeypatch" in sig:
            args["monkeypatch"] = mp
        if "fake_store" in sig:
            args["fake_store"] = T.fake_store(mp)
        try:
            fn(**args)
            print("PASS", name, kw or "")
        except Exception:  # noqa: BLE001
            fails += 1
            print("FAIL", name, kw or "")
            traceback.print_exc()
        finally:
            mp.close()
print("ALL PASS" if not fails else f"{fails} FAIL")
sys.exit(1 if fails else 0)
