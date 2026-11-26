import { test } from 'node:test';
import assert from 'node:assert/strict';

// Use mock responses only; never send document images to a real AI from tests.
test('document image requests disable Qwen thinking without changing other models', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalModel = process.env.MDMP_LLM_MODEL;
  const originalUrl = process.env.MDMP_LLM_URL;
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalModel === undefined) delete process.env.MDMP_LLM_MODEL; else process.env.MDMP_LLM_MODEL = originalModel;
    if (originalUrl === undefined) delete process.env.MDMP_LLM_URL; else process.env.MDMP_LLM_URL = originalUrl;
  });
  process.env.MDMP_LLM_URL = 'http://mock.invalid';
  for (const model of ['qwen3.8-flash-next', 'gemma-4-26b']) {
    process.env.MDMP_LLM_MODEL = model;
    const { readLabels } = await import(`../src/hq/figureRead.js?model=${model}`);
    let response = { choices: [{ finish_reason: 'stop', message: { content: '[{"text":"Sample","box_2d":[10,20,30,40]}]' } }] };
    globalThis.fetch = async (_url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.model, model);
      assert.equal(body.messages[0].content[0].image_url.url, 'data:image/jpeg;base64,test-image');
      assert.deepEqual(body.chat_template_kwargs, model.startsWith('qwen') ? { enable_thinking: false } : undefined);
      return { ok: true, json: async () => response };
    };
    assert.deepEqual(await readLabels('test-image'), [{ text: 'Sample', box: [10, 20, 30, 40] }]);
    response = { choices: [{ finish_reason: 'length', message: { content: '', reasoning: 'not a final response' } }] };
    await assert.rejects(readLabels('test-image'), /비어 있거나 중간에 잘렸습니다/);
    response = { choices: [{ finish_reason: 'stop', message: { content: '[]' } }] };
    assert.deepEqual(await readLabels('test-image'), []);
  }
});
