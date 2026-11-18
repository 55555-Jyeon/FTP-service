import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import clsx from 'clsx';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { buildMapLayers, dayColor, type MapMarker } from '../../lib/mapLayers';
import type { Itinerary, Place } from '../../types';
import styles from './style.module.scss';

interface MapViewProps {
  places: Place[];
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
  meta.textContent = [marker.day !== null ? `Day ${marker.day} · ${marker.order}번째` : null, marker.category]
    .filter(Boolean)
    .join(' · ');
  root.append(name, meta);
  return root;
}

function createIcon(marker: MapMarker, dimmed: boolean): L.DivIcon {
  const el = document.createElement('span');
  el.className = clsx(styles.marker, { [styles.dimmed]: dimmed });
  el.style.setProperty('--marker-color', marker.color);
  el.textContent = marker.order !== null ? String(marker.order) : '';
  return L.divIcon({ className: styles.markerWrap, html: el, iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12] });
}

export function MapView({ places, itinerary }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const groupRef = useRef<L.LayerGroup | null>(null);
  const [focusDay, setFocusDay] = useState<number | null>(null);

  const layers = useMemo(() => buildMapLayers(places, itinerary), [places, itinerary]);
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
      const isDimmed = (day: number | null) => focusDay !== null && day !== focusDay;

      layers.lines.forEach((line) => {
        L.polyline(line.points, {
          color: line.color,
          weight: 4,
          opacity: isDimmed(line.day) ? 0.15 : 0.85,
        }).addTo(group);
      });

      layers.markers.forEach((marker) => {
        const dimmed = isDimmed(marker.day);
        L.marker([marker.lat, marker.lng], {
          icon: createIcon(marker, dimmed),
          title: marker.name,
          zIndexOffset: dimmed ? -1000 : 0,
        })
          .bindPopup(createPopup(marker))
          .addTo(group);
      });

      const focused = focusDay === null ? layers.markers : layers.markers.filter((m) => m.day === focusDay);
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
        {itinerary
          ? '숫자는 그날 방문 순서, 선은 순서대로 이은 직선이에요. 마커를 누르면 장소 이름이 보여요.'
          : '일정을 추천받으면 일자별 색과 방문 순서로 표시돼요.'}
      </p>
    </div>
  );
}
