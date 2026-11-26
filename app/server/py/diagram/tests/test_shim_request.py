"""Validate model request options without network access or document fixtures."""
import importlib.util
import io
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("mdmp_test_shim", Path(__file__).resolve().parents[1] / "shim.py")
shim = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = shim
spec.loader.exec_module(shim)


class RequestTests(unittest.TestCase):
    def test_qwen_and_existing_model(self):
        for model in ("qwen3.8-flash-next", "gemma-4-26b"):
            with self.subTest(model=model), patch.object(shim.settings, "LLM_MODEL", model):
                def reply(req, **kwargs):
                    payload = json.loads(req.data)
                    self.assertEqual(payload.get("chat_template_kwargs"),
                                     {"enable_thinking": False} if model.startswith("qwen") else None)
                    return io.BytesIO(json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": '{"ok":true}'}}]}).encode())
                with patch.object(shim.urllib.request, "urlopen", side_effect=reply):
                    self.assertEqual(shim._post_chat([{"role": "user", "content": "test"}], 64), ('{"ok":true}', False))


if __name__ == "__main__":
    unittest.main()
