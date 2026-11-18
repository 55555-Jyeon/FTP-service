// Vercel Serverless Function — AI 일정 보강
// API 키는 Vercel 환경 변수(OPENAI_API_KEY, 선택 OPENAI_MODEL)에만 둔다.
// 응답 검증(모든 장소가 한 번씩 들어 있는지)은 클라이언트의 mergeAiPlan이 한다.

interface DraftPlace {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
}

interface RecommendBody {
  folderName?: unknown;
  country?: unknown;
  draft?: unknown;
}

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_MODEL = 'gpt-4o-mini';
const MAX_PLACES = 60;
const TIMEOUT_MS = 25_000;

const SYSTEM_PROMPT = `당신은 여행 일정 플래너입니다. 사용자가 저장한 장소와 거리 기반으로 나눈 일자별 초안을 받습니다.
규칙:
- 일수는 초안과 같게 유지합니다.
- 모든 장소 id를 정확히 한 번씩 사용합니다. 새 장소를 만들지 않습니다.
- 동선이 크게 늘지 않는 선에서 식사 시간대(음식점·카페 배치), 관광지 성격을 고려해 순서나 일자를 조정해도 됩니다.
- 각 일자에 짧은 테마(20자 이내)와 실용적인 팁 최대 2개(각 60자 이내)를 한국어로 씁니다.
반드시 아래 JSON 형식으로만 답합니다:
{"summary": "전체 일정 한 줄 요약", "days": [{"day": 1, "theme": "...", "tips": ["..."], "placeIds": ["..."]}]}`;

function parseDraft(draft: unknown): { day: number; places: DraftPlace[] }[] | null {
  if (!Array.isArray(draft) || draft.length === 0 || draft.length > 7) return null;
  let count = 0;
  const days = draft.map((day: any, i) => {
    const places: any[] = Array.isArray(day?.places) ? day.places : [];
    const valid = places
      .filter((p) => typeof p?.id === 'string' && typeof p?.name === 'string')
      .map((p) => ({
        id: p.id.slice(0, 80),
        name: p.name.slice(0, 80),
        category: typeof p.category === 'string' ? p.category.slice(0, 20) : '',
        lat: Number(p.lat),
        lng: Number(p.lng),
      }));
    count += valid.length;
    return { day: i + 1, places: valid };
  });
  return count > 0 && count <= MAX_PLACES ? days : null;
}

function parseBody(raw: unknown): RecommendBody {
  if (typeof raw !== 'string') return (raw ?? {}) as RecommendBody;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(501).json({ error: 'AI_NOT_CONFIGURED' });
  }

  const body = parseBody(req.body);
  const draft = parseDraft(body.draft);
  if (!draft) {
    return res.status(400).json({ error: 'INVALID_DRAFT' });
  }

  const userContent = JSON.stringify({
    folder: typeof body.folderName === 'string' ? body.folderName.slice(0, 80) : '',
    country: typeof body.country === 'string' ? body.country.slice(0, 40) : '',
    draft,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const aiRes = await fetch(OPENAI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
      }),
      signal: controller.signal,
    });

    if (!aiRes.ok) {
      return res.status(502).json({ error: 'AI_UPSTREAM_ERROR', status: aiRes.status });
    }
    const data: any = await aiRes.json();
    const content = data?.choices?.[0]?.message?.content;
    const plan = typeof content === 'string' ? JSON.parse(content) : null;
    return res.status(200).json({ plan });
  } catch (error: any) {
    const timedOut = error?.name === 'AbortError';
    return res.status(timedOut ? 504 : 500).json({ error: timedOut ? 'AI_TIMEOUT' : 'AI_FAILED' });
  } finally {
    clearTimeout(timer);
  }
}
