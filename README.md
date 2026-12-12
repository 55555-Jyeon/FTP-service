# FTP-service
Fast Travel Planner Service — 출발지·도착지·날짜를 넣고 가고 싶은 장소를 모아 두면, 항공편 시각과 숙소를 반영해 동선이 짧게 일자별로 묶어 주는 여행 일정 플래너.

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
- AI는 Google Gemini **무료 등급**을 쓴다. Google AI Studio(aistudio.google.com)에서 카드 등록 없이 API 키를 발급받는다.
  결제 수단을 연결하지 않으면 과금되지 않는다(무료 등급 입력 데이터는 Google 서비스 개선에 쓰일 수 있음).
- Vercel 환경 변수에 `GEMINI_API_KEY`를 넣고 재배포하면 AI 보강이 켜진다. 모델은 `GEMINI_MODEL`(기본 `gemini-3.5-flash-lite`)로 바꿀 수 있다.
- 키가 없으면 API가 501, 무료 한도를 넘으면 429를 돌려주고, 화면은 거리 기반 일정을 보여 준다.
- 실제 이동 시간(도보·차량)은 OpenRouteService **무료 플랜**을 쓴다(`api/travel-times.ts`). account.heigit.org에서 카드 없이 키를 발급받아
  Vercel 환경 변수 `ORS_API_KEY`에 넣고 재배포한다. 키가 없으면 직선 거리로 보여 준다.
- 대중교통 시간은 [Transitous](https://transitous.org/api/) 무료 API를 쓴다(`api/transit.ts`, 키 없음). 버튼을 눌렀을 때만 조회하고 직접 고칠 수 있다.
  Transitous는 **오픈소스·비상업 프로젝트만** 쓸 수 있으므로 저장소 공개와 라이선스를 유지해야 한다. [데이터 출처](https://transitous.org/sources/)

## 구조

```
api/recommend.ts           AI 프록시 (키는 서버에만)
api/travel-times.ts        실제 이동 시간 프록시 (OpenRouteService)
api/transit.ts             대중교통 시간 프록시 (Transitous)
api/draft.ts               컨셉에 맞는 장소 추천 (Gemini)
src/lib/itinerary.ts       동선 묶기(k-means + 경로 정렬) · AI 응답 검증
src/lib/trip.ts            여행 일수·날짜별 활동 시간·계획 중/지난 여행 분류
src/lib/airports.ts        공항 목록(출발지·도착지)
src/lib/dayPlans.ts        첫날·마지막 날 시작·끝 지점과 장소 수
src/lib/route.ts           해시 주소(#/, #/trip/:id)
src/lib/draft.ts           AI 장소 추천 요청·지도 확인
src/lib/reroute.ts         장소·숙소가 바뀌면 일정 다시 계산
src/lib/placeSearch.ts     OpenStreetMap Nominatim 장소 검색
src/lib/googleMaps.ts      구글 지도 길찾기 URL
src/lib/mapLayers.ts       지도 마커·경로 선 데이터, 일자별 색
src/lib/recommendApi.ts    /api/recommend 호출
src/lib/travelTimesApi.ts  /api/travel-times 호출·응답 검증
src/lib/transitApi.ts      /api/transit 호출, 조회 시각 계산
src/store/usePlaceStore.ts 폴더·장소·일정 (localStorage 저장)
src/store/useShareStore.ts 함께 짜기 (초대·수정 권한·실시간 반영)
src/components/*           화면 컴포넌트
```

## 로그인과 계정 저장 (선택)

Firebase 설정이 없으면 로그인 버튼이 보이지 않고, 여행은 브라우저에만 저장된다.

1. Firebase 프로젝트에서 웹 앱을 등록하고 Authentication의 Google 로그인과 Firestore를 켠다.
2. `.env.example`을 `.env.local`로 복사해 값을 채운다. Vercel 환경 변수에도 같은 이름으로 넣고 재배포한다.
3. Authentication > Settings > Authorized domains에 배포 주소를 추가한다.
4. Firestore > Rules에 [firestore.rules](firestore.rules) 내용을 붙여 넣고 게시한다. 규칙이 바뀌면 다시 게시한다.

### 함께 짜기

로그인한 사람은 여행에서 [공유]를 눌러 초대 링크를 만든다. 링크를 받은 사람은 로그인해 참여하고,
한 번에 한 명씩 [수정]을 눌러 고친다. 자세한 동작은 [설계 문서](docs/superpowers/specs/2026-12-12-share-design.md).
