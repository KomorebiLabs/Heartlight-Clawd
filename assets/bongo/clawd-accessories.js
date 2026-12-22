/* Extra 3D isometric pixel head accessories for Bongo Clawd.
 * Clones upstream headphone geometry with curated palettes and rasterizes
 * 10 voxel-style 3D hats/decorations aligned exactly to #body-top's iso plane. */
(function (global) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const OX = 123;
  const OY = 39;

  // Isometric basis matching clawd-scene.svg #body-top corners:
  // (-37,-10.5)->(78,39), (-37,+10.5)->(94,26), (+37,+10.5)->(168,40), (+37,-10.5)->(152,53)
  function proj(x, y, z) {
    return [OX + x + y * 0.76, OY + x * 0.189 - y * 0.62 - z];
  }

  function scanPolygon(points) {
    const low = Math.floor(Math.min(...points.map((p) => p[1])));
    const high = Math.ceil(Math.max(...points.map((p) => p[1])));
    let d = '';
    for (let y = low; y < high; y += 1) {
      const xs = [];
      for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        const scan = y + 0.5;
        if ((a[1] <= scan && b[1] > scan) || (b[1] <= scan && a[1] > scan)) {
          xs.push(a[0] + ((scan - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x = Math.ceil(xs[i] - 0.5);
        const w = Math.ceil(xs[i + 1] - 0.5) - x;
        if (w > 0) d += `M${x} ${y}h${w}v1H${x}Z`;
      }
    }
    return d;
  }

  function pathEl(d, fill, opacity) {
    if (!d) return '';
    const op = opacity !== undefined ? ` opacity="${opacity}"` : '';
    return `<path fill="${fill}"${op} d="${d}"/>`;
  }

  // Render a flat contact shadow resting on #body-top (z = 0).
  function isoShadow(cx, cy, sx, sy, opacity = 0.62) {
    const x0 = cx - sx / 2;
    const x1 = cx + sx / 2;
    const y0 = cy - sy / 2;
    const y1 = cy + sy / 2;
    const pts = [proj(x0, y0, 0), proj(x1, y0, 0), proj(x1, y1, 0), proj(x0, y1, 0)];
    return pathEl(scanPolygon(pts), '#b26b4d', opacity);
  }

  // Render an axis-aligned 3D isometric box (visible faces: top, front -Y, right +X).
  function isoBox(cx, cy, z0, sx, sy, sz, { top, front, side }) {
    const x0 = cx - sx / 2;
    const x1 = cx + sx / 2;
    const y0 = cy - sy / 2;
    const y1 = cy + sy / 2;
    const z1 = z0 + sz;
    const p000 = proj(x0, y0, z0);
    const p100 = proj(x1, y0, z0);
    const p110 = proj(x1, y1, z0);
    const p001 = proj(x0, y0, z1);
    const p101 = proj(x1, y0, z1);
    const p111 = proj(x1, y1, z1);
    const p011 = proj(x0, y1, z1);
    let out = '';
    if (side) out += pathEl(scanPolygon([p100, p110, p111, p101]), side);
    if (front) out += pathEl(scanPolygon([p000, p100, p101, p001]), front);
    if (top) out += pathEl(scanPolygon([p001, p101, p111, p011]), top);
    return out;
  }

  // Render a tapered 3D frustum/pyramid layer for hats & cones.
  function isoFrustum(cx, cy, z0, sx0, sy0, sx1, sy1, sz, { top, front, side }, topShiftX = 0, topShiftY = 0) {
    const ax0 = cx - sx0 / 2;
    const ax1 = cx + sx0 / 2;
    const ay0 = cy - sy0 / 2;
    const ay1 = cy + sy0 / 2;
    const bx0 = cx + topShiftX - sx1 / 2;
    const bx1 = cx + topShiftX + sx1 / 2;
    const by0 = cy + topShiftY - sy1 / 2;
    const by1 = cy + topShiftY + sy1 / 2;
    const z1 = z0 + sz;
    const a00 = proj(ax0, ay0, z0);
    const a10 = proj(ax1, ay0, z0);
    const a11 = proj(ax1, ay1, z0);
    const b00 = proj(bx0, by0, z1);
    const b10 = proj(bx1, by0, z1);
    const b11 = proj(bx1, by1, z1);
    const b01 = proj(bx0, by1, z1);
    let out = '';
    if (side) out += pathEl(scanPolygon([a10, a11, b11, b10]), side);
    if (front) out += pathEl(scanPolygon([a00, a10, b10, b00]), front);
    if (top && sx1 > 0 && sy1 > 0) out += pathEl(scanPolygon([b00, b10, b11, b01]), top);
    return out;
  }

  const RECOLORED_HEADPHONES = {
    'razer-headphones': {
      base: 'headphones',
      line: '绿光就位，手速+10%！',
      map: {
        '#bce6f6': '#6ef258',
        '#95d3ed': '#44d62c',
        '#8dceeb': '#3a423d',
        '#82c5e6': '#2b312d',
        '#6aadc9': '#233826',
        '#609eb9': '#1d2d20',
        '#5598bd': '#1a1e1b',
        '#508cac': '#131714',
      },
    },
    'gold-headphones': {
      base: 'headphones',
      line: '暖金耳机，复古书房氛围~',
      map: {
        '#bce6f6': '#fff6dc',
        '#95d3ed': '#f7dc94',
        '#8dceeb': '#f0ca75',
        '#82c5e6': '#e3b65d',
        '#6aadc9': '#c99742',
        '#609eb9': '#b88635',
        '#5598bd': '#9e6f28',
        '#508cac': '#8a5e1e',
      },
    },
    'lavender-cat': {
      base: 'cat-headphones',
      line: '香芋猫耳，软乎乎哒~',
      map: {
        '#fff0f6': '#fff2fc',
        '#ffe3ee': '#eee0ff',
        '#f6c6db': '#dac0f8',
        '#f2bad0': '#ceb0f2',
        '#edabc7': '#bd9be8',
        '#d78dad': '#a37ed1',
        '#d18daf': '#9873c7',
        '#c981a3': '#8862b8',
        '#ba789b': '#7853a8',
        '#b86d94': '#6e4a9c',
      },
    },
    'mint-cat': {
      base: 'cat-headphones',
      line: '薄荷猫耳，清爽上线！',
      map: {
        '#fff0f6': '#f2fffb',
        '#ffe3ee': '#d5faee',
        '#f6c6db': '#a8edd9',
        '#f2bad0': '#96e5ce',
        '#edabc7': '#79d6bc',
        '#d78dad': '#5dbba1',
        '#d18daf': '#52b097',
        '#c981a3': '#449e86',
        '#ba789b': '#388c75',
        '#b86d94': '#30806a',
      },
    },
  };

  const VOXEL_HATS = {
    crown: {
      line: '本王亲自坐镇敲代码！',
      build() {
        const gold = { top: '#fff1a6', front: '#f5c542', side: '#c78d1c' };
        const rim = { top: '#ffe47a', front: '#e2a928', side: '#b07814' };
        const inner = { top: '#b83c4c', front: '#942838', side: '#731b28' };
        return [
          isoShadow(0, 0, 32, 13, 0.55),
          // Base band + velvet cushion
          isoBox(0, 0, 0, 28, 11, 4, rim),
          isoBox(0, 0, 4, 22, 8, 3, inner),
          // Back spikes
          isoBox(-9, 3.5, 4, 5, 3, 7, gold),
          isoBox(0, 3.5, 4, 6, 3, 9, gold),
          isoBox(9, 3.5, 4, 5, 3, 7, gold),
          // Front wall & 3 front spikes
          isoBox(0, -3.5, 4, 28, 3, 4, gold),
          isoBox(-10.5, -3.5, 8, 6, 3, 7, gold),
          isoBox(0, -3.5, 8, 7, 3, 10, gold),
          isoBox(10.5, -3.5, 8, 6, 3, 7, gold),
          // Crown pearls on tips
          isoBox(-10.5, -3.5, 15, 3, 3, 3, { top: '#fffdf2', front: '#ffe599', side: '#d9b24c' }),
          isoBox(0, -3.5, 18, 4, 3, 3, { top: '#fffdf2', front: '#ffe599', side: '#d9b24c' }),
          isoBox(10.5, -3.5, 15, 3, 3, 3, { top: '#fffdf2', front: '#ffe599', side: '#d9b24c' }),
          // Front jewels (ruby, sapphire, emerald)
          isoBox(-8, -5.2, 2.2, 3, 1.4, 3, { top: '#9ee8ff', front: '#4aa8e0', side: '#2d7db0' }),
          isoBox(0, -5.2, 2.2, 4, 1.4, 3.5, { top: '#ff9cab', front: '#e64258', side: '#b02438' }),
          isoBox(8, -5.2, 2.2, 3, 1.4, 3, { top: '#98f5a8', front: '#42c464', side: '#279445' }),
        ].join('');
      },
    },

    halo: {
      line: '今日零 Bug 圣光护体~',
      build() {
        const outer = { top: '#fffbe0', front: '#ffd966', side: '#d9a426' };
        const glow = { top: '#fff7cc', front: '#ffe680', side: '#e5b842' };
        return [
          isoShadow(0, 0, 26, 10, 0.28),
          // Floating ring composed of 4 crisp isometric bars at z = 17..20
          isoBox(0, 6, 17, 34, 4, 3.5, glow),
          isoBox(-15, 0, 17, 4, 12, 3.5, outer),
          isoBox(15, 0, 17, 4, 12, 3.5, outer),
          isoBox(0, -6, 17, 34, 4, 3.5, outer),
          // Tiny floating sparkles
          isoBox(-22, -2, 22, 2.5, 2, 2.5, { top: '#ffffff', front: '#fff4b8', side: '#f0ce65' }),
          isoBox(21, 3, 24, 2.5, 2, 2.5, { top: '#ffffff', front: '#fff4b8', side: '#f0ce65' }),
        ].join('');
      },
    },

    'grad-cap': {
      line: '论文与代码全拿下！',
      build() {
        const cap = { top: '#4b505c', front: '#323640', side: '#21242b' };
        const board = { top: '#575d6b', front: '#2c303a', side: '#1d2027' };
        const tassel = { top: '#ffe88a', front: '#f0bf3c', side: '#c28d19' };
        return [
          isoShadow(0, 0, 38, 15, 0.52),
          // Skull cap
          isoBox(0, 0, 0, 26, 11, 7, cap),
          // Wide flat mortarboard parallel to body-top
          isoBox(0, 0, 7, 48, 17, 3.2, board),
          // Center button
          isoBox(0, 0, 10.2, 4, 3, 2, tassel),
          // Tassel cord draped to the right edge and hanging down
          isoBox(11, -1, 10.2, 22, 2, 1.5, tassel),
          isoBox(23.5, -2.5, 2, 2.5, 2.5, 9, tassel),
          isoBox(23.5, -2.5, -3, 4.5, 3.5, 5, { top: '#fff0a8', front: '#f5c747', side: '#c28d19' }),
        ].join('');
      },
    },

    'wizard-hat': {
      line: '施展一次通过魔法！',
      build() {
        const hat = { top: '#5f52b0', front: '#43378c', side: '#2c2363' };
        const brim = { top: '#5347a1', front: '#382d78', side: '#241c54' };
        const band = { top: '#ffea8a', front: '#f0be3c', side: '#bf8c1c' };
        const star = { top: '#fffbe0', front: '#ffe470', side: '#d9a82b' };
        return [
          isoShadow(0, 0, 44, 17, 0.56),
          // Wide brim
          isoBox(0, 0, 0, 46, 17, 3, brim),
          // Gold ribbon band
          isoFrustum(0, 0, 3, 28, 12, 25, 11, 4, band),
          // Tall bent conical crown
          isoFrustum(0, 0, 7, 24, 10, 16, 8, 9, hat, -1, 0),
          isoFrustum(-1, 0, 16, 16, 8, 9, 5.5, 9, hat, -3, 0.5),
          isoFrustum(-4, 0.5, 25, 9, 5.5, 3, 3, 8, hat, -4, 0.5),
          // Tip curl
          isoBox(-8.5, 1, 30, 4, 3, 3.5, hat),
          // Golden star emblem on front
          isoBox(1, -5.6, 11, 4, 1.5, 4, star),
          isoBox(-6, -4.2, 18, 2.5, 1.5, 2.5, star),
        ].join('');
      },
    },

    'santa-hat': {
      line: '叮叮当，写完就放假~',
      build() {
        const fur = { top: '#ffffff', front: '#f3ede4', side: '#d6cdc0' };
        const red = { top: '#f25c5e', front: '#d4363b', side: '#9e1f24' };
        return [
          isoShadow(0, 0, 40, 15, 0.54),
          // Fluffy white fur cuff
          isoBox(0, 0, 0, 38, 14.5, 5.5, fur),
          // Taller red conical body curving cleanly to the right
          isoFrustum(0, 0, 5.5, 31, 12, 22, 9.5, 9, red, 2, 0),
          isoFrustum(2, 0, 14.5, 22, 9.5, 13, 6.5, 9, red, 6, 0),
          isoFrustum(8, 0, 23.5, 13, 6.5, 8, 5, 5.5, red, 8, -0.5),
          // Drooping tip hanging past the right edge
          isoBox(19, -1.5, 18, 6.5, 5, 8, red),
          // Big fluffy white pom-pom clearly separated from cuff
          isoBox(23, -2, 11.5, 8, 6.5, 7.5, fur),
        ].join('');
      },
    },

    beret: {
      line: '文艺小画家上线写代码~',
      build() {
        const berry = { top: '#cf4a62', front: '#ab3047', side: '#7d1e31' };
        const shade = { top: '#b83c53', front: '#94253b', side: '#6b1728' };
        const stem = { top: '#8c2238', front: '#691526', side: '#4a0d1a' };
        return [
          isoShadow(-3, 0, 42, 15, 0.54),
          // Snug dark inner band
          isoBox(-1, 0, 0, 30, 12, 2.5, stem),
          // Soft asymmetric beret overhanging playfully to the left
          isoFrustum(-3, 0, 2.5, 34, 13, 46, 16, 4.5, shade, -3, 0),
          isoFrustum(-6, 0, 7, 45, 15.5, 32, 12, 4.5, berry, 2, 0),
          // Tiny jaunty stem tilted slightly
          isoBox(-4, 0.5, 11.5, 2.8, 2.2, 4.5, stem),
        ].join('');
      },
    },

    'party-hat': {
      line: '代码零警告，先庆祝一下！',
      build() {
        const blue = { top: '#7ed3f7', front: '#4eb6e8', side: '#308cb8' };
        const pink = { top: '#ff9ec4', front: '#f06ea3', side: '#c24679' };
        const mint = { top: '#8ff0c2', front: '#55d49a', side: '#33a371' };
        const pom = { top: '#fff6a6', front: '#ffd84d', side: '#d9a81e' };
        return [
          isoShadow(0, 0, 28, 12, 0.5),
          // Multi-stripe cone
          isoFrustum(0, 0, 0, 24, 11, 18, 8.5, 7, blue),
          isoFrustum(0, 0, 7, 18, 8.5, 12, 6, 7, pink),
          isoFrustum(0, 0, 14, 12, 6, 6, 3.5, 7, mint),
          isoFrustum(0, 0, 21, 6, 3.5, 2, 2, 5, blue),
          // Fluffy yellow pom-pom
          isoBox(0, 0, 25, 6.5, 5, 6, pom),
        ].join('');
      },
    },

    flower: {
      line: '头顶开出一朵小雏菊~',
      build() {
        const stem = { top: '#88c96b', front: '#5fa347', side: '#447d31' };
        const leaf = { top: '#a6de82', front: '#75b856', side: '#528f39' };
        const petal = { top: '#fffdf7', front: '#f2eadb', side: '#cfc3ae' };
        const blush = { top: '#fff3f6', front: '#f5dbe2', side: '#d4b2bc' };
        const center = { top: '#fff080', front: '#f5be2e', side: '#c78f14' };
        return [
          isoShadow(0, 0, 18, 9, 0.46),
          // Stem & twin leaves
          isoBox(0, 0, 0, 3.5, 3, 13, stem),
          isoBox(6, -0.5, 4, 8.5, 3.5, 2.5, leaf),
          isoBox(-5.5, 0.5, 6.5, 7.5, 3.5, 2.5, leaf),
          // Lush 6-direction daisy petals with crisp shading
          isoBox(-6, 4.5, 13, 8, 5, 4, blush),
          isoBox(6, 4.5, 13, 8, 5, 4, petal),
          isoBox(-10, 0, 13, 8.5, 5.5, 4.2, petal),
          isoBox(10, 0, 13, 8.5, 5.5, 4.2, petal),
          isoBox(-6, -4.5, 13, 8, 5, 4, petal),
          isoBox(6, -4.5, 13, 8, 5, 4, blush),
          // Plump sunny yellow center
          isoBox(0, 0, 14.5, 9, 6.5, 5, center),
        ].join('');
      },
    },

    'cat-ears': {
      line: '喵呜~ 暗夜猫耳已就位',
      build() {
        const fur = { top: '#4a464d', front: '#302c33', side: '#1f1c22' };
        const inner = { top: '#ffd6e6', front: '#f29bc0', side: '#c76e96' };
        const band = { top: '#3c3840', front: '#262329', side: '#19161c' };
        return [
          isoShadow(-18, -1, 14, 7, 0.45),
          isoShadow(18, -1, 14, 7, 0.45),
          // Thin headband resting across head
          isoBox(0, -1, 0, 44, 4, 2.5, band),
          // Left ear
          isoFrustum(-17, -1, 2, 13, 5.5, 8, 4.5, 8, fur, -1, 0),
          isoFrustum(-18, -1, 10, 8, 4.5, 3, 3, 6, fur, -1, 0),
          isoFrustum(-17, -3.5, 3.5, 7, 1.5, 3, 1.5, 8, inner, -0.5, 0),
          // Right ear
          isoFrustum(17, -1, 2, 13, 5.5, 8, 4.5, 8, fur, 1, 0),
          isoFrustum(18, -1, 10, 8, 4.5, 3, 3, 6, fur, 1, 0),
          isoFrustum(17, -3.5, 3.5, 7, 1.5, 3, 1.5, 8, inner, 0.5, 0),
        ].join('');
      },
    },

    bow: {
      line: '元气蝴蝶结，干劲满满！',
      build() {
        const red = { top: '#ff8a9c', front: '#e8435e', side: '#b0243d' };
        const deep = { top: '#d93852', front: '#b8253f', side: '#8a172c' };
        const knot = { top: '#ffa6b4', front: '#f25772', side: '#bf304a' };
        const tail = { top: '#f0657b', front: '#d13650', side: '#9c1e34' };
        return [
          isoShadow(0, -1, 38, 11, 0.5),
          // Playful ribbon tails resting forward
          isoBox(-8, -5.5, 0, 6, 4.5, 3, tail),
          isoBox(8, -5.5, 0, 6, 4.5, 3, tail),
          // Wide sculpted bow wings flaring outward
          isoFrustum(-13, -1, 2.5, 16, 6.5, 19, 8, 11, red, -2.5, 0),
          isoFrustum(13, -1, 2.5, 16, 6.5, 19, 8, 11, red, 2.5, 0),
          // Inner wing pleats for crisp ribbon silhouette
          isoBox(-11, -4.8, 6.5, 7, 1.5, 2.5, deep),
          isoBox(11, -4.8, 6.5, 7, 1.5, 2.5, deep),
          // Plump center knot
          isoBox(0, -1.5, 4, 9, 7, 8, knot),
        ].join('');
      },
    },
  };

  function recolorClone(node, map, suffix) {
    const clone = node.cloneNode(true);
    clone.id = `${node.id}-${suffix}`;
    clone.setAttribute('display', 'none');
    clone.querySelectorAll('[id]').forEach((el) => {
      el.id = `${el.id}-${suffix}`;
    });
    const maskAttr = clone.getAttribute('mask');
    if (maskAttr) {
      const m = /url\(#([^)]+)\)/.exec(maskAttr);
      if (m) {
        clone.setAttribute('mask', `url(#${m[1]}-${suffix})`);
        const maskEl = clone.querySelector(`#${CSS.escape(m[1])}-${suffix}`);
        if (!maskEl) {
          const oldMask = clone.querySelector('mask');
          if (oldMask) oldMask.id = `${m[1]}-${suffix}`;
        }
      }
    }
    clone.querySelectorAll('[fill]').forEach((el) => {
      const f = (el.getAttribute('fill') || '').toLowerCase();
      if (Object.hasOwn(map, f)) el.setAttribute('fill', map[f]);
    });
    return clone;
  }

  function installExtraAccessories(svg) {
    if (!svg || svg.dataset.extraAccessoriesInstalled === 'true') return {};
    const body = svg.querySelector('#body-motion');
    if (!body) return {};
    const extras = {};

    // 1. Install recolored headphone variants right next to their base rear/front layers.
    for (const [id, spec] of Object.entries(RECOLORED_HEADPHONES)) {
      const baseRear = svg.querySelector(`#${spec.base}-rear`);
      const baseFront = svg.querySelector(`#${spec.base}-front`);
      const nodes = [];
      if (baseRear) {
        const r = recolorClone(baseRear, spec.map, id);
        baseRear.after(r);
        nodes.push(r);
      }
      if (baseFront) {
        const f = recolorClone(baseFront, spec.map, id);
        baseFront.after(f);
        nodes.push(f);
      }
      extras[id] = { nodes, line: spec.line };
    }

    // 2. Install 3D isometric voxel hats on top of #body-top (after #duck-front inside #body-motion).
    const anchorAfter = svg.querySelector('#duck-front') || svg.querySelector('#sprout-front');
    for (const [id, spec] of Object.entries(VOXEL_HATS)) {
      const g = document.createElementNS(NS, 'g');
      g.id = `extra-acc-${id}`;
      g.setAttribute('display', 'none');
      g.setAttribute('shape-rendering', 'crispEdges');
      g.setAttribute('pointer-events', 'none');
      g.setAttribute('data-extra-accessory', id);
      g.innerHTML = spec.build();
      if (anchorAfter && anchorAfter.parentNode === body) anchorAfter.after(g);
      else body.appendChild(g);
      extras[id] = { nodes: [g], line: spec.line };
    }

    svg.dataset.extraAccessoriesInstalled = 'true';
    return extras;
  }

  const NATIVE_LINES = {
    headphones: '跟着节奏敲~',
    'cat-headphones': '猫耳耳机，萌力全开~',
    sprout: '啵，长高一点点',
    duck: '坐稳啦',
  };

  global.ClawdExtraAccessories = {
    install: installExtraAccessories,
    ids: [...Object.keys(RECOLORED_HEADPHONES), ...Object.keys(VOXEL_HATS)],
    lineFor(id) {
      return RECOLORED_HEADPHONES[id]?.line || VOXEL_HATS[id]?.line || NATIVE_LINES[id] || '';
    },
  };
})(window);
