import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import clsx from 'clsx';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { buildMapLayers, dayColor, type MapMarker } from '../../lib/mapLayers';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Itinerary, Place } from '../../types';
import styles from './style.module.scss';

interface MapViewProps {
  places: Place[];
  lodging: Place | null;
  itinerary: Itinerary | null;
}

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const SINGLE_PLACE_ZOOM = 15;
const MAX_FIT_ZOOM = 16;

/** 장소 이름은 외부(OSM) 데이터라 HTML 문자열로 넣지 않고 DOM으로 만든다 */
function createPopup(marker: MapMarker): HTMLElement {
  const root = document.createElement('div');
  const name = document.createElement('strong');
  name.textContent = marker.name;
  const meta = document.createElement('div');
  meta.textContent =
    marker.kind === 'airport'
      ? '공항'
      : marker.kind === 'lodging'
      ? '숙소'
      : [marker.day !== null ? `Day ${marker.day} · ${marker.order}번째` : null, marker.category]
          .filter(Boolean)
          .join(' · ');
  root.append(name, meta);
  return root;
}

function createIcon(marker: MapMarker, dimmed: boolean): L.DivIcon {
  const isLodging = marker.kind === 'lodging';
  const el = document.createElement('span');
  el.className = clsx(styles.marker, { [styles.lodgingMarker]: isLodging, [styles.dimmed]: dimmed });
  el.style.setProperty('--marker-color', marker.color);
  el.textContent = marker.kind === 'airport' ? '✈' : isLodging ? '숙' : marker.order !== null ? String(marker.order) : '';
  const size = isLodging ? 30 : 26;
  return L.divIcon({
    className: styles.markerWrap,
    html: el,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

export function MapView({ places, lodging, itinerary }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const groupRef = useRef<L.LayerGroup | null>(null);
  const [focusDay, setFocusDay] = useState<number | null>(null);
  const travelMode = usePlaceStore((s) => s.travelMode);

  const routePaths = travelMode === 'transit' ? undefined : itinerary?.routePaths?.[travelMode];
  const layers = useMemo(
    () => buildMapLayers(places, itinerary, routePaths, lodging),
    [places, itinerary, routePaths, lodging],
  );
  const hasRoadLines = layers.lines.some((line) => line.followsRoad);
  const hasAirport = layers.markers.some((marker) => marker.kind === 'airport');
  const days = itinerary?.days.map((d) => d.day) ?? [];

  useEffect(function createMap() {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, { scrollWheelZoom: false });
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION, className: styles.tiles }).addTo(map);
    groupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      groupRef.current = null;
    };
  }, []);

  useEffect(
    function resetFocusOnNewItinerary() {
      setFocusDay(null);
    },
    [itinerary?.createdAt],
  );

  useEffect(
    function drawLayers() {
      const map = mapRef.current;
      const group = groupRef.current;
      if (!map || !group) return;

      group.clearLayers();
      const isDimmed = (day: number | null, kind: MapMarker['kind'] = 'place') =>
        kind === 'place' && focusDay !== null && day !== focusDay;

      layers.lines.forEach((line) => {
        L.polyline(line.points, {
          color: line.color,
          weight: line.followsRoad ? 5 : 3,
          opacity: isDimmed(line.day) ? 0.15 : 0.85,
          // 도로 경로가 아닌 직선은 점선으로 구분
          dashArray: line.followsRoad ? undefined : '6 8',
        }).addTo(group);
      });

      layers.markers.forEach((marker) => {
        const dimmed = isDimmed(marker.day, marker.kind);
        L.marker([marker.lat, marker.lng], {
          icon: createIcon(marker, dimmed),
          title: marker.name,
          zIndexOffset: dimmed ? -1000 : marker.kind === 'lodging' ? 1000 : 0,
        })
          .bindPopup(createPopup(marker))
          .addTo(group);
      });

      const focused =
        focusDay === null
          ? layers.markers
          : layers.markers.filter((m) => m.day === focusDay || m.kind === 'lodging');
      const points = focused.map((m) => L.latLng(m.lat, m.lng));
      if (points.length === 1) map.setView(points[0], SINGLE_PLACE_ZOOM);
      else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [32, 32], maxZoom: MAX_FIT_ZOOM });
    },
    [layers, focusDay],
  );

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <h3>지도</h3>
        {days.length > 0 && (
          <div className={styles.legend} role="radiogroup" aria-label="지도에서 볼 일자">
            <button
              type="button"
              role="radio"
              aria-checked={focusDay === null}
              className={clsx(styles.chip, { [styles.chipActive]: focusDay === null })}
              onClick={() => setFocusDay(null)}
            >
              전체
            </button>
            {days.map((day) => (
              <button
                key={day}
                type="button"
                role="radio"
                aria-checked={focusDay === day}
                className={clsx(styles.chip, { [styles.chipActive]: focusDay === day })}
                style={{ '--chip-color': dayColor(day) } as CSSProperties}
                onClick={() => setFocusDay(focusDay === day ? null : day)}
              >
                <span className={styles.dot} />
                Day {day}
              </button>
            ))}
          </div>
        )}
      </div>
      <div ref={containerRef} className={styles.map} />
      <p className={styles.note}>
        {!itinerary
          ? '일정을 추천받으면 일자별 색과 방문 순서로 표시돼요.'
          : hasRoadLines
            ? `숫자는 그날 방문 순서, 실선은 ${travelMode === 'driving' ? '차량' : '도보'} 도로 경로예요.${travelMode === 'walking' && hasAirport ? ' 공항 구간은 차량 경로예요.' : ''} 마커를 누르면 장소 이름이 보여요.`
            : '숫자는 그날 방문 순서, 점선은 순서대로 이은 직선이에요. 도보·차량을 고르면 도로 경로로 바뀌어요.'}
      </p>
    </div>
  );
}
