// Vercel Serverless Function — AI 일정 보강 (Google Gemini 무료 등급)
// API 키는 Vercel 환경 변수(GEMINI_API_KEY, 선택 GEMINI_MODEL)에만 둔다.
// 키는 Google AI Studio에서 카드 등록 없이 발급한다. 결제 수단을 연결하지 않으면 과금되지 않고,
// 무료 한도를 넘으면 429가 나며 화면은 거리 기반 일정으로 대체한다.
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
  lodging?: unknown;
}

/** 숙소 정보는 선택. 형식이 틀리면 없는 것으로 본다 */
function parseLodging(raw: unknown): { name: string; lat: number; lng: number } | null {
  const l = raw as any;
  if (!l || typeof l.name !== 'string' || !Number.isFinite(l.lat) || !Number.isFinite(l.lng)) return null;
  return { name: l.name.slice(0, 80), lat: l.lat, lng: l.lng };
}

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const MAX_PLACES = 60;
const TIMEOUT_MS = 25_000;

const SYSTEM_PROMPT = `당신은 여행 일정 플래너입니다. 사용자가 저장한 장소와 거리 기반으로 나눈 일자별 초안을 받습니다.
규칙:
- 일수는 초안과 같게 유지합니다.
- 일자에 start/end(공항·숙소)가 있으면 그 지점에서 시작해 끝나며, 그 일자의 장소 수는 초안보다 늘리지 않습니다. 장소가 없는 일자는 비워 둡니다.
- 모든 장소 id를 정확히 한 번씩 사용합니다. 새 장소를 만들지 않습니다.
- lodging(숙소)이 있으면 매일 숙소에서 출발해 숙소로 돌아옵니다. placeIds에는 숙소를 넣지 않고, 숙소에서 가까운 곳을 하루의 처음·끝에 두는 것을 우선합니다.
- 동선이 크게 늘지 않는 선에서 식사 시간대(음식점·카페 배치), 관광지 성격을 고려해 순서나 일자를 조정해도 됩니다.
- 각 일자에 짧은 테마(20자 이내)와 실용적인 팁 최대 2개(각 60자 이내)를 한국어로 씁니다.
- summary는 전체 일정 한 줄 요약입니다.`;

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    days: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          day: { type: 'integer' },
          theme: { type: 'string' },
          tips: { type: 'array', items: { type: 'string' } },
          placeIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['day', 'theme', 'placeIds'],
      },
    },
  },
  required: ['summary', 'days'],
};

function parseDraft(draft: unknown): { day: number; start?: string; end?: string; places: DraftPlace[] }[] | null {
  if (!Array.isArray(draft) || draft.length === 0 || draft.length > 14) return null;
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
    const stop = (value: unknown) => (typeof value === 'string' ? value.slice(0, 80) : undefined);
    return { day: i + 1, start: stop(day?.start), end: stop(day?.end), places: valid };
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

/** 응답 후보의 text 파트를 이어 붙인다 (파트가 여러 개로 나뉠 수 있음) */
function extractText(data: any): string | null {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const text = parts
    .map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
    .join('')
    .trim();
  return text || null;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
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
    lodging: parseLodging(body.lodging),
    draft,
  });

  const model = encodeURIComponent(process.env.GEMINI_MODEL || DEFAULT_MODEL);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const aiRes = await fetch(`${GEMINI_URL}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userContent }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: RESPONSE_SCHEMA,
        },
      }),
      signal: controller.signal,
    });

    if (aiRes.status === 429) {
      return res.status(429).json({ error: 'AI_RATE_LIMITED' });
    }
    if (!aiRes.ok) {
      return res.status(502).json({ error: 'AI_UPSTREAM_ERROR', status: aiRes.status });
    }

    const text = extractText(await aiRes.json());
    if (!text) {
      return res.status(502).json({ error: 'AI_EMPTY_RESPONSE' });
    }
    return res.status(200).json({ plan: JSON.parse(text) });
  } catch (error: any) {
    const timedOut = error?.name === 'AbortError';
    return res.status(timedOut ? 504 : 500).json({ error: timedOut ? 'AI_TIMEOUT' : 'AI_FAILED' });
  } finally {
    clearTimeout(timer);
  }
}
