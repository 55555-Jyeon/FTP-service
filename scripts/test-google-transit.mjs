// 구글 Routes API가 도쿄 대중교통 시간을 주는지 확인하는 일회용 점검 도구.
// 키는 실행할 때 물어보며, 파일이나 명령 기록에 남기지 않는다. 요청은 4건이다.
import { createInterface } from 'node:readline/promises';

const point = (latitude, longitude) => ({ location: { latLng: { latitude, longitude } } });

const CASES = [
  ['도쿄 대중교통: 하네다 공항 → 센소지', 'TRANSIT', point(35.5494, 139.7798), point(35.7148, 139.7967)],
  ['도쿄 대중교통: 도쿄 타워 → 시부야역', 'TRANSIT', point(35.6586, 139.7454), point(35.658, 139.7016)],
  ['비교(도쿄 차량): 하네다 공항 → 센소지', 'DRIVE', point(35.5494, 139.7798), point(35.7148, 139.7967)],
  ['비교(런던 대중교통): 킹스크로스 → 타워브리지', 'TRANSIT', point(51.5308, -0.1238), point(51.5055, -0.0754)],
];

const prompt = createInterface({ input: process.stdin, output: process.stdout });
const key = (process.env.GOOGLE_MAPS_API_KEY || (await prompt.question('Google Maps API 키를 붙여 넣고 Enter: '))).trim();
prompt.close();
if (!key) {
  console.log('키가 없어 끝냅니다.');
  process.exit(1);
}

for (const [name, travelMode, origin, destination] of CASES) {
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.legs.steps.transitDetails.transitLine.name',
    },
    body: JSON.stringify({ origin, destination, travelMode }),
  });
  const data = await res.json().catch(() => ({}));
  const route = data.routes?.[0];
  if (!res.ok) {
    console.log(`✗ ${name}\n    요청 실패(${res.status}): ${data.error?.message ?? '내용 없음'}`);
  } else if (!route) {
    console.log(`✗ ${name}\n    경로 없음`);
  } else {
    const lines = (route.legs ?? [])
      .flatMap((leg) => leg.steps ?? [])
      .map((step) => step.transitDetails?.transitLine?.name)
      .filter(Boolean);
    const minutes = Math.round(parseInt(route.duration, 10) / 60);
    console.log(`✓ ${name}\n    ${minutes}분${lines.length ? ` (${lines.join(' → ')})` : ''}`);
  }
}
