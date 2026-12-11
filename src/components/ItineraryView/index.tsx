import { useEffect, useState, type CSSProperties } from 'react';
import { dayColor } from '../../lib/mapLayers';
import { BedDouble, ExternalLink, Lightbulb, Plane } from 'lucide-react';
import { isAirport, legMode, requestDayTravel } from '../../lib/airportLegs';
import { dayEnds } from '../../lib/itinerary';
import { SLOT_LABELS } from '../../lib/slots';
import { sumTransit, transitKey } from '../../lib/transit';
import { requestTransit, sampleDeparture } from '../../lib/transitApi';
import clsx from 'clsx';
import { buildDirectionsUrl, MAX_WAYPOINTS, type TravelModeType } from '../../lib/googleMaps';

import {
  formatDuration,
  formatKm,
  toDayCoordinates,
  type TravelTimesResultType,
} from '../../lib/travelTimesApi';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { DayTravelType, Itinerary, Place } from '../../types';
import { PlaceActions } from '../PlaceActions';
import { TransitInput } from '../TransitInput';
import styles from './style.module.scss';

interface ItineraryViewProps {
  folderId: string;
  itinerary: Itinerary;
  places: Place[];
  /** 보고 있는 날. null이면 전체 */
  focusDay: number | null;
}

type FetchStatusType = 'idle' | 'loading' | Exclude<TravelTimesResultType['status'], 'ok'>;

const MODE_OPTIONS: { value: TravelModeType; label: string }[] = [
  { value: 'walking', label: '도보' },
  { value: 'transit', label: '대중교통' },
  { value: 'driving', label: '차량' },
];

const MODE_LABEL: Record<TravelModeType, string> = { walking: '도보', transit: '대중교통', driving: '차량' };

const STATUS_MESSAGES: Partial<Record<FetchStatusType, string>> = {
  loading: '실제 이동 시간을 불러오는 중이에요…',
  'not-configured': '실제 이동 시간 서비스가 아직 연결되지 않아 직선 거리로 보여 드려요.',
  'rate-limited': '이동 시간 무료 사용량을 잠시 다 써서 직선 거리로 보여 드려요.',
  error: '실제 이동 시간을 불러오지 못해 직선 거리로 보여 드려요.',
};

interface Stop {
  key: string;
  place: Place;
  /** 방문 순서. 숙소·공항이면 null */
  order: number | null;
  label: string;
}

/** 일정 카드에 보여 줄 순서. 시작점·끝점(숙소·공항)이 있으면 앞뒤에 붙인다 */
function toStops(route: Place[], { start, end }: { start?: Place; end?: Place }): Stop[] {
  const visits = route.map((place, i) => ({ key: place.id, place, order: i + 1, label: place.category }));
  if (route.length === 0) return visits;
  return [
    ...(start ? [{ key: 'start', place: start, order: null, label: isAirport(start) ? '도착 공항' : '숙소 출발' }] : []),
    ...visits,
    ...(end ? [{ key: 'end', place: end, order: null, label: isAirport(end) ? '출발 공항' : '숙소 도착' }] : []),
  ];
}

/** 하루에 이보다 많으면 빡빡하다고 알려 준다 */
const CROWDED_PLACES = 6;

/** 서버에 키가 없으면 같은 화면에서 다시 요청하지 않는다 */
let routingNotConfigured = false;

export function ItineraryView({ folderId, itinerary, places, focusDay }: ItineraryViewProps) {
  const setTravelTimes = usePlaceStore((s) => s.setTravelTimes);
  const mode = usePlaceStore((s) => s.travelMode);
  const setMode = usePlaceStore((s) => s.setTravelMode);
  const transitMinutes = usePlaceStore((s) => s.folders.find((f) => f.id === folderId)?.transitMinutes);
  const setTransitMinutes = usePlaceStore((s) => s.setTransitMinutes);
  const [status, setStatus] = useState<FetchStatusType>(routingNotConfigured ? 'not-configured' : 'idle');
  const transitLines = usePlaceStore((s) => s.folders.find((f) => f.id === folderId)?.transitLines);
  const startDate = usePlaceStore((s) => s.folders.find((f) => f.id === folderId)?.trip?.startDate);
  const [loadingDay, setLoadingDay] = useState<number | null>(null);
  const [transitNotice, setTransitNotice] = useState<{ day: number; text: string } | null>(null);

  /** 그날 비어 있는 구간을 하나씩 조회해 채운다 */
  const fillTransit = async (day: number, legs: [Place, Place][]) => {
    setLoadingDay(day);
    setTransitNotice(null);
    let noRoute = 0;
    let failure: string | null = null;
    for (const [from, to] of legs) {
      const result = await requestTransit(from, to, sampleDeparture(startDate, day, from.lng));
      if (result.status === 'ok') {
        setTransitMinutes(folderId, transitKey(from.id, to.id), result.minutes, {
          from: from.id,
          lines: result.lines,
        });
      } else if (result.status === 'no-route') {
        noRoute += 1;
      } else {
        failure =
          result.status === 'rate-limited'
            ? '조회가 잠시 몰렸어요. 조금 뒤에 다시 눌러 주세요.'
            : '대중교통 시간을 불러오지 못했어요. 직접 넣거나 다시 눌러 주세요.';
        break;
      }
    }
    const text = failure ?? (noRoute ? `${noRoute}구간은 경로를 찾지 못했어요.` : null);
    if (text) setTransitNotice({ day, text });
    setLoadingDay(null);
  };

  const byId = new Map(places.map((p) => [p.id, p]));
  const routedMode = mode === 'transit' ? null : mode;
  const savedTravelDays = routedMode ? itinerary.travel?.[routedMode] : undefined;
  // 모든 날이 실패(null)로 저장돼 있으면 없는 것으로 보고 다시 받는다
  const travelDays: DayTravelType[] | undefined = savedTravelDays?.some((day) => day !== null)
    ? savedTravelDays
    : undefined;
  // 도로 경로가 생기기 전에 받아 둔 이동 시간이면 경로를 받으러 한 번 더 요청한다
  const hasPaths = Boolean(routedMode && itinerary.routePaths?.[routedMode]);

  useEffect(
    function fetchTravelTimesForMode() {
      if (!routedMode || (travelDays && hasPaths) || routingNotConfigured) return;

      const controller = new AbortController();
      const dayCoordinates = toDayCoordinates(itinerary.days, places, itinerary.lodging);
      const airportEnds = itinerary.days.map((day) => {
        const { start, end } = dayEnds(day, itinerary.lodging);
        return { start: isAirport(start), end: isAirport(end) };
      });
      setStatus('loading');
      requestDayTravel(routedMode, dayCoordinates, airportEnds, controller.signal)
        .then((result) => {
          if (result.status === 'ok') {
            setTravelTimes(folderId, itinerary.createdAt, routedMode, result.days, result.paths);
            setStatus('idle');
            return;
          }
          if (result.status === 'not-configured') routingNotConfigured = true;
          setStatus(result.status);
        })
        .catch(() => undefined); // 취소됨
      return () => controller.abort();
    },
    // travelDays가 채워지면 멈춘다. 장소가 바뀌면 일정이 새로 만들어지므로 createdAt으로 충분
    [routedMode, itinerary.createdAt, Boolean(travelDays), hasPaths, folderId],
  );

  const message =
    mode === 'transit'
      ? '시간은 여행 날짜와 같은 요일의 오전 10시 시간표 기준 참고값이에요. 직접 고칠 수 있어요.'
      : travelDays
        ? null
        : STATUS_MESSAGES[status];

  return (
    <div className={styles.wrap}>
      <div className={styles.summaryRow}>
        <span className={clsx(styles.badge, { [styles.aiBadge]: itinerary.source === 'ai' })}>
          {itinerary.source === 'ai' ? 'AI 추천' : '거리 기반'}
        </span>
        {itinerary.summary && <p className={styles.summary}>{itinerary.summary}</p>}
      </div>

      <div className={styles.modeRow}>
        <div className={styles.modeToggle} role="radiogroup" aria-label="이동 수단">
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={mode === option.value}
              className={clsx(styles.modeButton, { [styles.modeActive]: mode === option.value })}
              onClick={() => setMode(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        {message && <p className={styles.modeMessage}>{message}</p>}
      </div>

      <ol className={styles.days}>
        {itinerary.days.map((day, dayIndex) => {
          if (focusDay !== null && day.day !== focusDay) return null;
          const route = day.placeIds.map((id) => byId.get(id)).filter((p): p is Place => Boolean(p));
          const ends = dayEnds(day, itinerary.lodging);
          const stops = toStops(route, ends);
          // 직선 거리도 화면 순서(시작점 → … → 끝점)에 맞춘다 (받아 온 이동 시간 구간과 같은 순서)
          const straightKm = [
            ...(ends.start ? [day.fromLodgingKm ?? 0] : []),
            ...day.legKm,
            ...(ends.end ? [day.toLodgingKm ?? 0] : []),
          ];
          const legs = travelDays?.[dayIndex] ?? null;
          const totalSec = legs?.reduce((sum, leg) => sum + leg.durationSec, 0);
          // 도보에서 공항 구간은 차량이라, 하루 전체 도보 링크에서는 공항을 뺀다
          const hasDrivingLeg = mode === 'walking' && stops.some((s) => isAirport(s.place));
          const mapStops = stops.map((s) => s.place).filter((p) => !hasDrivingLeg || !isAirport(p));
          const mapUrl = buildDirectionsUrl(mapStops, mode);

          const transit =
            mode === 'transit'
              ? sumTransit(
                  stops.map((s) => s.place.id),
                  transitMinutes,
                )
              : null;
          const emptyLegs =
            mode === 'transit'
              ? stops
                  .slice(1)
                  .map((s, i): [Place, Place] => [stops[i].place, s.place])
                  .filter(([from, to]) => transitMinutes?.[transitKey(from.id, to.id)] === undefined)
              : [];
          const timeLabel = transit?.entered
            ? `대중교통 ${formatDuration(transit.minutes * 60)}${transit.missing ? ` · ${transit.missing}구간 미입력` : ''}`
            : legs && totalSec !== undefined
              ? `${hasDrivingLeg ? '도보·차량' : MODE_LABEL[mode]} ${formatDuration(totalSec)}`
              : `직선 ${formatKm(day.totalKm)}`;

          return (
            <li key={day.day} className={styles.day} style={{ '--day-color': dayColor(day.day) } as CSSProperties}>
              <div className={styles.dayHead}>
                <div>
                  <span className={styles.dayLabel}>Day {day.day}</span>
                  {day.theme && <span className={styles.theme}>{day.theme}</span>}
                </div>
                <span className={styles.total}>
                  {route.length === 0
                    ? '자유 일정'
                    : `${route.length}곳 · ${timeLabel}`}
                </span>
              </div>

              {route.length > CROWDED_PLACES && <p className={styles.crowded}>하루에 돌기엔 빡빡해요.</p>}

              {emptyLegs.length > 0 && (
                <button
                  type="button"
                  className={styles.fetchTransit}
                  disabled={loadingDay !== null}
                  onClick={() => fillTransit(day.day, emptyLegs)}
                >
                  {loadingDay === day.day ? '불러오는 중…' : `대중교통 시간 불러오기 (${emptyLegs.length}구간)`}
                </button>
              )}
              {mode === 'transit' && transitNotice?.day === day.day && (
                <p className={styles.crowded} role="status">
                  {transitNotice.text}
                </p>
              )}

              <ol className={styles.stops}>
                {stops.map((stop, i) => {
                  const { place } = stop;
                  const next = stops[i + 1]?.place;
                  const leg = legs?.[i];
                  const nextMode = next ? legMode(mode, place, next) : mode;
                  const legUrl = next ? buildDirectionsUrl([place, next], nextMode) : null;
                  const isAnchor = stop.order === null;
                  const route = next ? transitLines?.[transitKey(place.id, next.id)] : undefined;
                  // 반대 방향으로 조회해 둔 값이면 노선 순서를 뒤집는다
                  const lines = route && (route.from === place.id ? route.lines : [...route.lines].reverse());
                  return (
                    <li key={`${stop.key}`} className={styles.stop}>
                      <span className={clsx(styles.order, { [styles.lodgingOrder]: isAnchor })}>
                        {!isAnchor ? stop.order : isAirport(place) ? <Plane size={14} /> : <BedDouble size={14} />}
                      </span>
                      <div className={styles.stopInfo}>
                        <span className={styles.stopName}>{place.name}</span>
                        <span className={styles.stopCategory}>{stop.label}</span>
                        {!isAnchor && place.slot && <span className={styles.slot}>{SLOT_LABELS[place.slot]}</span>}
                        {!isAnchor && place.note && <span className={styles.stopNote}>{place.note}</span>}
                        {!isAnchor && (
                          <span className={styles.stopActions}>
                            <PlaceActions folderId={folderId} place={place} />
                          </span>
                        )}
                      </div>
                      {next && (
                        <div className={styles.leg}>
                          <span>
                            {leg
                              ? `${MODE_LABEL[nextMode]} ${formatDuration(leg.durationSec)} · ${formatKm(leg.distanceM / 1000)}`
                              : `직선 ${formatKm(straightKm[i] ?? 0)}`}
                          </span>
                          {mode === 'transit' && (
                            <TransitInput
                              key={transitKey(place.id, next.id)}
                              minutes={transitMinutes?.[transitKey(place.id, next.id)]}
                              label={`${place.name}에서 ${next.name}까지 대중교통 시간`}
                              onChange={(minutes) => setTransitMinutes(folderId, transitKey(place.id, next.id), minutes)}
                            />
                          )}
                          {legUrl && (
                            <a
                              className={styles.legLink}
                              href={legUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`${place.name}에서 ${next.name}까지 길찾기`}
                            >
                              길찾기
                            </a>
                          )}
                          {mode === 'transit' && lines && (
                            <span className={styles.lines}>{lines.length ? lines.join(' → ') : '걸어서 이동'}</span>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>

              {day.tips && day.tips.length > 0 && (
                <ul className={styles.tips}>
                  {day.tips.map((tip) => (
                    <li key={tip}>
                      <Lightbulb size={14} /> {tip}
                    </li>
                  ))}
                </ul>
              )}

              {mapUrl && (
                <a className={styles.mapLink} href={mapUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={14} /> 하루 전체 경로 구글 지도로 보기
                  {hasDrivingLeg && ' (공항 구간 제외)'}
                  {mapStops.length > MAX_WAYPOINTS + 2 && ` (경유지 ${MAX_WAYPOINTS}곳까지)`}
                </a>
              )}
            </li>
          );
        })}
      </ol>
      <p className={styles.note}>
        길찾기 링크를 누르면 출발지·도착지가 채워진 채로 구글 지도(앱이 있으면 앱)가 열려요.
        {travelDays && ' 이동 시간 © openrouteservice.org · OpenStreetMap'}
        {mode === 'transit' && (
          <>
            {' 대중교통 데이터 '}
            <a href="https://transitous.org/sources/" target="_blank" rel="noopener noreferrer">
              Transitous 출처
            </a>
            {' · © OpenStreetMap'}
          </>
        )}
      </p>
    </div>
  );
}
