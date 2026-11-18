# FTP-service
Fast Travel Planner Service — 가고 싶은 장소를 폴더에 모아 두면 동선이 짧게 일자별로 묶어 주는 여행 일정 플래너.

기획서: [docs/PLANNING.md](docs/PLANNING.md)

## 실행

```bash
npm install
npm run dev     # 로컬 (AI API 없이 거리 기반 추천만 동작)
npm test        # 단위 테스트
npm run build
```

## 배포 (Vercel)

- `api/recommend.ts`가 AI 보강을 담당하는 서버리스 함수다.
- Vercel 환경 변수에 `OPENAI_API_KEY`를 넣으면 AI 보강이 켜진다. 모델은 `OPENAI_MODEL`(기본 `gpt-4o-mini`)로 바꿀 수 있다.
- 키가 없으면 API가 501을 돌려주고, 화면은 거리 기반 일정만 보여 준다.

## 구조

```
api/recommend.ts           AI 프록시 (키는 서버에만)
src/lib/itinerary.ts       동선 묶기(k-means + 경로 정렬) · AI 응답 검증
src/lib/placeSearch.ts     OpenStreetMap Nominatim 장소 검색
src/lib/googleMaps.ts      구글 지도 길찾기 URL
src/lib/recommendApi.ts    /api/recommend 호출
src/store/usePlaceStore.ts 폴더·장소·일정 (localStorage 저장)
src/components/*           화면 컴포넌트
```
