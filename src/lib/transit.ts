// 대중교통 시간은 자동으로 불러오거나(transitApi.ts) 사용자가 직접 넣는다

/** 하루를 넘는 값은 잘못 넣은 것으로 본다 */
const MAX_MINUTES = 24 * 60;

/** "35", "35분", "1시간 5분", "1h 5m", "1:05" → 분. 읽을 수 없으면 undefined */
export function parseMinutes(text: string): number | undefined {
  const value = text.trim().toLowerCase();
  const clock = value.match(/^(\d{1,2}):([0-5]\d)$/);
  const words = value.match(/^(?:(\d{1,2})\s*(?:시간|h))?\s*(?:(\d{1,4})\s*(?:분|min|m)?)?$/);
  const [, hours, minutes] = clock ?? words ?? [];
  const total = Number(hours ?? 0) * 60 + Number(minutes ?? 0);
  return total > 0 && total <= MAX_MINUTES ? total : undefined;
}

/** 두 장소 사이 구간의 키. 가는 방향과 오는 방향은 같은 값으로 본다 */
export const transitKey = (a: string, b: string) => [a, b].sort().join('>');

/** 방문 순서대로 놓인 장소들의 구간 중 입력한 시간의 합과 빈 구간 수 */
export function sumTransit(stopIds: string[], saved: Record<string, number> | undefined) {
  const legs = stopIds.slice(1).map((id, i) => saved?.[transitKey(stopIds[i], id)]);
  const entered = legs.filter((m): m is number => m !== undefined);
  return {
    minutes: entered.reduce((sum, m) => sum + m, 0),
    entered: entered.length,
    missing: legs.length - entered.length,
  };
}
