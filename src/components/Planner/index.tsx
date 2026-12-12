import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { buildDayPlans } from '../../lib/dayPlans';
import { buildItinerary, clampDayCount, MAX_DAYS, mergeAiPlan } from '../../lib/itinerary';
import { buildRecommendRequest, requestAiPlan } from '../../lib/recommendApi';
import { tripDayCount } from '../../lib/trip';
import { useCanEdit, usePlaceStore } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import { ItineraryView } from '../ItineraryView';
import { SparePrompt } from '../SparePrompt';
import styles from './style.module.scss';

interface PlannerProps {
  folder: Folder;
  /** 보고 있는 날. null이면 전체 */
  focusDay: number | null;
}

type AiStatusType = 'idle' | 'loading' | 'applied' | 'not-configured' | 'rate-limited' | 'error' | 'invalid';

const AI_MESSAGES: Record<Exclude<AiStatusType, 'idle' | 'applied'>, string> = {
  loading: 'AI가 일정을 다듬는 중이에요…',
  'not-configured': 'AI가 아직 연결되지 않아 거리 기반으로 묶은 일정이에요.',
  'rate-limited': 'AI 무료 사용량을 잠시 다 써서 거리 기반으로 묶은 일정이에요. 잠시 후 다시 추천받아 보세요.',
  error: 'AI 응답을 받지 못해 거리 기반으로 묶은 일정을 보여 드려요.',
  invalid: 'AI 응답이 올바르지 않아 거리 기반으로 묶은 일정을 보여 드려요.',
};

/** 하루 4곳 정도를 기준으로 기본 일수를 제안 */
const suggestDays = (placeCount: number) => clampDayCount(Math.ceil(placeCount / 4), placeCount);

export function Planner({ folder, focusDay }: PlannerProps) {
  const setItinerary = usePlaceStore((s) => s.setItinerary);
  const placeCount = folder.places.length;
  const canEdit = useCanEdit(folder.id);

  const [dayCount, setDayCount] = useState(() => folder.itinerary?.dayCount ?? suggestDays(placeCount));
  const [aiStatus, setAiStatus] = useState<AiStatusType>('idle');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(function abortAiRequestOnUnmount() {
    return () => abortRef.current?.abort();
  }, []);

  const maxSelectableDays = Math.max(1, Math.min(MAX_DAYS, placeCount));
  // 여행 날짜가 있으면 일수는 날짜에서 정해진다
  const tripDays = folder.trip ? tripDayCount(folder.trip.startDate, folder.trip.endDate) : 0;
  const selectedDays = tripDays || Math.min(dayCount, maxSelectableDays);

  const handleRecommend = async () => {
    if (folder.itinerary?.manual && !window.confirm('손으로 옮긴 순서가 사라져요. 일정을 다시 짤까요?')) return;
    const { id: folderId, places, name, country } = folder;
    const lodging = folder.lodging ?? undefined;
    const plans = folder.trip && buildDayPlans(folder.trip, places.length, lodging);
    const draft = buildItinerary(places, selectedDays, lodging, plans);
    const createdAt = Date.now();
    const base = { dayCount: selectedDays, ...(lodging ? { lodging } : {}) };
    setItinerary(folderId, { ...base, days: draft, source: 'local', createdAt });

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiStatus('loading');

    let result;
    try {
      result = await requestAiPlan(buildRecommendRequest(name, country, draft, places, lodging), controller.signal);
    } catch {
      return; // 취소됨
    }

    // 기다리는 사이 장소가 바뀌었거나 다시 추천했으면 버린다
    const current = usePlaceStore.getState().folders.find((f) => f.id === folderId);
    if (current?.itinerary?.createdAt !== createdAt) {
      setAiStatus('idle');
      return;
    }

    if (result.status !== 'ok') {
      setAiStatus(result.status);
      return;
    }
    const merged = mergeAiPlan(draft, places, result.plan, lodging);
    if (!merged.usedAi) {
      setAiStatus('invalid');
      return;
    }
    // 순서가 바뀐 새 일정이므로 createdAt을 새로 준다. 초안 기준으로 받던 이동 시간이 섞이지 않게 한다
    setItinerary(folderId, {
      ...base,
      days: merged.days,
      source: 'ai',
      summary: merged.summary,
      createdAt: Math.max(Date.now(), createdAt + 1),
    });
    setAiStatus('applied');
  };

  const message = aiStatus !== 'idle' && aiStatus !== 'applied' ? AI_MESSAGES[aiStatus] : null;

  return (
    <div className={styles.planner}>
      <div className={styles.controls}>
        <h2>여행 일정</h2>
        <div className={styles.actions}>
          {tripDays ? (
            <span className={styles.days}>
              {tripDays - 1}박 {tripDays}일
            </span>
          ) : (
            <select
              aria-label="여행 일수"
              value={selectedDays}
              disabled={!canEdit || placeCount === 0}
              onChange={(e) => setDayCount(Number(e.target.value))}
            >
              {Array.from({ length: maxSelectableDays }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}일
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className={styles.recommend}
            disabled={!canEdit || placeCount === 0 || aiStatus === 'loading'}
            onClick={handleRecommend}
          >
            <Sparkles size={18} /> {folder.concept ? 'AI로 순서 다듬기' : folder.itinerary ? '다시 추천 받기' : 'AI 일정 추천 받기'}
          </button>
        </div>
      </div>

      {placeCount === 0 && <p className={styles.message}>장소를 1곳 이상 담으면 일정을 추천해 드려요.</p>}
      {message && <p className={styles.message}>{message}</p>}
      {!folder.itinerary && placeCount > 0 && (
        <p className={styles.message}>
          {tripDays ? '추천을 받으면' : '일수를 고르고 추천을 받으면'} 가까운 곳끼리 하루씩 묶어 드려요.
          {folder.trip && ' 첫날은 도착 공항에서, 마지막 날은 출발 공항에서 끝나요.'}
          {folder.lodging && ' 숙소를 오가는 순서로 짜요.'}
        </p>
      )}

      {canEdit && <SparePrompt folder={folder} />}
      {folder.itinerary && <ItineraryView folderId={folder.id} itinerary={folder.itinerary} places={folder.places} focusDay={focusDay} />}
    </div>
  );
}
