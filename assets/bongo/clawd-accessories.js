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

    'frog-hat': {
      line: '呱呱~ 今天也要开心写代码！',
      build() {
        const green = { top: '#94db6e', front: '#6bc248', side: '#4a962e' };
        const rim = { top: '#7ed158', front: '#58ad38', side: '#3d8224' };
        const white = { top: '#ffffff', front: '#f2f7ec', side: '#d2deca' };
        const pupil = { top: '#333834', front: '#1c1f1d', side: '#121412' };
        const cheek = { top: '#ffadbc', front: '#f2859a', side: '#cc6077' };
        return [
          isoShadow(0, 0, 44, 15, 0.54),
          // Snug frog hood resting on top
          isoBox(0, 0, 0, 42, 14, 5, rim),
          isoFrustum(0, 0, 5, 40, 13.5, 32, 11.5, 5.5, green),
          // Big protruding frog eyes on top
          isoBox(-12, -1, 9.5, 11, 7.5, 9, green),
          isoBox(12, -1, 9.5, 11, 7.5, 9, green),
          // White sclera + dark pupils facing front
          isoBox(-12, -4.4, 11, 7.5, 2.2, 6, white),
          isoBox(12, -4.4, 11, 7.5, 2.2, 6, white),
          isoBox(-11.5, -5.2, 12.2, 3.8, 1.5, 3.8, pupil),
          isoBox(11.5, -5.2, 12.2, 3.8, 1.5, 3.8, pupil),
          // Cute rosy cheeks on the hood rim
          isoBox(-15, -6.8, 2, 4.5, 1.4, 2.4, cheek),
          isoBox(15, -6.8, 2, 4.5, 1.4, 2.4, cheek),
        ].join('');
      },
    },

    'bunny-ears': {
      line: '竖起兔耳，灵感接收中~',
      build() {
        const fur = { top: '#fffdf9', front: '#f2ebe1', side: '#d4c9bc' };
        const inner = { top: '#ffdbe6', front: '#f7a6be', side: '#d47b97' };
        const band = { top: '#f7d4de', front: '#e8a9bc', side: '#c27e93' };
        return [
          isoShadow(-15, -1, 13, 7, 0.42),
          isoShadow(15, -1, 13, 7, 0.42),
          // Soft pastel headband
          isoBox(0, -1, 0, 42, 4.5, 2.8, band),
          // Tall upright left bunny ear
          isoFrustum(-13, -1, 2.5, 10, 5.5, 9.5, 5, 12, fur, -1, 0),
          isoFrustum(-14, -1, 14.5, 9.5, 5, 6.5, 4, 10, fur, -0.5, 0),
          isoFrustum(-13.5, -3.5, 5, 5, 1.5, 4, 1.5, 15, inner, -0.5, 0),
          // Right bunny ear playfully bent halfway
          isoFrustum(13, -1, 2.5, 10, 5.5, 9.5, 5, 11, fur, 1, 0),
          isoFrustum(14, -1, 13.5, 9.5, 5, 8.5, 5, 5.5, fur, 5.5, -1),
          isoBox(21.5, -2.5, 11, 7, 5, 7, fur),
          isoFrustum(13.5, -3.5, 4.5, 5, 1.5, 4.5, 1.5, 8.5, inner, 0.5, 0),
        ].join('');
      },
    },

    'chef-hat': {
      line: '今日主厨上菜：优雅代码！',
      build() {
        const band = { top: '#f7f4ee', front: '#e6dfd4', side: '#c7beb0' };
        const puff = { top: '#ffffff', front: '#f5f1ea', side: '#d9d1c5' };
        const stripe = { top: '#f2796b', front: '#d95748', side: '#a83c30' };
        return [
          isoShadow(0, 0, 34, 14, 0.5),
          // Crisp cylindrical chef band + subtle red accent line
          isoBox(0, 0, 0, 28, 11.5, 7.5, band),
          isoBox(0, 0, 2, 28.6, 11.9, 1.8, stripe),
          // Fluffy multi-lobe toque cloud on top
          isoBox(-11, 0, 7.5, 16, 12, 11, puff),
          isoBox(11, 0, 7.5, 16, 12, 11, puff),
          isoBox(0, 0, 9.5, 22, 14, 13.5, puff),
          isoFrustum(0, 0, 22.5, 19, 12, 12, 8, 3.5, puff),
        ].join('');
      },
    },

    beanie: {
      line: '戴上针织帽，暖烘烘写代码~',
      build() {
        const cuff = { top: '#e08955', front: '#c26836', side: '#944922' };
        const rib = { top: '#cc7341', front: '#ab5628', side: '#803c18' };
        const dome = { top: '#f2a46b', front: '#d97e48', side: '#ad5a2b' };
        const pom = { top: '#fffaf0', front: '#f0e4d1', side: '#cfc0ab' };
        return [
          isoShadow(0, 0, 40, 15, 0.54),
          // Folded ribbed cuff
          isoBox(0, 0, 0, 38, 14.5, 5.5, cuff),
          isoBox(-10, -7, 0.5, 3, 1.2, 4.5, rib),
          isoBox(0, -7, 0.5, 3, 1.2, 4.5, rib),
          isoBox(10, -7, 0.5, 3, 1.2, 4.5, rib),
          // Cozy rounded knit dome
          isoFrustum(0, 0, 5.5, 35, 13.5, 26, 10.5, 7.5, dome),
          isoFrustum(0, 0, 13, 26, 10.5, 14, 6.5, 5.5, dome),
          // Cream yarn pom-pom on top
          isoBox(0, 0, 18.5, 8.5, 6.5, 7, pom),
        ].join('');
      },
    },

    'straw-hat': {
      line: '向着无 Bug 的新世界出发！',
      build() {
        const brim = { top: '#ffe999', front: '#ebc765', side: '#c49d3b' };
        const crown = { top: '#fff0ad', front: '#f2d072', side: '#cca443' };
        const ribbon = { top: '#f05659', front: '#d43539', side: '#a12024' };
        return [
          isoShadow(0, 0, 52, 18, 0.54),
          // Wide sun-protective straw brim
          isoBox(0, 0, 0, 52, 18, 2.8, brim),
          // Classic crimson ribbon band
          isoBox(0, 0, 2.8, 30, 12.5, 3.6, ribbon),
          // Rounded straw crown
          isoFrustum(0, 0, 6.4, 29, 12, 22, 9.5, 6.5, crown),
          isoFrustum(0, 0, 12.9, 22, 9.5, 14, 6.5, 2.5, crown),
        ].join('');
      },
    },

    'coffee-cup': {
      line: '头顶一杯热拿铁，电量满格！',
      build() {
        const cup = { top: '#ffffff', front: '#f2ece1', side: '#d4cab9' };
        const sleeve = { top: '#d99e6a', front: '#ba7c49', side: '#8f5a30' };
        const coffee = { top: '#7a4b2a', front: '#5e361c', side: '#422411' };
        const steam = { top: '#ffffff', front: '#f5f2eb', side: '#e0dbd0' };
        return [
          isoShadow(0, 0, 24, 11, 0.5),
          // Cup body + kraft sleeve
          isoFrustum(0, 0, 0, 18, 10, 21, 11, 6, cup),
          isoBox(0, 0, 4.5, 20.5, 11, 5.5, sleeve),
          isoFrustum(0, 0, 10, 20.5, 11, 22, 11.5, 4.5, cup),
          // Handle on right side
          isoBox(12.5, -1, 5, 4.5, 3, 6.5, cup),
          // Coffee surface inside rim
          isoBox(0, 0, 13.8, 16, 8, 1.4, coffee),
          // Rising cozy pixel steam wisps
          isoBox(-4, 0, 18, 2.5, 2, 4, steam),
          isoBox(-2, 0, 22, 2.5, 2, 4, steam),
          isoBox(4.5, 0, 19.5, 2.5, 2, 4.5, steam),
        ].join('');
      },
    },
  };

  // --- Eyewear & cute facial accessories aligned to #body-front (eyes at u=-19.5 and u=+19.5) ---
  const FX = 113;
  const FY = 68.5;
  function fProj(u, v) {
    return [FX + u, FY + u * 0.189 - v];
  }
  function fRect(u0, v0, u1, v1, fill, opacity) {
    const pts = [fProj(u0, v0), fProj(u1, v0), fProj(u1, v1), fProj(u0, v1)];
    return pathEl(scanPolygon(pts), fill, opacity);
  }
  function fPoly(uvList, fill, opacity) {
    return pathEl(scanPolygon(uvList.map(([u, v]) => fProj(u, v))), fill, opacity);
  }
  // Right-side temple arm running along #body-side from corner u=39 back toward the ear.
  function sideTemple(vCenter, thickness, fill, len = 13) {
    const topFront = fProj(39, vCenter + thickness / 2);
    const botFront = fProj(39, vCenter - thickness / 2);
    const dx = len * 0.82;
    const dy = -len * 0.66;
    const topBack = [topFront[0] + dx, topFront[1] + dy];
    const botBack = [botFront[0] + dx, botFront[1] + dy];
    return pathEl(scanPolygon([topFront, topBack, botBack, botFront]), fill);
  }

  function frameEyeRect(cx, cy, rx, ry, t, frameFill, lensFill, lensOpacity, shineFill) {
    let out = '';
    if (lensFill) out += fRect(cx - rx + t, cy - ry + t, cx + rx - t, cy + ry - t, lensFill, lensOpacity);
    // Crisp 4-bar frame
    out += fRect(cx - rx, cy + ry - t, cx + rx, cy + ry, frameFill);
    out += fRect(cx - rx, cy - ry, cx + rx, cy - ry + t, frameFill);
    out += fRect(cx - rx, cy - ry, cx - rx + t, cy + ry, frameFill);
    out += fRect(cx + rx - t, cy - ry, cx + rx, cy + ry, frameFill);
    if (shineFill) {
      out += fPoly(
        [
          [cx - rx + t + 2, cy + ry - t - 1],
          [cx - rx + t + 5.5, cy + ry - t - 1],
          [cx - rx + t + 1.5, cy - ry + t + 2],
          [cx - rx + t + 0.5, cy - ry + t + 4],
        ],
        shineFill,
        0.72,
      );
    }
    return out;
  }

  const EYEWEAR_ITEMS = {
    'round-gold': {
      line: '戴上金丝圆框，文艺值拉满~',
      build() {
        const gold = '#e5b842';
        const hi = '#fff0a6';
        const dark = '#b3841c';
        const lens = '#d9f2ff';
        return [
          // Left & right octagonal thin gold rings (hollow so real blinking eyes show cleanly)
          ...[-19.5, 19.5].map((cx) =>
            [
              fPoly([[cx - 7, 8.5], [cx + 7, 8.5], [cx + 10.5, 4.5], [cx + 10.5, -4.5], [cx + 7, -8.5], [cx - 7, -8.5], [cx - 10.5, -4.5], [cx - 10.5, 4.5]], lens, 0.24),
              fRect(cx - 7.5, 8.2, cx + 7.5, 10.2, hi),
              fRect(cx - 7.5, -10.2, cx + 7.5, -8.2, gold),
              fRect(cx - 12, -5.5, cx - 10, 5.5, gold),
              fRect(cx + 10, -5.5, cx + 12, 5.5, gold),
              fRect(cx - 10.5, 5.5, cx - 7.5, 8.5, gold),
              fRect(cx + 7.5, 5.5, cx + 10.5, 8.5, gold),
              fRect(cx - 10.5, -8.5, cx - 7.5, -5.5, gold),
              fRect(cx + 7.5, -8.5, cx + 10.5, -5.5, gold),
              fPoly([[cx - 6.5, 6], [cx - 3.2, 6], [cx - 7.5, 0], [cx - 8.5, 2]], '#ffffff', 0.78),
            ].join(''),
          ),
          // Nose bridge + side hinges + temple
          fRect(-7.5, 1.5, 7.5, 3.8, gold),
          fRect(-35.5, 1.5, -31.5, 3.8, gold),
          fRect(31.5, 1.5, 39, 3.8, gold),
          sideTemple(2.6, 2.4, dark, 14),
        ].join('');
      },
    },

    'geek-black': {
      line: '程序员黑框就位，Bug 退散！',
      build() {
        const frame = '#24211f';
        const hi = '#4a4541';
        const lens = '#e6f6ff';
        return [
          frameEyeRect(-19.5, 0.5, 13.5, 10.5, 2.8, frame, lens, 0.24, '#ffffff'),
          frameEyeRect(19.5, 0.5, 13.5, 10.5, 2.8, frame, lens, 0.24, '#ffffff'),
          // Subtle top sheen
          fRect(-32, 9.5, -7, 11, hi),
          fRect(7, 9.5, 32, 11, hi),
          // Bold bridge + hinges + side temple
          fRect(-6, 3, 6, 6.2, frame),
          fRect(-35.5, 3.5, -33, 6.5, frame),
          fRect(33, 3.5, 39, 6.5, frame),
          fRect(-32, 5.5, -29.5, 7.2, '#d8d4cc'),
          fRect(29.5, 5.5, 32, 7.2, '#d8d4cc'),
          sideTemple(5, 3.2, '#1a1816', 14),
        ].join('');
      },
    },

    shades: {
      line: '酷黑墨镜，气场两米八！',
      build() {
        const frame = '#211e1c';
        const tint = '#2e343b';
        const hi = '#544e49';
        return [
          // Left & right dark shades lenses with crisp white reflection streaks
          ...[-19.5, 19.5].map((cx) =>
            [
              fPoly([[cx - 14.5, 10], [cx + 14.5, 10], [cx + 12.5, -9], [cx - 12.5, -9]], frame),
              fPoly([[cx - 12, 7.5], [cx + 12, 7.5], [cx + 10.2, -6.5], [cx - 10.2, -6.5]], tint),
              fRect(cx - 13, 8.5, cx + 13, 10.2, hi),
              fPoly([[cx - 5, 6.5], [cx + 1, 6.5], [cx - 6, -5.5], [cx - 9, -5.5]], '#ffffff', 0.9),
              fPoly([[cx + 3.5, 6.5], [cx + 6, 6.5], [cx - 1, -5.5], [cx - 3, -5.5]], '#d9e3eb', 0.65),
            ].join(''),
          ),
          // Bridge & bold side temple
          fRect(-5.5, 4.5, 5.5, 8.5, frame),
          fRect(-36, 5, -33.5, 8.5, frame),
          fRect(33.5, 5, 39, 8.5, frame),
          sideTemple(6.8, 3.5, '#181513', 14),
        ].join('');
      },
    },

    'heart-glasses': {
      line: '粉红爱心墨镜，甜酷百分百！',
      build() {
        const rim = '#ff5994';
        const hi = '#ffb8d4';
        const lens = '#ff85b3';
        const heartEye = (cx) => {
          const outer = [
            [cx, 4.5], [cx + 5, 10.5], [cx + 12, 9.5], [cx + 14, 3],
            [cx + 9.5, -4.5], [cx, -11.5], [cx - 9.5, -4.5], [cx - 14, 3],
            [cx - 12, 9.5], [cx - 5, 10.5],
          ];
          const inner = [
            [cx, 2], [cx + 4.5, 7.5], [cx + 9.8, 7], [cx + 11, 2.5],
            [cx + 7.2, -3], [cx, -8.5], [cx - 7.2, -3], [cx - 11, 2.5],
            [cx - 9.8, 7], [cx - 4.5, 7.5],
          ];
          return [
            fPoly(outer, rim),
            fPoly(inner, lens, 0.72),
            fRect(cx - 9, 4.5, cx - 5.5, 6.5, '#ffffff', 0.9),
            fRect(cx + 4.5, 5.5, cx + 7.5, 7, hi, 0.85),
          ].join('');
        };
        return [
          heartEye(-19.5),
          heartEye(19.5),
          fRect(-6.5, 2.5, 6.5, 5, rim),
          fRect(33, 3.5, 39, 6, rim),
          sideTemple(4.8, 2.8, '#c9386e', 14),
        ].join('');
      },
    },

    'star-glasses': {
      line: '闪耀星星镜，全场最亮小蟹！',
      build() {
        const rim = '#f5b82e';
        const lens = '#ffe57a';
        const starEye = (cx) => {
          const pts = [];
          const innerPts = [];
          for (let i = 0; i < 10; i += 1) {
            const ang = (Math.PI / 2) + (i * Math.PI) / 5;
            const r = i % 2 === 0 ? 14 : 6.4;
            const ri = i % 2 === 0 ? 10.5 : 4.5;
            pts.push([cx + Math.cos(ang) * r, Math.sin(ang) * r]);
            innerPts.push([cx + Math.cos(ang) * ri, Math.sin(ang) * ri]);
          }
          return [
            fPoly(pts, rim),
            fPoly(innerPts, lens, 0.72),
            fRect(cx - 4, 2, cx - 1, 4.5, '#ffffff', 0.9),
          ].join('');
        };
        return [
          starEye(-19.5),
          starEye(19.5),
          fRect(-7, 1.5, 7, 4, rim),
          fRect(32, 2.5, 39, 5, rim),
          sideTemple(3.8, 2.8, '#bd8719', 14),
        ].join('');
      },
    },

    'cyber-visor': {
      line: '雷蛇赛博目镜，锁定所有 Bug！',
      build() {
        const shell = '#1e2421';
        const neon = '#44d62c';
        const glow = '#9eff8a';
        return [
          // Continuous wraparound futuristic frame
          fPoly([[-36, 10], [38.5, 10], [38.5, -6], [12, -9], [4, -4], [-4, -4], [-12, -9], [-36, -6]], shell),
          // Translucent neon green visor glass
          fPoly([[-33.5, 7.2], [35.5, 7.2], [35.5, -3.8], [12, -6.5], [4.5, -2], [-4.5, -2], [-12, -6.5], [-33.5, -3.8]], neon, 0.66),
          // Bright horizontal scanline + angled reflection
          fRect(-32, 4.5, 34, 6.2, glow, 0.85),
          fPoly([[-20, 6.8], [-12, 6.8], [-18, -5], [-23, -5]], '#ffffff', 0.6),
          fPoly([[14, 6.8], [20, 6.8], [14, -5], [10, -5]], '#ffffff', 0.45),
          // Glowing cyber side arm
          sideTemple(4.5, 5.5, shell, 15),
          sideTemple(5, 2, neon, 13),
        ].join('');
      },
    },

    monocle: {
      line: '优雅单片镜，细品每一行代码~',
      build() {
        const gold = '#e8bc46';
        const hi = '#fff2ad';
        const lens = '#d9f2ff';
        const cx = 19.5;
        return [
          // Hollow thin gold monocle ring over right eye
          fPoly([[cx - 7.5, 8.5], [cx + 7.5, 8.5], [cx + 11, 4.5], [cx + 11, -4.5], [cx + 7.5, -8.5], [cx - 7.5, -8.5], [cx - 11, -4.5], [cx - 11, 4.5]], lens, 0.28),
          fRect(cx - 8, 8.2, cx + 8, 10.4, hi),
          fRect(cx - 8, -10.4, cx + 8, -8.2, gold),
          fRect(cx - 12.2, -5.5, cx - 10, 5.5, gold),
          fRect(cx + 10, -5.5, cx + 12.2, 5.5, gold),
          fRect(cx - 10.8, 5.5, cx - 7.8, 8.5, gold),
          fRect(cx + 7.8, 5.5, cx + 10.8, 8.5, gold),
          fRect(cx - 10.8, -8.5, cx - 7.8, -5.5, gold),
          fRect(cx + 7.8, -8.5, cx + 10.8, -5.5, gold),
          fPoly([[cx - 6.5, 6], [cx - 3.2, 6], [cx - 7.5, 0], [cx - 8.5, 2]], '#ffffff', 0.8),
          // Elegant dangling gold chain down the cheek
          fRect(cx + 11.5, -4, cx + 14, -2, hi),
          fRect(cx + 13, -10, cx + 15, -4, gold),
          fRect(cx + 14.5, -16, cx + 16.5, -10, gold),
          fRect(cx + 16, -21, cx + 18, -16, hi),
        ].join('');
      },
    },

    blush: {
      line: '元气腮红贴纸，可爱加成！',
      build() {
        const pink = '#ff8fa8';
        const deepPink = '#f56e8c';
        const band = '#fae4be';
        const bandEdge = '#e0be89';
        const star = '#ffe66d';
        return [
          // Soft rosy cheeks under both eyes
          fRect(-29, -11.5, -15, -6.5, pink, 0.72),
          fRect(15, -11.5, 29, -6.5, pink, 0.72),
          // Crisp anime-style blush dashes
          fRect(-26, -10.2, -24.2, -7.8, deepPink, 0.9),
          fRect(-22, -10.2, -20.2, -7.8, deepPink, 0.9),
          fRect(-18, -10.2, -16.2, -7.8, deepPink, 0.9),
          fRect(17, -10.2, 18.8, -7.8, deepPink, 0.9),
          fRect(21, -10.2, 22.8, -7.8, deepPink, 0.9),
          fRect(25, -10.2, 26.8, -7.8, deepPink, 0.9),
          // Cute pixel bandage across the nose bridge
          fRect(-7.5, -2.5, 7.5, 3, bandEdge),
          fRect(-6.5, -1.5, 6.5, 2, band),
          fRect(-2.5, -1.2, 2.5, 1.7, '#fff7e8'),
          // Tiny sparkle sticker on right cheek
          fRect(29.5, -4, 33.5, -2.5, star),
          fRect(30.8, -5.5, 32.2, -1, star),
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
    if (!svg || svg.dataset.extraAccessoriesInstalled === 'true') return { accessories: {}, eyewear: {} };
    const body = svg.querySelector('#body-motion');
    if (!body) return { accessories: {}, eyewear: {} };
    const extras = {};
    const eyewear = {};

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

    // 3. Install eyewear/facial accessories right after #eyes-happy (under headphones-front so earcups naturally sit over temples!).
    const eyeAnchor = svg.querySelector('#eyes-happy') || svg.querySelector('#cool-stage');
    const eyewearHost = document.createElementNS(NS, 'g');
    eyewearHost.id = 'bongo-eyewear-layer';
    eyewearHost.setAttribute('shape-rendering', 'crispEdges');
    eyewearHost.setAttribute('pointer-events', 'none');
    if (eyeAnchor && eyeAnchor.parentNode === body) eyeAnchor.after(eyewearHost);
    else body.appendChild(eyewearHost);

    for (const [id, spec] of Object.entries(EYEWEAR_ITEMS)) {
      const g = document.createElementNS(NS, 'g');
      g.id = `extra-eye-${id}`;
      g.setAttribute('display', 'none');
      g.setAttribute('data-extra-eyewear', id);
      g.innerHTML = spec.build();
      eyewearHost.appendChild(g);
      eyewear[id] = { nodes: [g], line: spec.line };
    }

    svg.dataset.extraAccessoriesInstalled = 'true';
    return { accessories: extras, eyewear };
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
    eyewearIds: Object.keys(EYEWEAR_ITEMS),
    lineFor(id) {
      return (
        RECOLORED_HEADPHONES[id]?.line ||
        VOXEL_HATS[id]?.line ||
        EYEWEAR_ITEMS[id]?.line ||
        NATIVE_LINES[id] ||
        ''
      );
    },
  };
})(window);
