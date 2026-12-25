'use strict';

// Демонстрационные данные дома: 9 этажей по 8 окон (72 квартиры).
// Генерация детерминированная (фиксированный seed), чтобы данные
// не менялись между перезагрузками страницы.
(function () {
  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rand = mulberry32(20261224);
  const FLOORS = 9;
  const COLS = 8;
  const apartments = [];

  for (let floor = 1; floor <= FLOORS; floor++) {
    for (let col = 1; col <= COLS; col++) {
      const r = rand();
      const rooms = r < 0.4 ? 1 : r < 0.75 ? 2 : 3;
      const baseArea = rooms === 1 ? 34 : rooms === 2 ? 52 : 74;
      const area = Math.round((baseArea + rand() * 12) * 10) / 10;
      const status = rand() < 0.62 ? 'free' : 'sold';

      apartments.push({
        id: 'f' + floor + '-c' + col,
        number: (floor - 1) * COLS + col,
        floor: floor,
        col: col,
        rooms: rooms,
        area: area,
        status: status
      });
    }
  }

  window.OGNI_DATA = { floors: FLOORS, cols: COLS, apartments: apartments };
})();
