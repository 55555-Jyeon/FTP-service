// api/ 안의 파일은 모두 서버 함수가 되므로 테스트는 여기에 둔다
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/draft';

const answer = () =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"places":[]}' }] } }] }));
const fail = (status: number) => new Response('{}', { status });

async function call() {
  const out = { code: 0, body: undefined as unknown };
  const res = {
    status(code: number) {
      out.code = code;
      return this;
    },
    json(body: unknown) {
      out.body = body;
      return this;
    },
  };
  const done = handler({ method: 'POST', body: { city: '대구' } }, res);
  await vi.runAllTimersAsync();
  await done;
  return out;
}

describe('api/draft의 재시도', () => {
  const upstream = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('GEMINI_API_KEY', 'test');
    vi.stubGlobal('fetch', upstream);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    upstream.mockReset();
  });

  it('503이면 다시 시도해 성공한 답을 준다', async () => {
    upstream.mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(answer());
    expect(await call()).toEqual({ code: 200, body: { places: [] } });
    expect(upstream).toHaveBeenCalledTimes(3);
  });

  it('계속 503이면 4번까지만 시도하고 붐빈다고 알린다', async () => {
    upstream.mockImplementation(async () => fail(503));
    expect(await call()).toEqual({ code: 503, body: { error: 'AI_BUSY' } });
    expect(upstream).toHaveBeenCalledTimes(4);
  });

  it('다른 오류는 다시 시도하지 않는다', async () => {
    upstream.mockResolvedValue(fail(400));
    expect((await call()).code).toBe(502);
    expect(upstream).toHaveBeenCalledTimes(1);
  });
});
