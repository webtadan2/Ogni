'use strict';

(function () {
  const DATA = window.OGNI_DATA;
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ANIM = !reduceMotion;
  const fmt = new Intl.NumberFormat('ru-RU');

  // Общие функции для связи разделов
  let setRoomsFilter = function () {};
  let onPinChange = null;
  let progressScrollUpdate = null;
  let yardScrollUpdate = null;

  // API межраздельной навигации: используется 3D-сценой и каталогом
  window.OGNI_APP = {
    showPlan: function () {},
    requestApt: function () {},
    focusApt: function (id) {
      const st = window.OGNI_HERO.getState();
      if (st.pinnedId !== id) window.OGNI_HERO.togglePin(id);
      document.getElementById('hero').scrollIntoView();
    }
  };

  function el(name, attrs, parent) {
    const node = document.createElementNS(NS, name);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    if (parent) parent.appendChild(node);
    return node;
  }

  function svgText(parent, x, y, str, cls, anchor) {
    const t = el('text', { x: x, y: y, class: cls || '', 'text-anchor': anchor || 'start' }, parent);
    t.textContent = str;
    return t;
  }

  function seededRand(seed) {
    let s = seed;
    return function () {
      s |= 0;
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ================================================================
     Первый экран: вечерний двор + дом с окнами-квартирами
     ================================================================ */

  function initHero() {
    const svg = document.getElementById('house');
    const card = document.getElementById('card');
    const cardTitle = document.getElementById('card-title');
    const cardFloor = document.getElementById('card-floor');
    const cardRooms = document.getElementById('card-rooms');
    const cardArea = document.getElementById('card-area');
    const cardStatus = document.getElementById('card-status');
    const cardHint = document.getElementById('card-hint');
    const cardClose = document.getElementById('card-close');
    const filterButtons = Array.from(document.querySelectorAll('.filter__btn'));

    const FLOORS = DATA.floors;
    const COLS = DATA.cols;
    const WIN_W = 40;
    const WIN_H = 54;
    const GAP_X = 18;
    const GAP_Y = 24;
    const FACADE_X = 12;
    const FACADE_Y = 30;
    const PAD_X = 36;
    const PAD_TOP = 44;
    const FACADE_W = PAD_X * 2 + COLS * WIN_W + (COLS - 1) * GAP_X;
    const FACADE_H = 822;
    const HOUSE_W = FACADE_W + FACADE_X * 2;
    const SCENE_W = 900;
    const SCENE_H = 900;
    const HOUSE_DX = (SCENE_W - HOUSE_W) / 2;
    const GROUND_Y = FACADE_Y + FACADE_H;

    const byId = new Map();
    const elements = new Map();
    DATA.apartments.forEach(function (apt) { byId.set(apt.id, apt); });

    let roomsFilter = 'all';
    let pinnedId = null;
    let hoverId = null;
    const stateListeners = [];

    function roomsWord(n) {
      return n === 1 ? 'комната' : n < 5 ? 'комнаты' : 'комнат';
    }

    function aptLabel(apt) {
      return 'Квартира №' + apt.number + ', этаж ' + apt.floor + ', ' +
        apt.rooms + ' ' + roomsWord(apt.rooms) + ', ' + apt.area + ' м², ' +
        (apt.status === 'free' ? 'свободна' : 'продана');
    }

    function matches(apt) {
      return roomsFilter === 'all' || apt.rooms === roomsFilter;
    }

    /* ---------- Вечерний двор вокруг дома ---------- */

    function buildScene() {
      svg.setAttribute('viewBox', '0 0 ' + SCENE_W + ' ' + SCENE_H);
      const rand = seededRand(77);

      const defs = el('defs', {}, svg);
      const glowFilter = el('filter', {
        id: 'win-glow-blur', x: '-80%', y: '-80%', width: '260%', height: '260%'
      }, defs);
      el('feGaussianBlur', { stdDeviation: '7' }, glowFilter);

      // Слои для параллакса: звёзды и дальние дома двигаются отдельно
      const layerStars = el('g', {}, svg);
      const layerFar = el('g', {}, svg);

      // Редкие звёзды
      for (let i = 0; i < 34; i++) {
        el('circle', {
          cx: Math.round(rand() * SCENE_W),
          cy: Math.round(8 + rand() * 320),
          r: (0.8 + rand()).toFixed(2),
          fill: '#ECF0EF',
          opacity: (0.3 + rand() * 0.55).toFixed(2)
        }, layerStars);
      }

      // Силуэты соседних домов с редкими тёплыми окнами
      function neighbor(x, y, w, h, cols, rows) {
        el('rect', { x: x, y: y, width: w, height: h, fill: '#182320' }, layerFar);
        const nw = 10;
        const nh = 14;
        const stepX = (w - 24) / cols;
        const stepY = (h - 30) / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (rand() < 0.22) {
              el('rect', {
                x: x + 14 + c * stepX, y: y + 18 + r * stepY,
                width: nw, height: nh, fill: '#CFB17E',
                opacity: (0.12 + rand() * 0.2).toFixed(2)
              }, layerFar);
            }
          }
        }
      }
      neighbor(-20, 430, 180, GROUND_Y - 430 + 8, 4, 8);
      neighbor(752, 330, 170, GROUND_Y - 330 + 8, 4, 10);

      // Земля двора
      el('rect', { x: 0, y: GROUND_Y + 6, width: SCENE_W, height: SCENE_H - GROUND_Y - 6, fill: '#182320' }, svg);

      return { stars: layerStars, far: layerFar };
    }

    function buildTree(parent, x, h, conifer) {
      const baseY = GROUND_Y + 10;
      el('rect', { x: x - 3, y: baseY - h * 0.28, width: 6, height: h * 0.28, fill: '#161F1D' }, parent);
      if (conifer) {
        for (let i = 0; i < 3; i++) {
          const w = h * (0.55 - i * 0.13);
          const ty = baseY - h * 0.28 - i * h * 0.24;
          el('path', {
            d: 'M' + (x - w / 2) + ' ' + ty + ' L' + x + ' ' + (ty - h * 0.38) + ' L' + (x + w / 2) + ' ' + ty + ' Z',
            fill: '#161F1D'
          }, parent);
        }
      } else {
        el('circle', { cx: x, cy: baseY - h * 0.62, r: h * 0.34, fill: '#161F1D' }, parent);
        el('circle', { cx: x - h * 0.2, cy: baseY - h * 0.45, r: h * 0.22, fill: '#161F1D' }, parent);
        el('circle', { cx: x + h * 0.2, cy: baseY - h * 0.48, r: h * 0.2, fill: '#161F1D' }, parent);
      }
    }

    function buildLamp(parent, x) {
      const headY = 700;
      const g = el('g', { class: 'lamp' }, parent);
      el('path', {
        d: 'M' + (x - 30) + ' ' + (GROUND_Y + 8) + ' L' + x + ' ' + headY + ' L' + (x + 30) + ' ' + (GROUND_Y + 8) + ' Z',
        fill: '#CFB17E', opacity: 0.06
      }, g);
      el('rect', { x: x - 2, y: headY, width: 4, height: GROUND_Y + 8 - headY, fill: '#415E57' }, g);
      el('circle', { class: 'lamp-halo', cx: x, cy: headY - 6, r: 42, fill: '#CFB17E', filter: 'url(#win-glow-blur)' }, g);
      el('circle', { cx: x, cy: headY - 6, r: 24, fill: '#CFB17E', opacity: 0.3, filter: 'url(#win-glow-blur)' }, g);
      el('circle', { cx: x, cy: headY - 6, r: 6, fill: '#CFB17E' }, g);
      // Прозрачная зона наведения: столб слишком узкий для курсора
      el('rect', { x: x - 22, y: headY - 34, width: 44, height: GROUND_Y + 8 - headY + 34, fill: 'transparent' }, g);
      g.addEventListener('pointerenter', function () { g.classList.add('is-hover'); });
      g.addEventListener('pointerleave', function () { g.classList.remove('is-hover'); });
    }

    /* ---------- Дом ---------- */

    function buildHouse() {
      const house = el('g', { transform: 'translate(' + HOUSE_DX + ' 0)' }, svg);

      el('rect', { x: 4, y: 14, width: HOUSE_W - 8, height: 20, rx: 4, fill: '#415E57' }, house);
      el('rect', { x: FACADE_X, y: FACADE_Y, width: FACADE_W, height: FACADE_H, fill: '#263733' }, house);
      el('rect', { x: 0, y: GROUND_Y, width: HOUSE_W, height: 8, rx: 4, fill: '#415E57' }, house);

      // Входная группа с тёплой лампой
      const doorW = 64;
      const doorH = 74;
      const doorX = HOUSE_W / 2 - doorW / 2;
      const doorY = GROUND_Y - doorH;
      el('rect', { x: doorX - 8, y: doorY - 10, width: doorW + 16, height: doorH + 10, rx: 4, fill: '#415E57' }, house);
      el('rect', { x: doorX, y: doorY, width: doorW, height: doorH, rx: 2, fill: '#161F1D' }, house);
      el('line', { x1: HOUSE_W / 2, y1: doorY + 6, x2: HOUSE_W / 2, y2: doorY + doorH, stroke: '#415E57', 'stroke-width': 2 }, house);
      el('circle', { cx: HOUSE_W / 2, cy: doorY - 18, r: 9, fill: '#CFB17E', opacity: 0.35, filter: 'url(#win-glow-blur)' }, house);
      el('circle', { cx: HOUSE_W / 2, cy: doorY - 18, r: 4, fill: '#CFB17E' }, house);

      DATA.apartments.forEach(function (apt) {
        const row = FLOORS - apt.floor;
        const x = FACADE_X + PAD_X + (apt.col - 1) * (WIN_W + GAP_X);
        const y = FACADE_Y + PAD_TOP + row * (WIN_H + GAP_Y);

        const g = el('g', {
          class: 'window ' + (apt.status === 'free' ? 'is-free' : 'is-sold'),
          tabindex: 0,
          role: 'button',
          'aria-label': aptLabel(apt),
          'aria-pressed': 'false',
          'data-id': apt.id
        }, house);

        el('rect', {
          class: 'win-glow', x: x - 3, y: y - 3,
          width: WIN_W + 6, height: WIN_H + 6, rx: 4,
          filter: 'url(#win-glow-blur)'
        }, g);
        el('rect', { class: 'win-pane', x: x, y: y, width: WIN_W, height: WIN_H, rx: 2 }, g);
        el('line', { class: 'win-frame', x1: x + WIN_W / 2, y1: y, x2: x + WIN_W / 2, y2: y + WIN_H }, g);
        el('line', { class: 'win-frame', x1: x, y1: y + WIN_H * 0.42, x2: x + WIN_W, y2: y + WIN_H * 0.42 }, g);

        elements.set(apt.id, g);

        g.addEventListener('pointerenter', function () { hoverId = apt.id; updateCard(); });
        g.addEventListener('pointerleave', function () { hoverId = null; updateCard(); });
        g.addEventListener('focus', function () { hoverId = apt.id; updateCard(); });
        g.addEventListener('blur', function () { hoverId = null; updateCard(); });
        g.addEventListener('click', function () { togglePin(apt.id); });
        g.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            togglePin(apt.id);
          }
        });
      });

      // Деревья и фонари переднего плана — отдельные слои параллакса
      const trees = el('g', {}, svg);
      const lamps = el('g', {}, svg);
      buildTree(trees, 95, 95, true);
      buildTree(trees, 215, 130, false);
      buildTree(trees, 700, 120, true);
      buildTree(trees, 838, 100, false);
      buildLamp(lamps, 150);
      buildLamp(lamps, 762);
      return { trees: trees, lamps: lamps };
    }

    /* ---------- Зажигание окон при загрузке (один раз) ---------- */

    function lightUp() {
      const free = DATA.apartments.filter(function (apt) { return apt.status === 'free'; });

      if (reduceMotion) {
        free.forEach(function (apt) { elements.get(apt.id).classList.add('is-lit'); });
        return;
      }

      const order = free.slice();
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }
      order.forEach(function (apt, i) {
        window.setTimeout(function () {
          elements.get(apt.id).classList.add('is-lit');
        }, 250 + i * 45 + Math.random() * 140);
      });
    }

    /* ---------- Карточка ---------- */

    let hideTimer = null;

    function renderCard(apt) {
      if (!apt) {
        card.classList.remove('is-active', 'is-pinned');
        return;
      }
      card.classList.add('is-active');
      card.classList.toggle('is-pinned', pinnedId === apt.id);

      cardTitle.textContent = 'Квартира №' + apt.number;
      cardFloor.textContent = apt.floor + ' из ' + FLOORS;
      cardRooms.textContent = apt.rooms;
      cardArea.textContent = apt.area + ' м²';
      cardStatus.textContent = apt.status === 'free' ? 'Свободна — можно бронировать' : 'Продана';
      cardStatus.className = 'card__status ' +
        (apt.status === 'free' ? 'card__status--free' : 'card__status--sold');
      cardHint.textContent = pinnedId === apt.id
        ? 'Карточка закреплена. Нажмите на окно ещё раз или Esc, чтобы открепить.'
        : 'Нажмите на окно, чтобы закрепить карточку';
    }

    function updateCard() {
      const apt = byId.get(pinnedId || hoverId);

      if (apt) {
        if (hideTimer) {
          window.clearTimeout(hideTimer);
          hideTimer = null;
        }
        renderCard(apt);
      } else if (!hideTimer) {
        // Задержка перед скрытием: курсор может перейти на соседнее окно
        hideTimer = window.setTimeout(function () {
          hideTimer = null;
          renderCard(byId.get(pinnedId || hoverId) || null);
        }, 150);
      }

      if (onPinChange) onPinChange(byId.get(pinnedId) || null);
      stateListeners.forEach(function (cb) { cb(); });
    }

    // API для 3D-сцены (scene.js): те же карточка, фильтр и закрепление
    window.OGNI_HERO = {
      apartments: DATA.apartments,
      hover: function (id) { hoverId = id; updateCard(); },
      togglePin: togglePin,
      getState: function () {
        return { roomsFilter: roomsFilter, pinnedId: pinnedId, hoverId: hoverId };
      },
      onStateChange: function (cb) { stateListeners.push(cb); }
    };

    function togglePin(id) {
      pinnedId = pinnedId === id ? null : id;
      elements.forEach(function (g, gId) {
        g.classList.toggle('is-pinned', pinnedId === gId);
        g.setAttribute('aria-pressed', pinnedId === gId ? 'true' : 'false');
      });
      updateCard();
    }

    function clearPin() {
      pinnedId = null;
      elements.forEach(function (g) {
        g.classList.remove('is-pinned');
        g.setAttribute('aria-pressed', 'false');
      });
      updateCard();
    }

    /* ---------- Фильтр ---------- */

    function applyFilter() {
      DATA.apartments.forEach(function (apt) {
        elements.get(apt.id).classList.toggle('is-dim', !matches(apt));
      });
      const pinned = byId.get(pinnedId);
      if (pinned && !matches(pinned)) clearPin();
      updateCard();
    }

    setRoomsFilter = function (value) {
      roomsFilter = value;
      filterButtons.forEach(function (b) {
        const active = (b.dataset.rooms === 'all' ? 'all' : Number(b.dataset.rooms)) === value;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      applyFilter();
    };

    filterButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        setRoomsFilter(btn.dataset.rooms === 'all' ? 'all' : Number(btn.dataset.rooms));
      });
    });

    cardClose.addEventListener('click', function () {
      hoverId = null;
      clearPin();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        hoverId = null;
        clearPin();
      }
    });

    // На мобильном карточка не должна перекрывать другие разделы
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        card.classList.toggle('is-away', !entries[0].isIntersecting);
      }, { threshold: 0.05 }).observe(document.getElementById('hero'));
    }

    /* ---------- Параллакс: прокрутка + мышь, только transform ---------- */

    function initParallax(back, front) {
      const hero = document.getElementById('hero');
      const layers = [
        { g: back.stars, sy: 0.32, mx: 6, my: 4, cap: -Infinity },
        { g: back.far, sy: 0.18, mx: 10, my: 6, cap: -Infinity },
        // Передний план чуть «обгоняет» прокрутку, но с ограничением,
        // чтобы деревья и фонари не отрывались от земли
        { g: front.trees, sy: -0.1, mx: -13, my: -7, cap: -34 },
        { g: front.lamps, sy: -0.16, mx: -18, my: -9, cap: -48 }
      ];
      layers.forEach(function (l) { l.cx = 0; l.cy = 0; });

      let nx = 0;
      let ny = 0;
      let visible = true;
      const finePointer = window.matchMedia('(pointer: fine)').matches;

      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
      }, { threshold: 0 }).observe(hero);

      if (finePointer) {
        hero.addEventListener('pointermove', function (event) {
          if (window.innerWidth <= 900) return;
          nx = (event.clientX / window.innerWidth - 0.5) * 2;
          ny = (event.clientY / window.innerHeight - 0.5) * 2;
        });
      }

      function frame() {
        // 3D-сцена заменила SVG — параллакс больше не нужен
        if (window.OGNI_3D_ACTIVE) return;
        if (visible) {
          const factor = window.innerWidth <= 900 ? 0.4 : 1;
          const scroll = Math.min(window.scrollY, hero.offsetHeight);
          layers.forEach(function (l) {
            const tx = l.mx * nx * factor;
            const ty = Math.max(l.cap, scroll * l.sy * factor + l.my * ny * factor);
            l.cx += (tx - l.cx) * 0.09;
            l.cy += (ty - l.cy) * 0.09;
            l.g.setAttribute('transform', 'translate(' + l.cx.toFixed(2) + ' ' + l.cy.toFixed(2) + ')');
          });
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    /* ---------- Заголовок построчно, затем текст и фильтр ---------- */

    function animateIntro() {
      const h1 = document.querySelector('.hero__title');
      const original = h1.textContent.trim();
      const words = original.split(' ');
      h1.setAttribute('aria-label', original);
      h1.textContent = '';
      h1.classList.add('h1-anim');

      const wrap = document.createElement('span');
      wrap.setAttribute('aria-hidden', 'true');
      const masks = [];
      words.forEach(function (word, i) {
        const mask = document.createElement('span');
        mask.className = 'wmask';
        const inner = document.createElement('span');
        inner.className = 'winner';
        inner.textContent = word;
        mask.appendChild(inner);
        wrap.appendChild(mask);
        if (i < words.length - 1) wrap.appendChild(document.createTextNode(' '));
        masks.push({ mask: mask, inner: inner });
      });
      h1.appendChild(wrap);

      const followers = ['.hero__lede', '.filter', '.legend']
        .map(function (sel) { return document.querySelector(sel); })
        .filter(Boolean);
      followers.forEach(function (node) { node.classList.add('hero-fade'); });

      let started = false;
      function start() {
        if (started) return;
        started = true;
        // Группируем слова в строки по фактическим переносам
        let line = -1;
        let lastTop = null;
        let wordInLine = 0;
        masks.forEach(function (m) {
          const top = m.mask.offsetTop;
          if (top !== lastTop) { line++; lastTop = top; wordInLine = 0; }
          m.inner.style.transitionDelay = (line * 140 + wordInLine * 30) + 'ms';
          wordInLine++;
        });
        const base = line * 140 + 500;
        followers.forEach(function (node, i) {
          node.style.transitionDelay = (base + i * 130) + 'ms';
        });
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            h1.classList.add('is-in');
            followers.forEach(function (node) { node.classList.add('is-in'); });
          });
        });
      }

      // Ждём шрифты, чтобы строки размечались по финальной ширине, но не дольше 700 мс
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(start);
        window.setTimeout(start, 700);
      } else {
        start();
      }
    }

    const backLayers = buildScene();
    const frontLayers = buildHouse();
    lightUp();
    if (ANIM) {
      initParallax(backLayers, frontLayers);
      animateIntro();
    }
  }

  /* ================================================================
     Планировки
     ================================================================ */

  function initPlans() {
    const svg = document.getElementById('plan-svg');
    const panel = document.getElementById('plan-panel');
    const summary = document.getElementById('plan-summary');
    const desc = document.getElementById('plan-desc');
    const showBtn = document.getElementById('plan-show-windows');
    const tabs = Array.from(document.querySelectorAll('.tabs__tab'));

    // Примитивы мебели
    function R(x, y, w, h, rx) { return { t: 'rect', x: x, y: y, w: w, h: h, rx: rx || 0 }; }
    function C(cx, cy, r) { return { t: 'circle', cx: cx, cy: cy, r: r }; }
    function L(x1, y1, x2, y2) { return { t: 'line', x1: x1, y1: y1, x2: x2, y2: y2 }; }

    function bed(x, y, w, h) {
      return [R(x, y, w, h, 3), R(x + 5, y + 5, w - 10, h * 0.18, 2), L(x, y + h * 0.28, x + w, y + h * 0.28)];
    }
    function sofa(x, y, w, h) {
      return [R(x, y, w, h, 5), R(x, y, w, 10, 3), L(x + w / 2, y + 10, x + w / 2, y + h)];
    }
    function tableSet(x, y, w, h) {
      return [
        R(x, y, w, h, 3),
        R(x + w * 0.12, y - 14, w * 0.3, 10, 2), R(x + w * 0.58, y - 14, w * 0.3, 10, 2),
        R(x + w * 0.12, y + h + 4, w * 0.3, 10, 2), R(x + w * 0.58, y + h + 4, w * 0.3, 10, 2)
      ];
    }
    function counter(x, y, w, h) {
      return [R(x, y, w, h, 2), R(x + 6, y + 5, 26, h - 10, 2), C(x + w - 22, y + h / 2, 6), C(x + w - 44, y + h / 2, 6)];
    }
    function bath(x, y, w, h) { return [R(x, y, w, h, 9), R(x + 6, y + 6, w - 12, h - 12, 6)]; }
    function toilet(x, y) { return [R(x - 9, y - 16, 18, 8, 2), C(x, y, 9)]; }
    function sink(x, y) { return [C(x, y, 9), C(x, y, 4)]; }
    function wardrobe(x, y, w, h) { return [R(x, y, w, h, 1), L(x, y, x + w, y + h)]; }
    function desk(x, y, w, h) { return [R(x, y, w, h, 2), C(x + w / 2, y + h + 12, 8)]; }
    function chair(x, y) { return [R(x, y, 22, 22, 5)]; }
    function plant(x, y) { return [C(x, y, 11), C(x, y, 4)]; }

    // Двери: hx/hy — петля, c — направление закрытого полотна, o — открытого, r — ширина.
    // Все комнаты доступны из прихожей, санузел — тупик, мебель не пересекает дуги.
    const PLANS = {
      1: {
        title: '1-комнатная', total: 38.4, vb: [460, 360],
        desc: 'Просторная комната, кухня с обеденной зоной и совмещённый санузел.',
        rooms: [
          { x: 10, y: 10, w: 210, h: 150, name: 'Кухня', area: 9.6, lx: 155 },
          { x: 10, y: 160, w: 110, h: 190, name: 'Санузел', area: 4.2 },
          { x: 120, y: 160, w: 100, h: 190, name: 'Прихожая', area: 6.4 },
          { x: 220, y: 10, w: 230, h: 340, name: 'Комната', area: 18.2 }
        ],
        outer: [[10, 10, 450, 10], [450, 10, 450, 350], [10, 350, 150, 350], [190, 350, 450, 350], [10, 10, 10, 350]],
        walls: [[10, 160, 120, 160], [120, 160, 150, 160], [190, 160, 220, 160],
          [120, 160, 120, 200], [120, 240, 120, 350], [220, 10, 220, 180], [220, 220, 220, 350]],
        doors: [
          { hx: 150, hy: 350, c: [1, 0], o: [0, -1], r: 40 },
          { hx: 150, hy: 160, c: [1, 0], o: [0, -1], r: 40 },
          { hx: 120, hy: 200, c: [0, 1], o: [-1, 0], r: 40 },
          { hx: 220, hy: 180, c: [0, 1], o: [1, 0], r: 40 }
        ],
        windows: [[60, 10, 160, 10], [280, 10, 400, 10], [450, 100, 450, 260], [10, 210, 10, 250], [260, 350, 400, 350]],
        furn: [].concat(
          counter(16, 16, 130, 26), tableSet(50, 84, 90, 44),
          bath(18, 196, 44, 110), toilet(88, 320), sink(88, 180),
          wardrobe(126, 240, 88, 24),
          bed(350, 60, 90, 140), sofa(240, 268, 120, 44), wardrobe(352, 224, 88, 22)
        )
      },
      2: {
        title: '2-комнатная', total: 56.8, vb: [520, 380],
        desc: 'Две изолированные комнаты, отдельная кухня и остеклённая лоджия.',
        rooms: [
          { x: 10, y: 10, w: 160, h: 150, name: 'Кухня', area: 10.2, ly: 140 },
          { x: 170, y: 10, w: 100, h: 150, name: 'Санузел', area: 4.6 },
          { x: 10, y: 160, w: 260, h: 130, name: 'Прихожая', area: 7.2 },
          { x: 10, y: 290, w: 260, h: 80, name: 'Лоджия', area: 5.6, dash: true },
          { x: 270, y: 10, w: 240, h: 190, name: 'Комната', area: 16.4 },
          { x: 270, y: 200, w: 240, h: 170, name: 'Спальня', area: 12.8 }
        ],
        outer: [[10, 10, 510, 10], [510, 10, 510, 370], [10, 370, 510, 370], [10, 10, 10, 210], [10, 250, 10, 370]],
        walls: [[10, 160, 120, 160], [160, 160, 170, 160], [170, 160, 190, 160], [230, 160, 270, 160],
          [170, 10, 170, 160], [270, 10, 270, 162], [270, 198, 270, 230], [270, 270, 270, 370],
          [10, 290, 100, 290], [140, 290, 270, 290]],
        doors: [
          { hx: 10, hy: 210, c: [0, 1], o: [1, 0], r: 40 },
          { hx: 120, hy: 160, c: [1, 0], o: [0, -1], r: 40 },
          { hx: 190, hy: 160, c: [1, 0], o: [0, -1], r: 40 },
          { hx: 270, hy: 162, c: [0, 1], o: [1, 0], r: 36 },
          { hx: 270, hy: 230, c: [0, 1], o: [1, 0], r: 40 },
          { hx: 100, hy: 290, c: [1, 0], o: [0, 1], r: 40 }
        ],
        windows: [[40, 10, 140, 10], [190, 10, 250, 10], [320, 10, 460, 10], [510, 60, 510, 160],
          [510, 240, 510, 340], [320, 370, 460, 370], [10, 310, 10, 360], [60, 370, 220, 370]],
        furn: [].concat(
          counter(16, 16, 120, 26), tableSet(30, 76, 80, 44),
          bath(176, 56, 70, 40), toilet(252, 132), sink(256, 76),
          wardrobe(150, 250, 100, 24),
          chair(190, 316), chair(225, 316), plant(250, 350),
          bed(392, 36, 100, 140), sofa(288, 120, 100, 44),
          bed(400, 230, 90, 130), desk(290, 310, 100, 32)
        )
      },
      3: {
        title: '3-комнатная', total: 79.5, vb: [560, 400],
        desc: 'Три изолированные комнаты: гостиная, спальня и детская. Кухня 12,4 м² и большая лоджия.',
        rooms: [
          { x: 10, y: 10, w: 160, h: 140, name: 'Кухня', area: 12.4, lx: 110, ly: 125 },
          { x: 170, y: 10, w: 160, h: 140, name: 'Санузел', area: 5.1 },
          { x: 10, y: 150, w: 320, h: 90, name: 'Прихожая', area: 9.6, lx: 60, ly: 195 },
          { x: 330, y: 10, w: 220, h: 230, name: 'Комната', area: 17.6 },
          { x: 10, y: 240, w: 160, h: 150, name: 'Детская', area: 11.8, lx: 110 },
          { x: 170, y: 240, w: 160, h: 150, name: 'Спальня', area: 14.2, ly: 330 },
          { x: 330, y: 240, w: 220, h: 150, name: 'Лоджия', area: 8.8, dash: true }
        ],
        outer: [[10, 10, 550, 10], [550, 10, 550, 390], [10, 390, 550, 390], [10, 10, 10, 170], [10, 210, 10, 390]],
        walls: [[10, 150, 60, 150], [100, 150, 170, 150], [170, 150, 220, 150], [260, 150, 330, 150],
          [170, 10, 170, 150], [330, 10, 330, 170], [330, 210, 330, 240],
          [10, 240, 60, 240], [100, 240, 170, 240], [170, 240, 220, 240], [260, 240, 330, 240],
          [330, 240, 400, 240], [440, 240, 550, 240], [170, 240, 170, 390], [330, 240, 330, 390]],
        doors: [
          { hx: 10, hy: 170, c: [0, 1], o: [1, 0], r: 40 },
          { hx: 60, hy: 150, c: [1, 0], o: [0, -1], r: 40 },
          { hx: 220, hy: 150, c: [1, 0], o: [0, -1], r: 40 },
          { hx: 330, hy: 170, c: [0, 1], o: [1, 0], r: 40 },
          { hx: 60, hy: 240, c: [1, 0], o: [0, 1], r: 40 },
          { hx: 220, hy: 240, c: [1, 0], o: [0, 1], r: 40 },
          { hx: 400, hy: 240, c: [1, 0], o: [0, 1], r: 40 }
        ],
        windows: [[40, 10, 140, 10], [200, 10, 300, 10], [380, 10, 520, 10], [550, 60, 550, 200],
          [10, 280, 10, 360], [40, 390, 140, 390], [200, 390, 300, 390], [550, 280, 550, 360], [380, 390, 520, 390]],
        furn: [].concat(
          counter(16, 16, 138, 26), tableSet(25, 52, 80, 40),
          bath(176, 60, 80, 36), toilet(300, 120), sink(300, 60),
          wardrobe(240, 156, 80, 22),
          sofa(350, 120, 120, 44),
          bed(100, 290, 60, 90), desk(20, 340, 70, 28),
          bed(250, 290, 70, 90), wardrobe(180, 350, 60, 22),
          chair(480, 300), chair(515, 300), plant(520, 350)
        )
      }
    };

    let current = 1;

    function renderPlan(n) {
      const plan = PLANS[n];
      svg.textContent = '';
      svg.setAttribute('viewBox', '0 0 ' + plan.vb[0] + ' ' + plan.vb[1]);
      svg.setAttribute('aria-label', plan.title + ' квартира, ' + plan.total + ' м², план с дверями и мебелью');

      const draws = [];
      const fades = [];

      plan.rooms.forEach(function (room) {
        el('rect', {
          class: 'plan-room-fill' + (room.dash ? ' plan-room-fill--loggia' : ''),
          x: room.x, y: room.y, width: room.w, height: room.h
        }, svg);
      });

      function wallSegment(s, cls) {
        const node = el('line', { class: cls, x1: s[0], y1: s[1], x2: s[2], y2: s[3] }, svg);
        draws.push({ node: node, len: Math.hypot(s[2] - s[0], s[3] - s[1]) });
      }
      plan.outer.forEach(function (s) { wallSegment(s, 'plan-outer-line'); });
      plan.walls.forEach(function (s) { wallSegment(s, 'plan-wall-line'); });

      // Окна на внешних стенах
      plan.windows.forEach(function (w) {
        fades.push(el('line', { class: 'plan-window', x1: w[0], y1: w[1], x2: w[2], y2: w[3] }, svg));
        fades.push(el('line', { class: 'plan-window-core', x1: w[0], y1: w[1], x2: w[2], y2: w[3] }, svg));
      });

      // Двери: полотно + дуга открывания, разрывы уже заложены в стенах
      plan.doors.forEach(function (d) {
        const lx = d.hx + d.o[0] * d.r;
        const ly = d.hy + d.o[1] * d.r;
        const ax = d.hx + d.c[0] * d.r;
        const ay = d.hy + d.c[1] * d.r;
        const sweep = (d.c[0] * d.o[1] - d.c[1] * d.o[0]) > 0 ? 1 : 0;
        fades.push(el('line', { class: 'plan-door', x1: d.hx, y1: d.hy, x2: lx, y2: ly }, svg));
        fades.push(el('path', {
          class: 'plan-door-arc',
          d: 'M' + ax + ' ' + ay + ' A' + d.r + ' ' + d.r + ' 0 0 ' + sweep + ' ' + lx + ' ' + ly
        }, svg));
      });

      plan.furn.forEach(function (s) {
        let node;
        if (s.t === 'rect') {
          node = el('rect', { class: 'plan-furn', x: s.x, y: s.y, width: s.w, height: s.h, rx: s.rx }, svg);
        } else if (s.t === 'circle') {
          node = el('circle', { class: 'plan-furn', cx: s.cx, cy: s.cy, r: s.r }, svg);
        } else {
          node = el('line', { class: 'plan-furn-line', x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 }, svg);
        }
        fades.push(node);
      });

      plan.rooms.forEach(function (room) {
        const tx = room.lx !== undefined ? room.lx : room.x + 10;
        const ty = room.ly !== undefined ? room.ly : room.y + 22;
        fades.push(svgText(svg, tx, ty, room.name, 'plan-name'));
        fades.push(svgText(svg, tx, ty + 16, String(room.area).replace('.', ',') + ' м²', 'plan-area'));
      });

      summary.textContent = plan.title + ' · ' + String(plan.total).replace('.', ',') + ' м²';
      desc.textContent = plan.desc;

      if (!ANIM) return;

      // Стены прорисовываются линиями, затем проявляются двери, окна, мебель и подписи
      draws.forEach(function (d) {
        d.node.style.strokeDasharray = String(d.len);
        d.node.style.strokeDashoffset = String(d.len);
      });
      fades.forEach(function (node) { node.style.opacity = '0'; });
      svg.getBoundingClientRect();

      requestAnimationFrame(function () {
        draws.forEach(function (d, i) {
          d.node.style.transition = 'stroke-dashoffset 0.7s ease ' + (i * 45) + 'ms';
          d.node.style.strokeDashoffset = '0';
        });
        const fadeDelay = 300 + draws.length * 30;
        fades.forEach(function (node) {
          node.style.transition = 'opacity 0.5s ease ' + fadeDelay + 'ms';
          node.style.opacity = '1';
        });
      });
    }

    function selectPlan(n, focusTab) {
      current = n;
      tabs.forEach(function (tab) {
        const active = Number(tab.dataset.rooms) === n;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
        if (active) {
          panel.setAttribute('aria-labelledby', tab.id);
          if (focusTab) tab.focus();
        }
      });
      renderPlan(n);
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () { selectPlan(Number(tab.dataset.rooms), false); });
      tab.addEventListener('keydown', function (event) {
        let next = null;
        if (event.key === 'ArrowRight') next = current === 3 ? 1 : current + 1;
        if (event.key === 'ArrowLeft') next = current === 1 ? 3 : current - 1;
        if (event.key === 'Home') next = 1;
        if (event.key === 'End') next = 3;
        if (next !== null) {
          event.preventDefault();
          selectPlan(next, true);
        }
      });
    });

    showBtn.addEventListener('click', function () {
      setRoomsFilter(current);
      document.getElementById('hero').scrollIntoView();
      const btn = document.querySelector('.filter__btn[data-rooms="' + current + '"]');
      if (btn) btn.focus({ preventScroll: true });
    });

    window.OGNI_APP.showPlan = function (rooms) {
      selectPlan(rooms, false);
      document.getElementById('plans').scrollIntoView();
    };

    selectPlan(1, false);

    // Первый показ раздела — перерисовать план, чтобы отрисовка стен была видна
    if (ANIM && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) {
          renderPlan(current);
          io.disconnect();
        }
      }, { threshold: 0.2 });
      io.observe(document.getElementById('plans'));
    }
  }

  /* ================================================================
     Двор и район
     ================================================================ */

  function initYard() {
    const svg = document.getElementById('yard-svg');
    const list = document.getElementById('yard-list');
    const detailTitle = document.getElementById('yard-detail-title');
    const detailText = document.getElementById('yard-detail-text');

    const POINTS = [
      { n: 1, x: 135, y: 245, name: 'Детская площадка',
        text: 'Резиновое покрытие, горка, качели и песочница. 30 метров от подъезда — площадку видно из окон кухни.' },
      { n: 2, x: 370, y: 336, name: 'Гостевая парковка',
        text: '24 места, два из них для маломобильных жильцов. Въезд с улицы Московской, до подъезда — 60 метров.' },
      { n: 3, x: 131, y: 96, name: 'Школа №15',
        text: '7 минут пешком без перехода через дорогу. Начальная школа и группа продлённого дня.' },
      { n: 4, x: 581, y: 345, name: 'Остановка «Московская»',
        text: '4 минуты пешком. Автобусы 12, 27 и 39 — до центра города за 15 минут.' }
    ];

    svg.setAttribute('viewBox', '0 0 640 480');
    el('rect', { x: 0, y: 0, width: 640, height: 480, rx: 16, fill: '#E3E8E7' }, svg);

    // Дороги
    el('rect', { x: 0, y: 384, width: 640, height: 46, fill: '#CDD6D4' }, svg);
    el('rect', { x: 520, y: 0, width: 46, height: 384, fill: '#CDD6D4' }, svg);
    el('line', { x1: 0, y1: 407, x2: 640, y2: 407, stroke: '#ECF0EF', 'stroke-width': 2, 'stroke-dasharray': '14 10' }, svg);
    el('line', { x1: 543, y1: 0, x2: 543, y2: 384, stroke: '#ECF0EF', 'stroke-width': 2, 'stroke-dasharray': '14 10' }, svg);

    // Школа
    el('rect', { x: 56, y: 52, width: 150, height: 88, rx: 4, fill: 'rgba(144, 111, 53, 0.85)' }, svg);
    for (let i = 0; i < 5; i++) {
      el('rect', { x: 68 + i * 27, y: 66, width: 14, height: 16, fill: '#ECF0EF', opacity: 0.7 }, svg);
      el('rect', { x: 68 + i * 27, y: 100, width: 14, height: 16, fill: '#ECF0EF', opacity: 0.7 }, svg);
    }

    // Площадка
    el('rect', { x: 70, y: 190, width: 130, height: 110, rx: 10, fill: 'rgba(207, 177, 126, 0.4)' }, svg);
    el('path', { d: 'M92 282 L116 240 L128 240 L128 282 Z', fill: 'rgba(31, 44, 41, 0.45)' }, svg);
    el('line', { x1: 150, y1: 284, x2: 158, y2: 246, stroke: 'rgba(31, 44, 41, 0.45)', 'stroke-width': 3 }, svg);
    el('line', { x1: 182, y1: 284, x2: 174, y2: 246, stroke: 'rgba(31, 44, 41, 0.45)', 'stroke-width': 3 }, svg);
    el('line', { x1: 154, y1: 246, x2: 178, y2: 246, stroke: 'rgba(31, 44, 41, 0.45)', 'stroke-width': 3 }, svg);
    el('line', { x1: 166, y1: 246, x2: 166, y2: 268, stroke: 'rgba(31, 44, 41, 0.45)', 'stroke-width': 2 }, svg);
    el('rect', { x: 160, y: 268, width: 12, height: 4, fill: 'rgba(31, 44, 41, 0.45)' }, svg);

    // Дом
    el('rect', { x: 255, y: 140, width: 180, height: 130, rx: 4, fill: '#1F2C29' }, svg);
    svgText(svg, 345, 128, 'ЖК «Огни»', 'plan-name', 'middle');
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 6; c++) {
        el('rect', {
          x: 268 + c * 27, y: 154 + r * 36, width: 12, height: 16,
          fill: '#CFB17E', opacity: (r + c) % 3 === 0 ? 0.9 : 0.25
        }, svg);
      }
    }
    el('rect', { x: 333, y: 250, width: 24, height: 20, fill: '#CFB17E', opacity: 0.9 }, svg);

    // Парковка
    el('rect', { x: 290, y: 308, width: 160, height: 56, rx: 6, fill: '#CDD6D4' }, svg);
    for (let i = 1; i < 6; i++) {
      el('line', { x1: 290 + i * 26.6, y1: 314, x2: 290 + i * 26.6, y2: 358, stroke: '#ECF0EF', 'stroke-width': 2 }, svg);
    }
    svgText(svg, 305, 342, 'P', 'plan-name');

    // Остановка
    el('rect', { x: 556, y: 330, width: 50, height: 24, rx: 3, fill: '#1F2C29' }, svg);
    el('rect', { x: 560, y: 334, width: 42, height: 8, fill: '#CFB17E', opacity: 0.7 }, svg);

    // Деревья
    [[480, 80, 22], [470, 152, 15], [232, 322, 17], [58, 338, 20], [600, 120, 18], [600, 220, 14], [230, 60, 16]]
      .forEach(function (t) {
        el('circle', { cx: t[0], cy: t[1], r: t[2], fill: 'rgba(31, 44, 41, 0.22)' }, svg);
        el('circle', { cx: t[0], cy: t[1], r: t[2] * 0.45, fill: 'rgba(31, 44, 41, 0.18)' }, svg);
      });

    // Пешеходные дорожки от подъезда. Прорисовка — через маску со
    // stroke-dashoffset, чтобы не трогать пунктирный dasharray самих дорожек
    const yardDefs = el('defs', {}, svg);
    const pathDraws = [];
    [[345, 270, 135, 245], [345, 270, 370, 308], [345, 270, 131, 140], [345, 270, 581, 354]]
      .forEach(function (p, i) {
        const line = el('line', {
          x1: p[0], y1: p[1], x2: p[2], y2: p[3],
          stroke: 'rgba(31, 44, 41, 0.35)', 'stroke-width': 2, 'stroke-dasharray': '5 6'
        }, svg);
        if (ANIM) {
          const len = Math.hypot(p[2] - p[0], p[3] - p[1]);
          const mask = el('mask', {
            id: 'yard-path-mask-' + i, maskUnits: 'userSpaceOnUse',
            x: 0, y: 0, width: 640, height: 480
          }, yardDefs);
          const maskLine = el('line', {
            x1: p[0], y1: p[1], x2: p[2], y2: p[3],
            stroke: '#FFFFFF', 'stroke-width': 8, 'stroke-linecap': 'round'
          }, mask);
          maskLine.style.strokeDasharray = String(len);
          maskLine.style.strokeDashoffset = String(len);
          line.setAttribute('mask', 'url(#yard-path-mask-' + i + ')');
          pathDraws.push({ line: maskLine, len: len });
        }
      });

    if (ANIM) svg.classList.add('yard-anim');

    let selected = null;
    const pointEls = [];
    const listBtns = [];

    function showDetail(p) {
      if (!p) {
        detailTitle.textContent = 'Выберите точку на схеме';
        detailText.textContent = 'Наведите курсор или нажмите на точку — расскажем, что там находится.';
        return;
      }
      detailTitle.textContent = p.n + '. ' + p.name;
      detailText.textContent = p.text;
    }

    function highlight(n) {
      pointEls.forEach(function (g, i) { g.classList.toggle('is-active', POINTS[i].n === n); });
      listBtns.forEach(function (b, i) { b.classList.toggle('is-active', POINTS[i].n === n); });
    }

    function selectPoint(n) {
      selected = n;
      highlight(n);
      showDetail(POINTS[n - 1]);
    }

    POINTS.forEach(function (p) {
      const g = el('g', {
        class: 'yard-point', tabindex: 0, role: 'button',
        'aria-label': p.name + '. ' + p.text
      }, svg);
      const title = el('title', {}, g);
      title.textContent = p.name;
      el('circle', { cx: p.x, cy: p.y, r: 15 }, g);
      svgText(g, p.x, p.y + 5, String(p.n), '', 'middle');

      g.addEventListener('pointerenter', function () { showDetail(p); });
      g.addEventListener('pointerleave', function () { showDetail(selected ? POINTS[selected - 1] : null); });
      g.addEventListener('focus', function () { showDetail(p); });
      g.addEventListener('blur', function () { showDetail(selected ? POINTS[selected - 1] : null); });
      g.addEventListener('click', function () { selectPoint(p.n); });
      g.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectPoint(p.n);
        }
      });
      pointEls.push(g);

      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'yard__point-btn';
      const num = document.createElement('span');
      num.className = 'yard__point-num';
      num.textContent = p.n;
      btn.appendChild(num);
      btn.appendChild(document.createTextNode(p.name));
      btn.addEventListener('click', function () { selectPoint(p.n); });
      btn.addEventListener('pointerenter', function () { showDetail(p); });
      btn.addEventListener('pointerleave', function () { showDetail(selected ? POINTS[selected - 1] : null); });
      btn.addEventListener('focus', function () { showDetail(p); });
      btn.addEventListener('blur', function () { showDetail(selected ? POINTS[selected - 1] : null); });
      li.appendChild(btn);
      list.appendChild(li);
      listBtns.push(btn);
    });

    // По мере прокрутки: сначала дорожки, затем точки по очереди
    if (ANIM) {
      const section = document.getElementById('yard');
      let done = false;
      yardScrollUpdate = function () {
        if (done) return;
        const rect = section.getBoundingClientRect();
        const vh = window.innerHeight;
        const p = Math.min(1, Math.max(0, (vh * 0.9 - rect.top) / (vh * 0.75)));
        const drawP = Math.min(1, p / 0.6);
        pathDraws.forEach(function (d) {
          d.line.style.strokeDashoffset = String(d.len * (1 - drawP));
        });
        pointEls.forEach(function (g, i) {
          g.classList.toggle('is-in', p >= 0.62 + i * 0.1);
        });
        if (p >= 1) done = true;
      };
    }
  }

  /* ================================================================
     Ход стройки
     ================================================================ */

  function initProgress() {
    const svg = document.getElementById('progress-svg');
    const range = document.getElementById('progress-range');
    const monthsBox = document.getElementById('progress-months');
    const status = document.getElementById('progress-status');
    const count = document.getElementById('progress-count');

    const MONTHS_SHORT = ['Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
    const MONTHS_FULL = ['Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
    const FLOOR_H = 46;
    const BASE_Y = 520;
    const rand = seededRand(41);

    svg.setAttribute('viewBox', '0 0 380 560');

    // Земля и фундамент
    el('rect', { x: 0, y: BASE_Y, width: 380, height: 10, rx: 4, fill: '#415E57' }, svg);
    el('rect', { x: 100, y: BASE_Y - 8, width: 220, height: 8, fill: '#415E57' }, svg);

    // Контур будущего дома
    el('rect', {
      x: 110, y: BASE_Y - 9 * FLOOR_H, width: 200, height: 9 * FLOOR_H,
      fill: 'none', stroke: 'rgba(236, 240, 239, 0.25)', 'stroke-width': 1.5, 'stroke-dasharray': '6 6'
    }, svg);

    const floors = [];
    for (let i = 1; i <= 9; i++) {
      const y = BASE_Y - i * FLOOR_H;
      const g = el('g', { class: 'progress-floor' }, svg);
      el('rect', { x: 110, y: y, width: 200, height: FLOOR_H, fill: '#263733', stroke: '#415E57', 'stroke-width': 1 }, g);
      for (let j = 0; j < 8; j++) {
        const lit = rand() < 0.4;
        el('rect', {
          x: 122 + j * 23, y: y + 13, width: 14, height: 20, rx: 1,
          fill: lit ? '#CFB17E' : '#161F1D', opacity: lit ? 0.85 : 1
        }, g);
      }
      if (i === 9) {
        el('rect', { x: 104, y: y - 8, width: 212, height: 8, rx: 3, fill: '#415E57' }, g);
      }
      floors.push(g);
    }

    // Башенный кран
    el('rect', { x: 338, y: 60, width: 8, height: BASE_Y - 60, fill: '#415E57' }, svg);
    el('rect', { x: 290, y: 56, width: 90, height: 6, fill: '#415E57' }, svg);
    el('rect', { x: 356, y: 62, width: 22, height: 14, fill: '#906F35' }, svg);
    const cable = el('line', { x1: 302, y1: 62, x2: 302, y2: 480, stroke: '#ECF0EF', 'stroke-width': 1.5, opacity: 0.5 }, svg);
    const hook = el('rect', { x: 297, y: 480, width: 10, height: 8, fill: '#CFB17E' }, svg);

    // Пока пользователь не выбрал месяц сам, этажи ведёт прокрутка
    let manual = false;
    let lastMonth = -1;

    const monthBtns = MONTHS_SHORT.map(function (m, i) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'progress__month';
      btn.textContent = m;
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', MONTHS_FULL[i] + ' 2026');
      btn.addEventListener('click', function () { manual = true; setMonth(i); });
      monthsBox.appendChild(btn);
      return btn;
    });

    function setMonth(i) {
      if (i === lastMonth) return;
      lastMonth = i;
      range.value = String(i);
      count.textContent = String(i);
      floors.forEach(function (g, idx) { g.classList.toggle('is-built', idx < i); });
      monthBtns.forEach(function (b, idx) {
        b.classList.toggle('is-active', idx === i);
        b.setAttribute('aria-pressed', idx === i ? 'true' : 'false');
      });

      const hookY = BASE_Y - i * FLOOR_H - 26;
      cable.setAttribute('y2', String(hookY));
      hook.setAttribute('y', String(hookY));

      let text;
      if (i === 0) text = 'котлован и фундаментная плита';
      else if (i === 9) text = 'каркас завершён, начинаем фасад и остекление';
      else text = 'монолитные работы, построено ' + i + ' из 9 этажей';
      status.textContent = MONTHS_FULL[i] + ' 2026 — ' + text;
      range.setAttribute('aria-valuetext', MONTHS_FULL[i] + ' 2026, построено ' + i + ' из 9 этажей');
    }

    range.addEventListener('input', function () { manual = true; setMonth(Number(range.value)); });

    if (ANIM) {
      setMonth(0);
      const section = document.getElementById('progress');
      progressScrollUpdate = function () {
        if (manual) return;
        const rect = section.getBoundingClientRect();
        const vh = window.innerHeight;
        const p = Math.min(1, Math.max(0, (vh * 0.85 - rect.top) / (vh * 0.7)));
        setMonth(Math.round(p * 9));
      };
    } else {
      setMonth(9);
    }
  }

  /* ================================================================
     Рассрочка
     ================================================================ */

  function initCalc() {
    const cost = document.getElementById('calc-cost');
    const down = document.getElementById('calc-down');
    const term = document.getElementById('calc-term');
    const costOut = document.getElementById('calc-cost-out');
    const downOut = document.getElementById('calc-down-out');
    const termOut = document.getElementById('calc-term-out');
    const monthly = document.getElementById('calc-monthly');
    const downSum = document.getElementById('calc-down-sum');
    const rest = document.getElementById('calc-rest');

    function update() {
      const c = Number(cost.value);
      const pct = Number(down.value);
      const months = Number(term.value);
      const first = Math.round(c * pct / 100);
      const remainder = c - first;
      const payment = Math.round(remainder / months);

      costOut.textContent = fmt.format(c) + ' BYN';
      downOut.textContent = pct + '% · ' + fmt.format(first) + ' BYN';
      termOut.textContent = months + ' мес';
      monthly.textContent = fmt.format(payment);
      downSum.textContent = fmt.format(first) + ' BYN';
      rest.textContent = fmt.format(remainder) + ' BYN';
    }

    [cost, down, term].forEach(function (input) { input.addEventListener('input', update); });
    update();
  }

  /* ================================================================
     Заявка
     ================================================================ */

  function initForm() {
    const form = document.getElementById('request-form');
    const success = document.getElementById('form-success');
    const successTitle = document.getElementById('form-success-title');
    const successText = document.getElementById('form-success-text');
    const resetBtn = document.getElementById('form-reset');
    const nameInput = document.getElementById('f-name');
    const phoneInput = document.getElementById('f-phone');
    const aptInput = document.getElementById('f-apt');
    const aptHint = document.getElementById('apt-hint');
    const HINT_DEFAULT = 'Подставится автоматически, если закрепить окно на доме';

    let submitted = false;

    // Маска +375 (XX) XXX-XX-XX: форматируем по цифрам при каждом вводе
    phoneInput.addEventListener('input', function () {
      let d = phoneInput.value.replace(/\D/g, '');
      if (d.indexOf('375') === 0) d = d.slice(3);
      else if (d.indexOf('8') === 0) d = d.slice(1);
      d = d.slice(0, 9);
      let out = '+375';
      if (d.length) out += ' (' + d.slice(0, 2);
      if (d.length >= 2) out += ')';
      if (d.length > 2) out += ' ' + d.slice(2, 5);
      if (d.length > 5) out += '-' + d.slice(5, 7);
      if (d.length > 7) out += '-' + d.slice(7, 9);
      phoneInput.value = out;
    });

    const validators = {
      'f-name': function (value) {
        return value.trim().length >= 2 ? '' : 'Введите имя — минимум 2 символа.';
      },
      'f-phone': function (value) {
        const digits = value.replace(/\D/g, '');
        return digits.length === 12
          ? '' : 'Введите 9 цифр после +375, например +375 (29) 000-00-00.';
      },
      'f-apt': function (value) {
        const n = Number(value);
        return value !== '' && Number.isInteger(n) && n >= 1 && n <= 72
          ? '' : 'Укажите номер квартиры от 1 до 72.';
      }
    };

    function validateField(input) {
      const message = validators[input.id](input.value);
      const error = document.getElementById(input.getAttribute('aria-describedby').split(' ').find(function (id) {
        return id.indexOf('err-') === 0;
      }));
      error.textContent = message;
      error.hidden = message === '';
      input.setAttribute('aria-invalid', message === '' ? 'false' : 'true');
      return message === '';
    }

    [nameInput, phoneInput, aptInput].forEach(function (input) {
      input.addEventListener('input', function () {
        if (submitted || input.getAttribute('aria-invalid') === 'true') validateField(input);
      });
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      submitted = true;
      const inputs = [nameInput, phoneInput, aptInput];
      let firstInvalid = null;
      inputs.forEach(function (input) {
        if (!validateField(input) && !firstInvalid) firstInvalid = input;
      });
      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      successTitle.textContent = 'Спасибо, ' + nameInput.value.trim() + '!';
      successText.textContent = 'Заявка на квартиру №' + aptInput.value + ' принята. ' +
        'Менеджер перезвонит на ' + phoneInput.value.trim() + ' и назначит просмотр.';
      form.hidden = true;
      success.hidden = false;
      resetBtn.focus();
    });

    resetBtn.addEventListener('click', function () {
      form.reset();
      submitted = false;
      [nameInput, phoneInput, aptInput].forEach(function (input) {
        input.setAttribute('aria-invalid', 'false');
        const err = document.getElementById('err-' + (input.id === 'f-apt' ? 'apt' : input.id.slice(2)));
        err.hidden = true;
        err.textContent = '';
      });
      aptHint.textContent = HINT_DEFAULT;
      success.hidden = true;
      form.hidden = false;
      nameInput.focus();
    });

    // Номер квартиры из закреплённого окна
    onPinChange = function (apt) {
      if (apt) {
        aptInput.value = String(apt.number);
        aptHint.textContent = 'Квартира №' + apt.number + ' · этаж ' + apt.floor + ' · ' +
          apt.rooms + ' комн. — из закреплённого окна' +
          (apt.status === 'sold' ? ' (продана — для демо)' : '');
        if (aptInput.getAttribute('aria-invalid') === 'true') validateField(aptInput);
      } else {
        aptHint.textContent = HINT_DEFAULT;
      }
    };

    window.OGNI_APP.requestApt = function (number) {
      const apt = DATA.apartments[number - 1];
      if (!apt) return;
      aptInput.value = String(apt.number);
      aptHint.textContent = 'Квартира №' + apt.number + ' · этаж ' + apt.floor + ' · ' + apt.rooms + ' комн.';
      document.getElementById('request').scrollIntoView();
      nameInput.focus({ preventScroll: true });
    };
  }

  /* ================================================================
     Счётчики, свет за курсором, наклон планировок
     ================================================================ */

  function initStats() {
    const nums = Array.from(document.querySelectorAll('.stats__num'));
    const free = DATA.apartments.filter(function (a) { return a.status === 'free'; });
    const freeEl = document.getElementById('stat-free');
    if (freeEl) freeEl.dataset.count = String(free.length);

    document.querySelectorAll('.filter__btn').forEach(function (btn) {
      const r = btn.dataset.rooms;
      const n = r === 'all' ? free.length : free.filter(function (a) { return a.rooms === Number(r); }).length;
      const count = document.createElement('span');
      count.className = 'filter__count';
      count.textContent = String(n);
      btn.appendChild(count);
    });

    const animate = ANIM && window.innerWidth > 900 && 'IntersectionObserver' in window;
    if (!animate) {
      nums.forEach(function (node) { node.textContent = node.dataset.count; });
      return;
    }
    nums.forEach(function (node) { node.textContent = '0'; });
    const io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      nums.forEach(function (node) {
        const target = Number(node.dataset.count);
        const t0 = performance.now();
        function tick(now) {
          const k = Math.min(1, (now - t0) / 900);
          node.textContent = String(Math.round(target * (1 - Math.pow(1 - k, 3))));
          if (k < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.4 });
    io.observe(document.getElementById('stats'));
  }

  function initCursorLight() {
    if (!ANIM || !window.matchMedia('(pointer: fine)').matches || window.innerWidth <= 900) return;
    document.querySelectorAll('.btn, .filter__btn').forEach(function (btn) {
      btn.classList.add('has-light');
      btn.addEventListener('pointermove', function (event) {
        const rect = btn.getBoundingClientRect();
        btn.style.setProperty('--mx', (event.clientX - rect.left) + 'px');
        btn.style.setProperty('--my', (event.clientY - rect.top) + 'px');
      });
    });
  }

  function initTilt() {
    if (!ANIM || !window.matchMedia('(pointer: fine)').matches || window.innerWidth <= 900) return;
    const sheet = document.getElementById('plan-panel');
    let tx = 0, ty = 0, cx = 0, cy = 0;
    let visible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
      }, { threshold: 0 }).observe(sheet);
    }
    sheet.addEventListener('pointermove', function (event) {
      const rect = sheet.getBoundingClientRect();
      tx = ((event.clientY - rect.top) / rect.height - 0.5) * -6;
      ty = ((event.clientX - rect.left) / rect.width - 0.5) * 8;
    });
    sheet.addEventListener('pointerleave', function () { tx = 0; ty = 0; });
    function loop() {
      requestAnimationFrame(loop);
      if (!visible) return;
      cx += (tx - cx) * 0.1;
      cy += (ty - cy) * 0.1;
      sheet.style.transform = 'perspective(900px) rotateX(' + cx.toFixed(2) + 'deg) rotateY(' + cy.toFixed(2) + 'deg)';
    }
    requestAnimationFrame(loop);
  }

  /* ================================================================
     Каталог квартир: фильтры, сортировка, избранное, сравнение
     ================================================================ */

  function initCatalog() {
    const list = document.getElementById('catalog-list');
    if (!list) return;
    const countEl = document.getElementById('catalog-count');
    const floorSel = document.getElementById('cat-floor');
    const roomsSel = document.getElementById('cat-rooms');
    const areaSel = document.getElementById('cat-area');
    const sortSel = document.getElementById('cat-sort');
    const favBtn = document.getElementById('cat-fav');
    const favCount = document.getElementById('cat-fav-count');
    const resetBtn = document.getElementById('cat-reset');
    const compareBox = document.getElementById('catalog-compare');
    const compareTable = document.getElementById('compare-table');
    const compareClose = document.getElementById('compare-close');

    // Демо-цена: 1850 BYN за м², округление до сотен
    const apts = DATA.apartments.map(function (a) {
      return Object.assign({ price: Math.round(a.area * 1850 / 100) * 100 }, a);
    });
    const byId = new Map();
    apts.forEach(function (a) { byId.set(a.id, a); });

    const favs = new Set();
    try {
      JSON.parse(localStorage.getItem('ogni-favs') || '[]').forEach(function (id) {
        if (byId.has(id)) favs.add(id);
      });
    } catch (e) { /* приватный режим — живём без сохранения */ }
    const compare = new Set();
    let onlyFav = false;
    let compareOpen = false;
    let noteTimer = null;

    function saveFavs() {
      try { localStorage.setItem('ogni-favs', JSON.stringify(Array.from(favs))); } catch (e) {}
    }

    function note(text) {
      countEl.textContent = text;
      if (noteTimer) window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(render, 2200);
    }

    function filtered() {
      const f = floorSel.value;
      const r = roomsSel.value;
      const a = areaSel.value;
      let rows = apts.filter(function (apt) {
        if (f !== 'all' && apt.floor !== Number(f)) return false;
        if (r !== 'all' && apt.rooms !== Number(r)) return false;
        if (a === 's' && apt.area >= 45) return false;
        if (a === 'm' && (apt.area < 45 || apt.area > 65)) return false;
        if (a === 'l' && apt.area <= 65) return false;
        if (onlyFav && !favs.has(apt.id)) return false;
        return true;
      });
      const s = sortSel.value;
      const dir = s.indexOf('-desc') !== -1 ? -1 : 1;
      const key = s.split('-')[0];
      rows.sort(function (x, y) {
        if (key === 'price') return (x.price - y.price) * dir;
        if (key === 'area') return (x.area - y.area) * dir;
        if (key === 'floor') return (x.floor - y.floor) * dir || x.number - y.number;
        return x.number - y.number;
      });
      return rows;
    }

    function rowHTML(apt) {
      const isFav = favs.has(apt.id);
      const isCmp = compare.has(apt.id);
      return '<article class="cat-row" data-id="' + apt.id + '">' +
        '<span class="cat-row__num">№' + apt.number + '</span>' +
        '<span class="cat-row__specs">' + apt.floor + ' этаж · ' + apt.rooms + ' комн. · ' +
          String(apt.area).replace('.', ',') + ' м²</span>' +
        '<span class="cat-row__price">' + fmt.format(apt.price) + ' BYN</span>' +
        '<span class="cat-row__status cat-row__status--' + apt.status + '">' +
          (apt.status === 'free' ? 'Свободна' : 'Продана') + '</span>' +
        '<span class="cat-row__actions">' +
          '<button class="cat-row__btn' + (isFav ? ' is-on' : '') + '" type="button" data-act="fav" aria-pressed="' + isFav + '" aria-label="Квартира ' + apt.number + ': избранное">♥</button>' +
          '<button class="cat-row__btn' + (isCmp ? ' is-on' : '') + '" type="button" data-act="cmp" aria-pressed="' + isCmp + '" aria-label="Квартира ' + apt.number + ': сравнение">⇄</button>' +
          '<button class="cat-row__btn cat-row__btn--view" type="button" data-act="view">Окно</button>' +
        '</span></article>';
    }

    function renderCompare() {
      const show = compareOpen && compare.size >= 2;
      compareBox.hidden = !show;
      if (!show) return;
      const items = Array.from(compare).map(function (id) { return byId.get(id); });
      let html = '<tr><th></th>' + items.map(function (a) {
        return '<th>№' + a.number + ' <button class="cat-row__btn" type="button" data-remove="' + a.id + '" aria-label="Убрать квартиру ' + a.number + ' из сравнения">×</button></th>';
      }).join('') + '</tr>';
      const rows = [
        ['Этаж', function (a) { return a.floor; }],
        ['Комнат', function (a) { return a.rooms; }],
        ['Площадь', function (a) { return String(a.area).replace('.', ',') + ' м²'; }],
        ['Цена', function (a) { return fmt.format(a.price) + ' BYN'; }],
        ['Статус', function (a) { return a.status === 'free' ? 'Свободна' : 'Продана'; }]
      ];
      rows.forEach(function (r) {
        html += '<tr><th>' + r[0] + '</th>' + items.map(function (a) { return '<td>' + r[1](a) + '</td>'; }).join('') + '</tr>';
      });
      compareTable.innerHTML = html;
    }

    function render() {
      const rows = filtered();
      countEl.textContent = 'Найдено: ' + rows.length + ' из ' + apts.length;
      list.innerHTML = rows.length
        ? rows.map(rowHTML).join('')
        : '<p class="catalog__empty">Ничего не найдено — сбросьте фильтры.</p>';
      favCount.textContent = String(favs.size);
      favBtn.classList.toggle('is-active', onlyFav);
      favBtn.setAttribute('aria-pressed', onlyFav ? 'true' : 'false');
      renderCompare();
    }

    list.addEventListener('click', function (event) {
      const btn = event.target.closest('button[data-act]');
      if (!btn) return;
      const id = btn.closest('.cat-row').dataset.id;
      const act = btn.dataset.act;
      if (act === 'fav') {
        if (favs.has(id)) favs.delete(id); else favs.add(id);
        saveFavs();
        render();
      } else if (act === 'cmp') {
        if (compare.has(id)) {
          compare.delete(id);
        } else if (compare.size >= 3) {
          note('Сравнивать можно не более трёх квартир');
          return;
        } else {
          compare.add(id);
          if (compare.size >= 2) compareOpen = true;
        }
        render();
      } else if (act === 'view') {
        window.OGNI_APP.focusApt(id);
      }
    });

    compareTable.addEventListener('click', function (event) {
      const btn = event.target.closest('button[data-remove]');
      if (!btn) return;
      compare.delete(btn.dataset.remove);
      if (compare.size < 2) compareOpen = false;
      render();
    });

    compareClose.addEventListener('click', function () {
      compareOpen = false;
      render();
    });

    [floorSel, roomsSel, areaSel, sortSel].forEach(function (sel) {
      sel.addEventListener('change', render);
    });

    favBtn.addEventListener('click', function () {
      onlyFav = !onlyFav;
      render();
    });

    resetBtn.addEventListener('click', function () {
      floorSel.value = 'all';
      roomsSel.value = 'all';
      areaSel.value = 'all';
      sortSel.value = 'num';
      onlyFav = false;
      render();
    });

    render();
  }

  /* ================================================================
     Мобильное меню
     ================================================================ */

  function initBurger() {
    const btn = document.getElementById('nav-toggle');
    const nav = document.getElementById('site-nav');
    if (!btn || !nav) return;

    function close() {
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Открыть меню');
      nav.classList.remove('is-open');
    }

    btn.addEventListener('click', function () {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', open ? 'false' : 'true');
      btn.setAttribute('aria-label', open ? 'Открыть меню' : 'Закрыть меню');
      nav.classList.toggle('is-open', !open);
    });

    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) close();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') close();
    });
  }

  /* ================================================================
     Появление заголовков разделов и общий scroll-тикер
     ================================================================ */

  function initReveals() {
    if (!ANIM || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.3, rootMargin: '0px 0px -5% 0px' });
    document.querySelectorAll('.section__eyebrow, .section__title').forEach(function (node) {
      node.classList.add('reveal');
      if (node.classList.contains('section__title')) node.style.transitionDelay = '120ms';
      io.observe(node);
    });
  }

  function initScrollAnims() {
    if (!ANIM) return;
    let ticking = false;
    function update() {
      ticking = false;
      if (progressScrollUpdate) progressScrollUpdate();
      if (yardScrollUpdate) yardScrollUpdate();
    }
    function schedule() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
  }

  initHero();
  initPlans();
  initCatalog();
  initYard();
  initProgress();
  initCalc();
  initForm();
  initStats();
  initCursorLight();
  initTilt();
  initBurger();
  initReveals();
  initScrollAnims();
})();
