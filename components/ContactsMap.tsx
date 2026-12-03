"use client";

import { useEffect, useRef } from "react";

import type { StyleSpecification } from "maplibre-gl";

import "maplibre-gl/dist/maplibre-gl.css";

type ContactsMapProps = {
  /** Точка компании: [широта, долгота]. */
  point: [number, number];
  /** Центр карты на широком экране — сдвинут, чтобы метку не закрывала карточка. */
  desktopCenter: [number, number];
  /** Масштаб в привычной шкале веб-карт (15 — район, 17 — дома). */
  zoom: number;
  label: string;
};

// Плитки карты лежат в public/map/tiles и покрывают только этот прямоугольник
// (Автозаводский район Тольятти с запасом): [запад, юг, восток, север].
const MAP_BOUNDS: [number, number, number, number] = [49.14, 53.48, 49.38, 53.59];
const TILE_MIN_ZOOM = 11;
const TILE_MAX_ZOOM = 14;

const pinSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50" viewBox="0 0 40 50" aria-hidden="true">
  <path d="M20 1.5C9.8 1.5 1.5 9.6 1.5 19.7c0 12.9 15.4 26.9 17.3 28.5a1.8 1.8 0 0 0 2.4 0c1.9-1.6 17.3-15.6 17.3-28.5C38.5 9.6 30.2 1.5 20 1.500Z" fill="#cc1a2c" stroke="#ffffff" stroke-width="3"/>
  <circle cx="20" cy="19.500" r="6.500" fill="#ffffff"/>
</svg>`;

const roadName = ["coalesce", ["get", "name:ru"], ["get", "name"]];

// Светлая палитра в нейтральном сером сайта (#f8f8f8, #e8e8e8): белые дороги,
// едва заметные зелень и вода.
const colors = {
  background: "#f1f1f1",
  landuse: "#ededed",
  green: "#e1e8dc",
  water: "#d5e0e8",
  building: "#e2e2e2",
  buildingOutline: "#d5d5d5",
  path: "#d6d6d6",
  rail: "#cccccc",
  road: "#ffffff",
  roadCasing: "#d8d8d8",
  roadName: "#6e6e6e",
  placeName: "#a0a0a0"
};

const roadWidths = {
  service: ["interpolate", ["exponential", 1.6], ["zoom"], 13, 0.6, 16, 3, 18, 8],
  minor: ["interpolate", ["exponential", 1.6], ["zoom"], 12, 0.6, 14, 2.5, 16, 7, 18, 16],
  secondary: ["interpolate", ["exponential", 1.6], ["zoom"], 11, 0.8, 14, 4.5, 16, 11, 18, 24],
  primary: ["interpolate", ["exponential", 1.6], ["zoom"], 11, 1.2, 14, 6.5, 16, 15, 18, 30]
};

const roadFilters = {
  service: ["==", ["get", "class"], "service"],
  minor: ["==", ["get", "class"], "minor"],
  secondary: ["in", ["get", "class"], ["literal", ["secondary", "tertiary"]]],
  primary: ["in", ["get", "class"], ["literal", ["primary", "trunk", "motorway"]]]
};

type RoadKind = keyof typeof roadWidths;
const roadKinds: RoadKind[] = ["service", "minor", "secondary", "primary"];

/** Дороги рисуются дважды: сначала все обводки, потом все полотна — так перекрёстки сливаются. */
function roadLayers(part: "casing" | "fill"): StyleSpecification["layers"] {
  return roadKinds.map((kind) => ({
    id: `road-${kind}-${part}`,
    type: "line",
    source: "osm",
    "source-layer": "transportation",
    minzoom: kind === "service" ? 13 : 0,
    filter: roadFilters[kind],
    layout: { "line-cap": "round", "line-join": "round" },
    paint:
      part === "casing"
        ? { "line-color": colors.roadCasing, "line-width": 1, "line-gap-width": roadWidths[kind] }
        : { "line-color": colors.road, "line-width": roadWidths[kind] }
  })) as StyleSpecification["layers"];
}

/** Стиль карты под сайт: без значков и лишних подписей. */
function buildStyle(origin: string): StyleSpecification {
  return {
    version: 8,
    glyphs: `${origin}/map/fonts/{fontstack}/{range}.pbf`,
    sources: {
      osm: {
        type: "vector",
        tiles: [`${origin}/map/tiles/{z}/{x}/{y}.pbf`],
        minzoom: TILE_MIN_ZOOM,
        maxzoom: TILE_MAX_ZOOM,
        bounds: MAP_BOUNDS,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>, <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>'
      }
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": colors.background } },
      {
        id: "landuse",
        type: "fill",
        source: "osm",
        "source-layer": "landuse",
        filter: ["in", ["get", "class"], ["literal", ["residential", "commercial", "retail", "industrial"]]],
        paint: { "fill-color": colors.landuse }
      },
      { id: "green", type: "fill", source: "osm", "source-layer": "landcover", paint: { "fill-color": colors.green } },
      { id: "park", type: "fill", source: "osm", "source-layer": "park", paint: { "fill-color": colors.green } },
      { id: "water", type: "fill", source: "osm", "source-layer": "water", paint: { "fill-color": colors.water } },
      {
        id: "waterway",
        type: "line",
        source: "osm",
        "source-layer": "waterway",
        paint: { "line-color": colors.water, "line-width": 1.5 }
      },
      {
        id: "building",
        type: "fill",
        source: "osm",
        "source-layer": "building",
        minzoom: 13,
        paint: { "fill-color": colors.building, "fill-outline-color": colors.buildingOutline }
      },
      {
        id: "road-path",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        minzoom: 14,
        filter: ["in", ["get", "class"], ["literal", ["path", "track"]]],
        paint: { "line-color": colors.path, "line-width": 1, "line-dasharray": [2, 2] }
      },
      {
        id: "road-rail",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ["rail", "transit"]]],
        paint: { "line-color": colors.rail, "line-width": 1.2, "line-dasharray": [4, 3] }
      },
      ...roadLayers("casing"),
      ...roadLayers("fill"),
      {
        id: "road-name",
        type: "symbol",
        source: "osm",
        "source-layer": "transportation_name",
        minzoom: 13,
        layout: {
          "symbol-placement": "line",
          "text-field": roadName as never,
          "text-font": ["noto"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 13, 11, 16, 13],
          "text-letter-spacing": 0.02
        },
        paint: { "text-color": colors.roadName, "text-halo-color": colors.background, "text-halo-width": 1.6 }
      },
      {
        id: "place-name",
        type: "symbol",
        source: "osm",
        "source-layer": "place",
        filter: ["in", ["get", "class"], ["literal", ["city", "town", "village", "suburb", "quarter", "neighbourhood"]]],
        layout: {
          "text-field": roadName as never,
          "text-font": ["noto"],
          "text-size": ["match", ["get", "class"], ["city", "town"], 15, 12],
          "text-letter-spacing": 0.06,
          "text-max-width": 8
        },
        paint: { "text-color": colors.placeName, "text-halo-color": colors.background, "text-halo-width": 1.6 }
      }
    ]
  };
}

/**
 * Карта проезда. Векторная (MapLibre): чёткая на любом экране и в цветах
 * сайта. Плитки района и шрифт подписей лежат в public/map — карта не зависит
 * от чужих серверов, в ней нет рекламы, ключей и лимитов. Данные —
 * OpenStreetMap. Маршрут люди строят по кнопкам «Мы на Яндекс Картах» и
 * «Мы в 2ГИС» в карточке контактов.
 */
export default function ContactsMap({ point, desktopCenter, zoom, label }: ContactsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const maplibregl = (await import("maplibre-gl")).default;
      const container = containerRef.current;

      if (cancelled || !container) {
        return;
      }

      // В админке координаты в порядке «широта, долгота», карте нужен обратный.
      const pointLngLat: [number, number] = [point[1], point[0]];
      const desktopLngLat: [number, number] = [desktopCenter[1], desktopCenter[0]];
      // У векторной карты шкала масштаба сдвинута на единицу относительно привычной.
      const mapZoom = Math.max(TILE_MIN_ZOOM, zoom - 1);
      const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

      let map: import("maplibre-gl").Map;

      try {
        map = new maplibregl.Map({
          container,
          style: buildStyle(window.location.origin),
          center: desktopLngLat,
          zoom: mapZoom,
          minZoom: TILE_MIN_ZOOM,
          maxZoom: 18,
          maxBounds: [
            [MAP_BOUNDS[0], MAP_BOUNDS[1]],
            [MAP_BOUNDS[2], MAP_BOUNDS[3]]
          ],
          attributionControl: false,
          // Колесо и палец должны прокручивать страницу, а не карту.
          scrollZoom: false,
          dragPan: canHover,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          keyboard: false
        });
      } catch {
        // Нет WebGL — остаётся ровный фон, адрес и кнопки карт есть в карточке.
        return;
      }

      map.touchZoomRotate.disableRotation();

      // Кнопки масштаба только там, где есть мышь: на телефоне карту
      // масштабируют двумя пальцами, а кнопки залезали бы под карточку.
      if (canHover) {
        // Свои «+» и «−» вместо штатных: те приближают к центру карты, и метка
        // уезжает за край. Эти держат метку на месте, пока она видна.
        const zoomBy = (delta: number) => {
          const pinVisible = map.getBounds().contains(pointLngLat);
          map.easeTo({ zoom: map.getZoom() + delta, duration: 300, ...(pinVisible ? { around: pointLngLat } : {}) });
        };
        const group = document.createElement("div");
        group.className = "maplibregl-ctrl maplibregl-ctrl-group";
        for (const [name, title, delta] of [
          ["zoom-in", "Приблизить", 1],
          ["zoom-out", "Отдалить", -1]
        ] as const) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = `maplibregl-ctrl-${name}`;
          button.title = title;
          button.setAttribute("aria-label", title);
          button.innerHTML = '<span class="maplibregl-ctrl-icon" aria-hidden="true"></span>';
          button.addEventListener("click", () => zoomBy(delta));
          group.appendChild(button);
        }
        map.addControl({ onAdd: () => group, onRemove: () => group.remove() }, "top-right");
      }

      // Подпись слева: справа внизу висит кнопка звонка.
      map.addControl(new maplibregl.AttributionControl({ compact: false }), "bottom-left");

      const pin = document.createElement("div");
      pin.innerHTML = pinSvg;
      pin.title = label;
      new maplibregl.Marker({ element: pin, anchor: "bottom" }).setLngLat(pointLngLat).addTo(map);

      // Ставит метку на видное место. На широком экране центр задан в админке
      // (карточка слева, метка правее). На узком карточка закрывает верх карты,
      // поэтому метку ставим в середину свободной полосы под карточкой.
      const placePoint = () => {
        map.resize();

        if (window.matchMedia("(min-width: 768px)").matches) {
          map.jumpTo({ center: desktopLngLat, zoom: mapZoom });
          return;
        }

        const width = container.clientWidth;
        const height = container.clientHeight;
        const host = container.parentElement;
        const card = host?.querySelector<HTMLElement>("[data-map-avoid]");
        let cardBottom = 0;

        if (card) {
          // offsetTop/offsetHeight не зависят от анимации появления карточки.
          let top = 0;
          let el: HTMLElement | null = card;
          while (el && el !== host) {
            top += el.offsetTop;
            el = el.offsetParent as HTMLElement | null;
          }
          cardBottom = top + card.offsetHeight;
        }

        // Остриё метки чуть ниже середины полосы: сама метка рисуется вверх от него.
        const targetY = cardBottom < height ? (cardBottom + height) / 2 + 20 : height / 2;

        map.jumpTo({ center: pointLngLat, zoom: mapZoom });
        map.jumpTo({ center: map.unproject([width / 2, height - targetY]), zoom: mapZoom });
      };

      placePoint();

      // Высота секции зависит от текста карточки и поворота экрана.
      let lastSize = `${container.clientWidth}x${container.clientHeight}`;
      const resizeObserver =
        typeof ResizeObserver !== "undefined"
          ? new ResizeObserver(() => {
              const size = `${container.clientWidth}x${container.clientHeight}`;
              if (size !== lastSize) {
                lastSize = size;
                placePoint();
              }
            })
          : null;
      resizeObserver?.observe(container);

      cleanup = () => {
        resizeObserver?.disconnect();
        map.remove();
      };
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [point, desktopCenter, zoom, label]);

  return <div aria-label={label} className="contacts-map !absolute inset-0 z-0 bg-[#f1f1f1]" ref={containerRef} role="img" />;
}
