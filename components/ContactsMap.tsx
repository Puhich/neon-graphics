"use client";

import { useEffect, useRef } from "react";

import "leaflet/dist/leaflet.css";

type ContactsMapProps = {
  /** Точка компании: [широта, долгота]. */
  point: [number, number];
  /** Центр карты на широком экране — сдвинут, чтобы метку не закрывала карточка. */
  desktopCenter: [number, number];
  zoom: number;
  label: string;
};

// Метка в цвете бренда. Свой SVG вместо стандартной картинки Leaflet:
// та подключается отдельными файлами и ломается при сборке.
const pinHtml = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50" viewBox="0 0 40 50" aria-hidden="true">
  <path d="M20 1.5C9.8 1.5 1.5 9.6 1.5 19.7c0 12.9 15.4 26.900 17.300 28.500a1.800 1.800 0 0 0 2.400 0c1.900-1.600 17.300-15.600 17.300-28.500C38.500 9.600 30.200 1.500 20 1.500Z" fill="#cc1a2c" stroke="#ffffff" stroke-width="3"/>
  <circle cx="20" cy="19.500" r="6.500" fill="#ffffff"/>
</svg>`;

/**
 * Карта проезда на OpenStreetMap. Раньше здесь стоял виджет Яндекс.Карт,
 * но Яндекс начал показывать в нём рекламную полосу. У OSM нет ни рекламы,
 * ни ключей, ни лимитов; маршрут люди строят по кнопкам «Мы на Яндекс
 * Картах» и «Мы в 2ГИС» в карточке контактов.
 */
export default function ContactsMap({ point, desktopCenter, zoom, label }: ContactsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const L = (await import("leaflet")).default;
      const container = containerRef.current;

      if (cancelled || !container) {
        return;
      }

      const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

      const map = L.map(container, {
        center: desktopCenter,
        zoom,
        zoomControl: false,
        // Колесо и палец должны прокручивать страницу, а не карту.
        scrollWheelZoom: false,
        dragging: canHover,
        attributionControl: false
      });

      // Кнопки масштаба только там, где есть мышь: на телефоне карту
      // масштабируют двумя пальцами, а кнопки залезали бы под карточку.
      if (canHover) {
        L.control.zoom({ position: "topright" }).addTo(map);
      }

      // Подпись слева: справа внизу висит кнопка звонка.
      L.control
        .attribution({ position: "bottomleft", prefix: false })
        .addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>')
        .addTo(map);

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);

      L.marker(point, {
        icon: L.divIcon({ html: pinHtml, className: "", iconSize: [40, 50], iconAnchor: [20, 49] }),
        keyboard: false,
        title: label
      }).addTo(map);

      // Ставит метку на видное место. На широком экране центр задан в админке
      // (карточка слева, метка правее). На узком карточка закрывает верх карты,
      // поэтому метку ставим в середину свободной полосы под карточкой.
      const placePoint = () => {
        map.invalidateSize({ animate: false });

        if (window.matchMedia("(min-width: 768px)").matches) {
          map.setView(desktopCenter, zoom, { animate: false });
          return;
        }

        const size = map.getSize();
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
        const targetY = cardBottom < size.y ? (cardBottom + size.y) / 2 + 20 : size.y / 2;
        const centerPx = map.project(point, zoom).subtract([0, targetY - size.y / 2]);
        map.setView(map.unproject(centerPx, zoom), zoom, { animate: false });
      };

      placePoint();

      // Высота секции зависит от текста карточки и поворота экрана.
      const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(placePoint) : null;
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

  // z-0 создаёт свой слой: внутренние слои Leaflet (z-index до 1000) не
  // вылезают поверх карточки контактов и затемнения.
  return <div aria-label={label} className="contacts-map absolute inset-0 z-0 bg-[#141412]" ref={containerRef} role="img" />;
}
