/* =====================================================================
 * 养虫记 · S0 单屏概念验证（Art Direction v3）
 * 原生 360x560 像素画布，1:1 手绘，禁止运行时拉伸
 * 构图：南门石桥 → 主角 → 主街/虫坊/商铺 → 市集井台 → 师门主殿
 * ===================================================================== */
(function (global) {
  'use strict';
  var V = global.V3, C = V.C, TILE = V.TILE;
  var P = V.P, O = V.O, E = V.E, EO = V.EO, Line = V.Line, Poly = V.Poly, Shadow = V.Shadow;
  var W = 360, H = 560;

  /* ---------------- 地面 tile ---------------- */
  function grassCol(tx, ty) {
    var v = Math.sin(tx * .31 + .7) * Math.cos(ty * .27 - .4)
          + .35 * Math.sin((tx + ty) * .17 + 1.2);
    if (v > .46) return C.grassD;
    if (v > .06) return C.grassB;
    if (v > -.36) return C.grassA;
    return C.grassC;
  }
  function groundTile(g, tx, ty) {
    var x = tx * TILE, y = ty * TILE, r = V.rand((tx * 73856093) ^ (ty * 19349663));
    P(g, x, y, TILE, TILE, grassCol(tx, ty));
    for (var i = 0; i < 4; i++) {
      P(g, x + 1 + ((r() * 14) | 0), y + 1 + ((r() * 14) | 0), 1, 1,
        r() < .5 ? C.grassEdge : C.grassD);
    }
    if (r() < .10) {
      var gx = x + 2 + ((r() * 11) | 0), gy = y + 3 + ((r() * 10) | 0);
      P(g, gx, gy, 1, 2, C.tuft); P(g, gx + 1, gy - 1, 1, 2, C.tuftHi);
    }
    if (r() < .045) P(g, x + 3 + ((r() * 10) | 0), y + 3 + ((r() * 10) | 0), 2, 1, C.leafOrange);
  }
  function stoneTile(g, x, y, rnd) {
    P(g, x, y, 16, 16, C.stone);
    var off = ((y / 16) | 0) % 2 ? 8 : 0;
    P(g, x, y + 7, 16, 1, C.stoneLine);
    P(g, x + off, y, 1, 7, C.stoneLine);
    P(g, x + ((off + 8) % 16), y + 8, 1, 8, C.stoneLine);
    P(g, x, y, 16, 1, C.stoneHi);
    P(g, x, y + 15, 16, 1, C.stoneDark);
    if (rnd < .18) P(g, x + 3 + ((rnd * 9) | 0), y + 3 + ((rnd * 7) | 0), 2, 1, C.stoneDark);
  }
  function pavedRect(g, ax, ay, bw, bh, r) {
    P(g, ax - 3, ay - 3, bw + 6, bh + 6, C.grassEdge);
    P(g, ax - 2, ay - 2, bw + 4, bh + 4, C.curb);
    P(g, ax - 2, ay - 2, bw + 4, 1, C.curbHi);
    P(g, ax - 2, ay - 2, 1, bh + 4, C.curbHi);
    for (var y = ay; y < ay + bh; y += 16)
      for (var x = ax; x < ax + bw; x += 16)
        stoneTile(g, x, y, r());
    P(g, ax, ay + bh - 1, bw, 1, C.stoneDark);
  }
  function drawGround(g) {
    var r = V.rand(30241);
    for (var ty = 0; ty < H / TILE; ty++)
      for (var tx = 0; tx < W / TILE; tx++) groundTile(g, tx, ty);
    /* 三级路网：横向石板街 + 纵向主街 + 市集广场（矩形，带中心地标） */
    pavedRect(g, 32, 126, 296, 32, r);
    pavedRect(g, 144, 158, 72, 336, r);
    pavedRect(g, 64, 158, 232, 128, r);
    /* 广场中心同心石纹（低对比，不与建筑争抢） */
    EO(g, 180, 222, 40, 22, C.stoneDark);
    EO(g, 180, 222, 34, 18, C.stoneHi);
    EO(g, 180, 222, 22, 12, C.stoneLine);
    /* 田间土路（左下角） */
    P(g, 0, 428, 76, 10, C.soil);
    P(g, 0, 427, 76, 1, C.soilHi);
    /* 广场石砌花坛（收边、破大面积空石板） */
    [[80, 172], [280, 264]].forEach(function (p) {
      E(g, p[0], p[1], 13, 7, C.inkSoft);
      E(g, p[0], p[1] - 1, 12, 6, C.stoneDark);
      E(g, p[0], p[1] - 1, 9, 4, C.soil);
      E(g, p[0] - 2, p[1] - 2, 6, 3, C.leafGreen);
      P(g, p[0] - 5, p[1] - 3, 2, 2, C.leafGold);
      P(g, p[0] + 3, p[1] - 2, 2, 2, C.redHi);
      P(g, p[0], p[1] - 4, 2, 2, C.goldHi);
    });
    /* 主街两侧草沿灌木带（引导视线，不侵占路面） */
    for (var sy = 300; sy < 470; sy += 24) {
      [136, 224].forEach(function (ex, idx) {
        var bx = ex + (idx ? 5 : -5);
        if (sy > 396 && sy < 440) return;
        P(g, bx - 2, sy, 5, 2, C.tuft);
        P(g, bx - 1, sy - 2, 3, 2, C.tuftHi);
        P(g, bx, sy - 3, 1, 1, C.leafGold);
      });
    }
    /* 前景桑田垄（给城外留出生活肌理，而非纯色草地） */
    [[0, 440, 68], [296, 440, 64]].forEach(function (f) {
      for (var fy = f[1]; fy < f[1] + 34; fy += 12) {
        P(g, f[0], fy, f[2], 4, C.soil);
        P(g, f[0], fy, f[2], 1, C.soilHi);
        P(g, f[0], fy + 3, f[2], 1, C.soilDark);
        for (var fx = f[0] + 6; fx < f[0] + f[2] - 6; fx += 16) {
          P(g, fx, fy - 3, 2, 3, C.leafGreenDark);
          E(g, fx + 1, fy - 4, 4, 2, C.leafGreen);
          P(g, fx, fy - 5, 2, 1, C.leafGreenHi);
        }
      }
    });
    /* 少量落叶堆与草沿（克制留白） */
    var leaves = [[24, 210], [331, 310], [96, 462], [286, 460], [38, 105], [318, 96]];
    leaves.forEach(function (p) {
      E(g, p[0], p[1], 5, 2, C.grassEdge);
      P(g, p[0] - 3, p[1] - 1, 2, 1, C.leafOrange);
      P(g, p[0] + 1, p[1], 2, 1, C.leafRust);
      P(g, p[0] - 1, p[1] + 1, 2, 1, C.leafGold);
    });
  }

  /* ---------------- 水体与石桥 ---------------- */
  function riverTop(x) { return 492 + Math.round(Math.sin(x * .045) * 3 + Math.sin(x * .11 + 1) * 1.5); }
  function drawRiver(g) {
    var r = V.rand(8871);
    /* 泥沙浅滩过渡 */
    for (var x = 0; x < W; x++) {
      var t = riverTop(x);
      P(g, x, t - 5, 1, 5, C.grassEdge);
      P(g, x, t - 2, 1, 3, C.sand);
      P(g, x, t, 1, 44, C.water);
      P(g, x, t + 1, 1, 3, C.waterHi);
      P(g, x, t + 26, 1, 18, C.waterDeep);
    }
    /* 水面波纹与落叶 */
    for (var i = 0; i < 34; i++) {
      var wx = 6 + ((r() * (W - 12)) | 0), wy = riverTop(wx) + 5 + ((r() * 30) | 0);
      P(g, wx, wy, 5 + ((r() * 7) | 0), 1, r() < .6 ? C.waterHi : C.waterDeep);
    }
    /* 岸石与芦苇 */
    var banks = [18, 52, 106, 244, 296, 336];
    banks.forEach(function (bx) {
      var by = riverTop(bx) - 2;
      Shadow(g, bx, by + 2, 6, 2);
      P(g, bx - 6, by - 3, 12, 6, C.ink);
      P(g, bx - 5, by - 2, 10, 5, C.stoneDark);
      P(g, bx - 5, by - 2, 8, 2, C.stoneHi);
      for (var k = 0; k < 3; k++) {
        var rx = bx - 8 + k * 7;
        Line(g, rx, by + 1, rx - 1, by - 9 - k * 2, C.tuft);
        P(g, rx - 1, by - 12 - k * 2, 2, 4, C.grassEdge);
      }
    });
    /* 石桥（带引桥与栏杆，锚定主街） */
    var bx0 = 140, bx1 = 220, by = 488;
    P(g, bx0 - 4, by + 2, bx1 - bx0 + 8, 44, C.shadowHard);
    P(g, bx0, by, bx1 - bx0, 46, C.stoneDark);
    P(g, bx0 + 2, by, bx1 - bx0 - 4, 44, C.stone);
    for (var sy = by; sy < by + 44; sy += 11) P(g, bx0 + 2, sy, bx1 - bx0 - 4, 1, C.stoneLine);
    P(g, bx0 + 2, by, bx1 - bx0 - 4, 2, C.stoneHi);
    /* 栏杆 */
    [bx0 + 1, bx1 - 4].forEach(function (rx) {
      P(g, rx, by - 1, 3, 46, C.woodDark);
      P(g, rx, by - 1, 1, 46, C.woodHi);
      for (var py = by + 2; py < by + 44; py += 10) P(g, rx - 1, py, 5, 2, C.wood);
    });
    /* 桥头石阶 */
    P(g, bx0 - 2, by - 4, bx1 - bx0 + 4, 4, C.curb);
    P(g, bx0 - 2, by - 4, bx1 - bx0 + 4, 1, C.curbHi);
  }

  /* ---------------- 建筑模块库 ---------------- */
  function windowPane(g, x, y, w, h) {
    P(g, x, y, w, h, C.woodDark);
    P(g, x + 1, y + 1, w - 2, h - 2, C.paperShade);
    P(g, x + 2, y + 2, w - 4, h - 4, C.gold);
    P(g, x + (w >> 1), y + 1, 1, h - 2, C.woodDark);
    P(g, x + 1, y + (h >> 1), w - 2, 1, C.woodDark);
    P(g, x + 1, y + 1, w - 3, 1, C.woodHi);
  }
  function lantern(g, x, y) {
    P(g, x, y, 1, 3, C.woodDark);
    P(g, x - 2, y + 3, 5, 6, C.redDark);
    P(g, x - 2, y + 3, 4, 5, C.red);
    P(g, x - 1, y + 4, 2, 3, C.lantern);
    P(g, x - 1, y + 9, 3, 1, C.goldDark);
    P(g, x, y + 10, 1, 2, C.goldDark);
  }
  function drawBuilding(g, o) {
    var x = o.x | 0, foot = o.y | 0, w = o.w | 0;
    var baseH = 6, wallH = o.wallH || 22, roofH = o.roofH || 38;
    var d = 16, rise = 7;                       /* 纵深投影：向右上收进 */
    var L = x - (w >> 1), R = L + w;
    var wallTop = foot - baseH - wallH;
    var eaveY = wallTop + 1, ridgeY = eaveY - roofH;
    var accent = o.accent || C.red;

    /* 1. 统一右下硬边接触影 */
    Poly(g, [[L + 6, foot], [R + d + 6, foot - rise], [R + d + 12, foot + 6], [L + 14, foot + 6]], C.shadowHard);

    /* 2. 右侧背光墙（3/4 进深） */
    Poly(g, [[R, wallTop], [R + d, wallTop - rise], [R + d, foot - baseH - rise], [R, foot - baseH]], C.ink);
    Poly(g, [[R + 1, wallTop + 1], [R + d - 1, wallTop - rise + 1], [R + d - 1, foot - baseH - rise - 1], [R + 1, foot - baseH - 1]], C.wallDark);
    P(g, R + 6, wallTop - 2, 3, 10, C.woodDark);
    P(g, R + 7, wallTop - 1, 1, 8, C.woodHi);
    Poly(g, [[R + 8, wallTop + 4], [R + 14, wallTop + 1], [R + 14, wallTop + 13], [R + 8, wallTop + 16]], C.woodDark);
    Poly(g, [[R + 9, wallTop + 5], [R + 13, wallTop + 3], [R + 13, wallTop + 12], [R + 9, wallTop + 14]], C.paperShade);
    Line(g, R + 11, wallTop + 4, R + 11, wallTop + 13, C.woodDark);

    /* 3. 石台基（正面 + 右侧进深）+ 台阶 */
    Poly(g, [[R, foot - baseH], [R + d, foot - baseH - rise], [R + d, foot - rise], [R, foot]], C.stoneDark);
    P(g, L, foot - baseH, w, baseH, C.stoneDark);
    P(g, L, foot - baseH, w, 2, C.stoneHi);
    for (var sx = L + 4; sx < R - 4; sx += 16) P(g, sx, foot - baseH + 2, 1, baseH - 2, C.stoneLine);
    P(g, x - 13, foot - 2, 26, 5, C.stone);
    P(g, x - 13, foot - 2, 26, 1, C.stoneHi);
    P(g, x - 13, foot + 2, 26, 1, C.stoneDark);

    /* 4. 正面墙（受光） */
    P(g, L + 2, wallTop, w - 4, wallH + baseH, C.ink);
    P(g, L + 3, wallTop + 1, w - 6, wallH + baseH - 2, C.wall);
    P(g, R - 11, wallTop + 1, 8, wallH + baseH - 2, C.wallShade);
    [L + 3, R - 6].forEach(function (px) {
      P(g, px, wallTop + 1, 3, wallH + baseH - 2, C.woodDark);
      P(g, px, wallTop + 1, 1, wallH + baseH - 2, C.woodHi);
    });
    P(g, L + 3, foot - 9, w - 6, 6, C.woodDark);
    P(g, L + 3, foot - 9, w - 6, 1, C.woodHi);

    /* 5. 门与窗 */
    var doorW = 22, doorH = 24;
    P(g, x - (doorW >> 1) - 1, foot - baseH - doorH - 1, doorW + 2, doorH + 1, C.ink);
    P(g, x - (doorW >> 1), foot - baseH - doorH, doorW, doorH, accent);
    P(g, x - (doorW >> 1) + 2, foot - baseH - doorH + 2, doorW - 4, doorH - 3, o.doorHi || C.redHi);
    P(g, x - 1, foot - baseH - doorH, 2, doorH, C.woodDark);
    P(g, x - (doorW >> 1) - 2, foot - baseH - 2, doorW + 4, 2, C.woodDark);
    P(g, x - 6, foot - baseH - 14, 1, 1, C.goldHi);
    P(g, x + 5, foot - baseH - 14, 1, 1, C.goldHi);
    windowPane(g, L + 8, wallTop + 7, 14, 12);
    if (w >= 70) windowPane(g, R - 22, wallTop + 7, 14, 12);

    /* 6. 屋檐下阴影 */
    P(g, L - 2, eaveY - 1, w + 4, 4, C.woodDark);

    /* 7. 真 3/4 斜屋顶：左山墙 + 斜向前坡（脊向右上偏移）+ 放射瓦垄 */
    var eL = L - 7, eR = R + 7, rL = L + d - 5, rR = R + d + 3;
    Poly(g, [[eL + 1, eaveY], [rL + 1, ridgeY], [rL + 11, ridgeY], [L + 11, eaveY]], C.ink);
    Poly(g, [[eL + 2, eaveY - 1], [rL + 2, ridgeY + 2], [rL + 9, ridgeY + 2], [L + 9, eaveY - 1]], C.wallShade);
    Line(g, rL + 2, ridgeY + 3, L + 9, eaveY - 2, C.woodDark);
    Poly(g, [[eL, eaveY], [eR, eaveY], [rR, ridgeY], [rL, ridgeY]], C.ink);
    Poly(g, [[eL + 2, eaveY - 2], [eR - 2, eaveY - 2], [rR - 2, ridgeY + 2], [rL + 2, ridgeY + 2]], C.tileDark);
    /* 瓦垄沿坡向从脊斜向左下 */
    var ribs = Math.max(10, Math.round((w + 12) / 6));
    for (var i = 0; i <= ribs; i++) {
      var t = i / ribs;
      Line(g, rL + 2 + t * (rR - rL - 4), ridgeY + 2, eL + 2 + t * (eR - eL - 4), eaveY - 2,
        i % 2 ? C.tileHi : C.tile);
    }
    /* 横向瓦片叠压线 */
    for (var k = 1; k <= 4; k++) {
      var f = k / 5;
      Line(g, rL + 2 + (eL - rL) * f, ridgeY + 2 + (eaveY - ridgeY - 4) * f,
           rR - 2 + (eR - rR) * f, ridgeY + 2 + (eaveY - ridgeY - 4) * f, C.tileDark);
    }
    /* 檐口瓦当 + 正脊 + 翘角 */
    Line(g, eL, eaveY, eR, eaveY, C.ink);
    Line(g, eL + 1, eaveY - 1, eR - 1, eaveY - 1, C.tileRidge);
    P(g, rL - 1, ridgeY - 2, rR - rL + 2, 4, C.ink);
    P(g, rL, ridgeY - 2, rR - rL, 2, C.tileRidge);
    P(g, rL - 2, ridgeY - 4, 4, 3, C.tileDark);
    P(g, rR - 2, ridgeY - 4, 4, 3, C.tileDark);
    P(g, eL - 2, eaveY - 4, 4, 4, C.tileDark);
    P(g, eR - 2, eaveY - 4, 4, 4, C.tileDark);

    /* 8. 招牌 / 灯笼 / 门前小物 */
    if (o.sign) {
      var sw = o.sign.length * 9 + 8, sx = L + 6, sy = eaveY + 1;
      P(g, sx, sy, sw, 12, C.ink);
      P(g, sx + 1, sy + 1, sw - 2, 10, C.woodDark);
      P(g, sx + 1, sy + 1, sw - 2, 1, C.goldDark);
      g.fillStyle = C.goldHi;
      g.font = '9px sans-serif';
      g.textAlign = 'center';
      g.fillText(o.sign, sx + sw / 2, sy + 9);
    }
    lantern(g, L + 4, eaveY + 2);
    lantern(g, R - 5, eaveY + 2);
    if (o.crates) {
      P(g, L + 9, foot - 5, 10, 6, C.ink);
      P(g, L + 10, foot - 4, 8, 5, C.wood);
      P(g, L + 10, foot - 4, 8, 1, C.woodHi);
      P(g, R - 17, foot - 7, 9, 8, C.ink);
      P(g, R - 16, foot - 6, 7, 7, C.woodPale);
      P(g, R - 16, foot - 6, 7, 1, C.woodHi);
    }
  }

  /* ---------------- 植被 ---------------- */
  function drawTree(g, o) {
    var x = o.x | 0, foot = o.y | 0, h = o.h || 46, rx = o.rx || Math.round(h * .46), ry = o.ry || Math.round(h * .36);
    var cy = foot - Math.round(h * .62);
    var pal = o.pal || [C.leafGreenDark, C.leafGreen, C.leafGreenHi];
    var r = V.rand(o.seed || 11);
    Shadow(g, x, foot, rx * .78, 5);
    /* 粗树干 + 根部 + 分枝 */
    P(g, x - 5, foot - 2, 11, 3, C.ink);
    P(g, x - 4, foot - 2, 9, 2, C.woodDark);
    P(g, x - 4, foot - 22, 8, 20, C.ink);
    P(g, x - 3, foot - 22, 6, 20, C.woodDark);
    P(g, x - 3, foot - 22, 2, 20, C.wood);
    Line(g, x - 2, foot - 18, x - 9, cy + 6, C.woodDark);
    Line(g, x + 2, foot - 16, x + 8, cy + 7, C.woodDark);
    /* 冠下暗部与不规则轮廓：多椭圆叠合而非单一圆球 */
    E(g, x, cy + 3, rx + 2, ry + 1, C.ink);
    E(g, x - Math.round(rx * .42), cy + 2, Math.round(rx * .62), Math.round(ry * .65), C.ink);
    E(g, x + Math.round(rx * .40), cy + 1, Math.round(rx * .60), Math.round(ry * .62), C.ink);
    E(g, x, cy, rx, ry, pal[0]);
    E(g, x - Math.round(rx * .42), cy - 1, Math.round(rx * .60), Math.round(ry * .62), pal[0]);
    E(g, x + Math.round(rx * .38), cy - 2, Math.round(rx * .58), Math.round(ry * .60), pal[0]);
    E(g, x - 3, cy - 3, Math.round(rx * .74), Math.round(ry * .68), pal[1]);
    E(g, x - 5, cy - 6, Math.round(rx * .46), Math.round(ry * .44), pal[2]);
    /* 叶簇锯齿轮廓与层次 */
    for (var i = 0; i < 38; i++) {
      var ang = r() * 6.2832, rad = .62 + r() * .42;
      var lx = Math.round(x + Math.cos(ang) * rx * rad);
      var ly = Math.round(cy + Math.sin(ang) * ry * rad);
      P(g, lx, ly, 2, 2, i % 4 === 0 ? pal[0] : (i % 3 === 0 ? pal[2] : pal[1]));
    }
    /* 秋叶点缀 ≤25% */
    var ac = o.autumn ? [C.leafGold, C.leafOrange, C.leafRust] : [C.leafGold];
    for (i = 0; i < (o.autumn ? 16 : 5); i++) {
      ang = r() * 6.2832; rad = r() * .85;
      P(g, Math.round(x + Math.cos(ang) * rx * rad), Math.round(cy + Math.sin(ang) * ry * rad), 2, 1, ac[(r() * ac.length) | 0]);
    }
    /* 左上高光 */
    for (i = 0; i < 8; i++) P(g, x - rx + 3 + ((r() * rx) | 0), cy - ry + 2 + ((r() * ry) | 0), 2, 1, pal[2]);
  }
  function drawBamboo(g, x, foot, h) {
    Shadow(g, x, foot, 8, 2);
    for (var i = 0; i < 3; i++) {
      var bx = x - 5 + i * 5, bh = h - i * 4;
      P(g, bx, foot - bh, 2, bh, C.leafGreenDark);
      P(g, bx, foot - bh, 1, bh, C.leafGreenHi);
      for (var y = foot - bh + 8; y < foot; y += 12) P(g, bx - 1, y, 4, 1, C.inkSoft);
      E(g, bx + 3, foot - bh - 3, 6, 3, C.leafGreen);
      E(g, bx - 3, foot - bh + 5, 6, 2, C.leafGreenHi);
    }
  }

  /* ---------------- 摊位与地标 ---------------- */
  function drawStall(g, o) {
    var x = o.x | 0, foot = o.y | 0, w = o.w || 44, col = o.col || C.red;
    var L = x - (w >> 1), top = foot - 38;
    Shadow(g, x + 4, foot, w * .58, 4);
    /* 木架 */
    P(g, L + 2, top + 12, 3, 26, C.woodDark);
    P(g, L + w - 5, top + 12, 3, 26, C.woodDark);
    P(g, L + 2, foot - 13, w - 4, 4, C.wood);
    P(g, L + 2, foot - 13, w - 4, 1, C.woodHi);
    /* 货物：竹筐与布匹 */
    var goods = [C.gold, C.leafOrange, C.indigoHi, C.paper];
    for (var i = 0; i < 5; i++) {
      var gx = L + 6 + i * 8;
      P(g, gx, foot - 18, 7, 5, C.inkSoft);
      P(g, gx + 1, foot - 17, 5, 4, goods[i % goods.length]);
      P(g, gx + 1, foot - 17, 5, 1, C.paper);
    }
    P(g, L + 5, foot - 4, 12, 5, C.woodPale);
    P(g, L + 5, foot - 4, 12, 1, C.woodHi);
    /* 素色轻国风棚布：单色主布 + 米白滚边 + 垂帘 */
    Poly(g, [[L - 3, top + 14], [L + 3, top], [L + w - 3, top], [L + w + 3, top + 14]], C.ink);
    Poly(g, [[L - 1, top + 13], [L + 4, top + 2], [L + w - 4, top + 2], [L + w + 1, top + 13]], col);
    Poly(g, [[L + 1, top + 12], [L + 5, top + 3], [L + 11, top + 3], [L + 7, top + 12]], C.paper);
    Poly(g, [[L + w - 11, top + 3], [L + w - 5, top + 3], [L + w - 1, top + 12], [L + w - 7, top + 12]], C.paper);
    Line(g, L - 3, top + 14, L + w + 3, top + 14, C.ink);
    Line(g, L - 2, top + 13, L + w + 2, top + 13, C.gold);
    /* 檐下布帘 */
    for (i = 0; i < 4; i++) {
      var cx = L + 5 + i * ((w - 10) / 4 | 0);
      P(g, cx, top + 15, 6, 4, i % 2 ? C.paperShade : col);
      P(g, cx, top + 15, 6, 1, C.goldDark);
    }
    lantern(g, L + 2, top + 16);
  }
  function drawWell(g, x, foot) {
    Shadow(g, x, foot, 17, 5);
    /* 八角井台 */
    E(g, x, foot - 3, 17, 9, C.ink);
    E(g, x, foot - 4, 16, 8, C.stoneDark);
    E(g, x, foot - 6, 15, 7, C.stone);
    E(g, x, foot - 6, 10, 4, C.waterDeep);
    E(g, x - 2, foot - 6, 6, 2, C.waterHi);
    /* 木架与辘轳 */
    P(g, x - 12, foot - 29, 3, 23, C.woodDark);
    P(g, x + 9, foot - 29, 3, 23, C.woodDark);
    P(g, x - 13, foot - 31, 26, 4, C.ink);
    P(g, x - 12, foot - 30, 24, 2, C.wood);
    P(g, x - 3, foot - 25, 6, 6, C.woodPale);
    P(g, x - 4, foot - 19, 1, 10, C.inkSoft);
    /* 木桶 */
    P(g, x + 12, foot - 6, 8, 7, C.ink);
    P(g, x + 13, foot - 5, 6, 6, C.wood);
    P(g, x + 13, foot - 5, 6, 1, C.woodHi);
  }
  function drawStele(g, x, foot) {
    Shadow(g, x, foot, 9, 3);
    P(g, x - 9, foot - 3, 18, 4, C.stoneDark);
    P(g, x - 9, foot - 3, 18, 1, C.stoneHi);
    P(g, x - 6, foot - 28, 12, 25, C.ink);
    P(g, x - 5, foot - 27, 10, 24, C.stone);
    P(g, x - 5, foot - 27, 2, 24, C.stoneHi);
    P(g, x - 3, foot - 23, 6, 1, C.inkSoft);
    P(g, x - 3, foot - 19, 6, 1, C.inkSoft);
    P(g, x - 3, foot - 15, 5, 1, C.inkSoft);
    E(g, x, foot - 29, 7, 3, C.tileDark);
  }

  /* ---------------- 养虫主题道具 ---------------- */
  function drawProp(g, type, x, foot) {
    switch (type) {
      case 'cage': /* 虫舍 */
        Shadow(g, x, foot, 13, 3);
        P(g, x - 11, foot - 18, 22, 18, C.ink);
        P(g, x - 10, foot - 17, 20, 17, C.wood);
        P(g, x - 10, foot - 17, 20, 1, C.woodHi);
        P(g, x - 8, foot - 14, 16, 9, C.inkSoft);
        P(g, x - 7, foot - 13, 14, 8, C.paperShade);
        for (var i = -5; i <= 5; i += 3) P(g, x + i, foot - 13, 1, 8, C.woodDark);
        Poly(g, [[x - 14, foot - 17], [x, foot - 27], [x + 14, foot - 17]], C.ink);
        Poly(g, [[x - 12, foot - 17], [x, foot - 25], [x + 12, foot - 17]], C.tileDark);
        Line(g, x - 11, foot - 17, x, foot - 25, C.tileRidge);
        break;
      case 'jar': /* 养虫缸 */
        Shadow(g, x, foot, 7, 2);
        E(g, x, foot - 5, 7, 6, C.ink);
        E(g, x, foot - 5, 6, 5, C.tile);
        P(g, x - 5, foot - 12, 10, 6, C.tileDark);
        P(g, x - 6, foot - 13, 12, 2, C.ink);
        P(g, x - 3, foot - 11, 3, 4, C.tileHi);
        P(g, x - 2, foot - 5, 3, 2, C.gold);
        break;
      case 'tray': /* 晒虫匾 */
        Shadow(g, x, foot, 11, 3);
        P(g, x - 10, foot - 2, 20, 3, C.woodDark);
        E(g, x, foot - 3, 11, 5, C.woodDark);
        E(g, x, foot - 4, 10, 4, C.woodPale);
        for (i = -6; i <= 6; i += 4) P(g, x + i, foot - 5, 2, 1, C.leafGold);
        break;
      case 'hive': /* 蜂箱 */
        Shadow(g, x, foot, 8, 2);
        P(g, x - 7, foot - 15, 14, 15, C.ink);
        P(g, x - 6, foot - 14, 12, 14, C.woodPale);
        for (i = 0; i < 3; i++) P(g, x - 6, foot - 11 + i * 4, 12, 1, C.woodDark);
        P(g, x - 3, foot - 5, 6, 2, C.inkSoft);
        P(g, x - 8, foot - 17, 16, 3, C.tileDark);
        break;
      case 'net': /* 捕虫网架 */
        Shadow(g, x, foot, 6, 2);
        P(g, x - 1, foot - 26, 2, 26, C.woodDark);
        EO(g, x + 2, foot - 30, 7, 8, C.woodDark);
        E(g, x + 2, foot - 30, 6, 7, C.paperShade);
        for (i = -4; i <= 4; i += 3) Line(g, x - 4, foot - 30 + i, x + 8, foot - 30 + i, C.inkFaint);
        break;
      case 'lamppost': /* 石灯柱 */
        Shadow(g, x, foot, 6, 2);
        P(g, x - 4, foot - 3, 8, 3, C.stoneDark);
        P(g, x - 2, foot - 20, 4, 17, C.stone);
        P(g, x - 2, foot - 20, 1, 17, C.stoneHi);
        P(g, x - 5, foot - 27, 10, 7, C.ink);
        P(g, x - 4, foot - 26, 8, 5, C.stone);
        P(g, x - 2, foot - 25, 4, 3, C.lantern);
        Poly(g, [[x - 7, foot - 27], [x, foot - 32], [x + 7, foot - 27]], C.tileDark);
        break;
      case 'basket': /* 货筐 */
        Shadow(g, x, foot, 7, 2);
        P(g, x - 6, foot - 8, 12, 8, C.ink);
        P(g, x - 5, foot - 7, 10, 7, C.woodPale);
        P(g, x - 5, foot - 7, 10, 1, C.woodHi);
        P(g, x - 4, foot - 9, 8, 2, C.leafGold);
        break;
      case 'fence':
        for (i = -12; i <= 12; i += 8) P(g, x + i, foot - 11, 2, 11, C.woodDark);
        P(g, x - 13, foot - 8, 27, 2, C.wood);
        P(g, x - 13, foot - 4, 27, 2, C.wood);
        break;
    }
  }

  /* ---------------- 角色与幻兽 ---------------- */
  function drawHero(g, x, foot) {
    /* 24px Q版主角，背面朝北，背竹编虫篓（养虫记身份） */
    Shadow(g, x, foot, 8, 2.5);
    /* 布鞋与衣摆 */
    P(g, x - 5, foot - 4, 4, 4, C.ink);
    P(g, x + 1, foot - 4, 4, 4, C.ink);
    P(g, x - 4, foot - 3, 2, 3, C.woodDark);
    P(g, x + 2, foot - 3, 2, 3, C.woodDark);
    P(g, x - 7, foot - 16, 14, 13, C.ink);
    P(g, x - 6, foot - 15, 12, 12, C.robe);
    P(g, x - 6, foot - 15, 3, 12, C.robeLight);
    P(g, x + 4, foot - 15, 2, 12, C.robeDark);
    P(g, x - 6, foot - 4, 12, 1, C.robeDark);
    P(g, x - 6, foot - 10, 12, 2, C.sash);
    P(g, x + 3, foot - 10, 4, 2, C.redHi);
    /* 手臂 */
    P(g, x - 8, foot - 14, 2, 6, C.ink);
    P(g, x + 6, foot - 14, 2, 6, C.ink);
    P(g, x - 8, foot - 14, 1, 5, C.skinShade);
    P(g, x + 6, foot - 14, 1, 5, C.skinShade);
    /* 竹编虫篓（醒目） */
    P(g, x - 5, foot - 16, 10, 9, C.ink);
    P(g, x - 4, foot - 15, 8, 7, C.woodPale);
    P(g, x - 4, foot - 15, 8, 1, C.woodHi);
    P(g, x - 4, foot - 13, 8, 1, C.woodDark);
    P(g, x - 4, foot - 11, 8, 1, C.woodDark);
    P(g, x - 1, foot - 14, 2, 4, C.gold);
    /* 大头 Q 版 + 发髻 + 飘带 */
    P(g, x - 6, foot - 26, 12, 11, C.ink);
    P(g, x - 5, foot - 25, 10, 9, C.hair);
    P(g, x - 5, foot - 25, 3, 9, C.inkSoft);
    P(g, x - 3, foot - 29, 6, 4, C.ink);
    P(g, x - 2, foot - 28, 4, 3, C.hair);
    P(g, x - 4, foot - 21, 8, 2, C.red);
    P(g, x - 8, foot - 20, 3, 2, C.redHi);
    P(g, x - 10, foot - 19, 2, 2, C.red);
    P(g, x + 5, foot - 20, 2, 3, C.hair);
  }
  function drawNpc(g, x, foot, robe, robeHi, hair) {
    Shadow(g, x, foot, 7, 2.5);
    P(g, x - 4, foot - 4, 3, 4, C.ink);
    P(g, x + 1, foot - 4, 3, 4, C.ink);
    P(g, x - 6, foot - 16, 12, 13, C.ink);
    P(g, x - 5, foot - 15, 10, 12, robe);
    P(g, x - 5, foot - 15, 2, 12, robeHi);
    P(g, x - 1, foot - 15, 2, 12, C.paperShade);
    P(g, x - 5, foot - 9, 10, 2, C.goldDark);
    P(g, x - 7, foot - 13, 2, 5, C.skin);
    P(g, x + 5, foot - 13, 2, 5, C.skinShade);
    P(g, x - 5, foot - 25, 10, 10, C.ink);
    P(g, x - 4, foot - 24, 8, 8, C.skin);
    P(g, x - 4, foot - 24, 8, 3, hair);
    P(g, x - 5, foot - 23, 2, 5, hair);
    P(g, x + 3, foot - 23, 2, 5, hair);
    P(g, x - 2, foot - 20, 1, 1, C.ink);
    P(g, x + 1, foot - 20, 1, 1, C.ink);
  }
  function drawBug(g, x, foot) {
    Shadow(g, x, foot, 6, 2);
    E(g, x, foot - 5, 6, 4, C.ink);
    E(g, x, foot - 5, 5, 3, C.gold);
    E(g, x - 1, foot - 6, 3, 2, C.goldHi);
    P(g, x - 1, foot - 8, 2, 6, C.inkSoft);
    Line(g, x - 3, foot - 9, x - 5, foot - 12, C.ink);
    Line(g, x + 2, foot - 9, x + 4, foot - 12, C.ink);
    P(g, x - 5, foot - 12, 1, 1, C.red);
    P(g, x + 4, foot - 12, 1, 1, C.red);
    P(g, x - 4, foot - 2, 2, 2, C.ink);
    P(g, x + 2, foot - 2, 2, 2, C.ink);
  }
  function drawButterfly(g, x, y) {
    P(g, x, y, 1, 3, C.ink);
    P(g, x - 3, y - 2, 3, 3, C.goldHi);
    P(g, x + 1, y - 2, 3, 3, C.goldHi);
    P(g, x - 2, y - 1, 1, 1, C.red);
    P(g, x + 2, y - 1, 1, 1, C.red);
  }

  /* ---------------- 顶部框景：师门院墙与月门 ---------------- */
  function drawSectBackdrop(g) {
    /* 师门主殿（L0 地标）：斜向 3/4 屋顶 + 殿身，压在院墙之后不悬空 */
    P(g, 112, 44, 152, 26, C.wall);
    P(g, 112, 44, 152, 4, C.woodDark);
    [122, 160, 200, 246].forEach(function (cx) {
      P(g, cx, 44, 4, 26, C.redDark);
      P(g, cx, 44, 1, 26, C.redHi);
    });
    P(g, 105, 12, 158, 36, C.shadow);
    Poly(g, [[104, 44], [268, 44], [282, 12], [118, 12]], C.ink);
    Poly(g, [[106, 42], [266, 42], [280, 14], [120, 14]], C.tileDark);
    for (var x = 122; x < 280; x += 8) Line(g, x, 14, x - 14, 42, C.tileHi);
    for (var r = 20; r < 42; r += 7) Line(g, 120 + (42 - r) * .5, r, 280 - (42 - r) * .5, r, C.tileDark);
    P(g, 116, 10, 166, 4, C.ink);
    P(g, 118, 10, 162, 2, C.tileRidge);
    P(g, 188, 4, 12, 6, C.gold);
    P(g, 104, 42, 164, 2, C.tileRidge);
    /* 院墙：青瓦墙帽 + 米墙砖纹 + 木柱，左右对称 */
    function wallSeg(wx, ww) {
      P(g, wx - 3, 48, ww + 6, 24, C.shadow);
      P(g, wx, 46, ww, 22, C.ink);
      P(g, wx + 1, 47, ww - 2, 20, C.wall);
      P(g, wx + 1, 63, ww - 2, 4, C.wallShade);
      for (var bx = wx + 6; bx < wx + ww - 4; bx += 14) {
        P(g, bx, 52, 1, 5, C.wallShade);
        P(g, bx + 7, 58, 1, 5, C.wallShade);
      }
      P(g, wx - 2, 42, ww + 4, 5, C.ink);
      P(g, wx - 1, 43, ww + 2, 3, C.tileDark);
      for (var tx = wx; tx < wx + ww; tx += 7) P(g, tx, 43, 1, 3, C.tileHi);
      P(g, wx - 1, 42, ww + 2, 1, C.tileRidge);
      [wx + 2, wx + ww - 5].forEach(function (px) {
        P(g, px, 44, 3, 24, C.woodDark);
        P(g, px, 44, 1, 24, C.woodHi);
      });
    }
    wallSeg(22, 128);
    wallSeg(210, 128);
    /* 月门：厚门框 + 门槛 + 门钉 */
    E(g, 180, 60, 24, 24, C.ink);
    E(g, 180, 60, 21, 21, C.wall);
    E(g, 180, 60, 18, 18, C.tileDark);
    E(g, 180, 68, 15, 15, C.woodDark);
    E(g, 180, 70, 13, 13, C.soil);
    P(g, 164, 80, 32, 3, C.stoneDark);
    P(g, 164, 80, 32, 1, C.stoneHi);
    /* 三级石阶 */
    for (var s = 0; s < 3; s++) {
      P(g, 154 + s * 2, 82 + s * 5, 52 - s * 4, 5, C.stoneDark);
      P(g, 154 + s * 2, 82 + s * 5, 52 - s * 4, 1, C.stoneHi);
    }
    /* 旗幡 */
    [136, 224].forEach(function (fx) {
      P(g, fx, 30, 2, 36, C.woodDark);
      P(g, fx + 2, 34, 8, 18, C.red);
      P(g, fx + 3, 36, 6, 1, C.goldHi);
      P(g, fx + 2, 52, 8, 2, C.goldDark);
    });
  }

  /* ---------------- 主场景装配 ---------------- */
  function render() {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;

    drawGround(g);
    drawRiver(g);
    drawSectBackdrop(g);

    var entries = [];
    function add(y, fn) { entries.push({ y: y, fn: fn }); }

    /* 月门前石灯与广场入口树列 */
    add(98, function () { drawProp(g, 'lamppost', 146, 98); });
    add(98, function () { drawProp(g, 'lamppost', 214, 98); });
    add(170, function () { drawTree(g, { x: 38, y: 182, h: 52, rx: 22, ry: 16, autumn: true, seed: 21, pal: [C.leafRust, C.leafOrange, C.leafGold] }); });
    add(170, function () { drawTree(g, { x: 322, y: 182, h: 50, rx: 21, ry: 15, autumn: true, seed: 31, pal: [C.leafGreenDark, C.leafGreen, C.leafGreenHi] }); });
    /* 市集摊位非对称编排，留出通向井台的自然动线 */
    add(182, function () { drawStall(g, { x: 98, y: 182, w: 44, col: C.red }); });
    add(200, function () { drawStall(g, { x: 264, y: 200, w: 44, col: C.indigo }); });
    add(214, function () { drawNpc(g, 146, 214, C.robe, C.robeLight, C.hair); });
    add(222, function () { drawWell(g, 180, 222); });
    add(228, function () { drawStele(g, 146, 228); });
    add(232, function () { drawNpc(g, 216, 232, C.redDark, C.red, C.hair); });
    add(244, function () { drawStall(g, { x: 260, y: 244, w: 40, col: C.red }); });
    add(254, function () { drawStall(g, { x: 96, y: 254, w: 40, col: C.indigo }); });
    add(266, function () { drawProp(g, 'basket', 138, 266); });
    add(266, function () { drawProp(g, 'basket', 224, 266); });
    add(272, function () { drawNpc(g, 180, 272, C.indigo, C.indigoHi, C.woodDark); });
    add(278, function () { drawProp(g, 'lamppost', 136, 278); });
    add(278, function () { drawProp(g, 'lamppost', 224, 278); });

    /* 主街两侧：左虫坊、右商铺（L1 主建筑） */
    add(300, function () {
      drawBuilding(g, { x: 88, y: 392, w: 78, wallH: 22, roofH: 40, accent: C.red, sign: '虫坊', crates: true });
    });
    add(300, function () {
      drawBuilding(g, { x: 272, y: 392, w: 78, wallH: 22, roofH: 40, accent: C.indigo, sign: '百草堂', crates: true });
    });
    /* 虫坊前置主题道具（不再藏角落） */
    add(396, function () { drawProp(g, 'cage', 46, 396); });
    add(400, function () { drawProp(g, 'jar', 62, 400); });
    add(402, function () { drawProp(g, 'tray', 80, 402); });
    add(408, function () { drawTree(g, { x: 128, y: 408, h: 40, rx: 16, ry: 12, autumn: false, seed: 41 }); });
    add(410, function () { drawProp(g, 'hive', 314, 410); });
    add(412, function () { drawProp(g, 'net', 334, 412); });
    add(414, function () { drawProp(g, 'fence', 294, 414); });
    add(420, function () { drawProp(g, 'lamppost', 136, 420); });
    add(420, function () { drawProp(g, 'lamppost', 224, 420); });

    /* 前景：主角 + 幻兽 + 蝴蝶 + 河岸植被 */
    add(448, function () { drawTree(g, { x: 36, y: 464, h: 52, rx: 22, ry: 16, autumn: true, seed: 55, pal: [C.leafRust, C.leafOrange, C.leafGold] }); });
    add(464, function () { drawBamboo(g, 324, 470, 44); });
    add(462, function () { drawHero(g, 180, 462); });
    add(466, function () { drawBug(g, 202, 466); });
    add(450, function () { drawButterfly(g, 74, 446); });
    add(452, function () { drawButterfly(g, 82, 452); });
    add(454, function () { drawButterfly(g, 288, 448); });

    entries.sort(function (a, b) { return a.y - b.y; });
    entries.forEach(function (e) { e.fn(); });

    /* 屋檐灯笼暖光（统一左上光下的局部暖点，不破坏色板） */
    [92, 128, 232, 268].forEach(function (lx) {
      E(g, lx, 362, 8, 6, C.lanternGlow);
    });

    return c;
  }

  var canvas = null;
  global.V3_S0 = {
    W: W, H: H,
    getCanvas: function () { if (!canvas) canvas = render(); return canvas; },
    /* 指标核对：留白率 / 色板 / 建筑体量 */
    stats: function () {
      var g = this.getCanvas().getContext('2d');
      var d = g.getImageData(0, 0, W, H).data;
      var colors = {}, total = W * H;
      for (var i = 0; i < d.length; i += 4) {
        var k = ((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]).toString(16);
        colors[k] = (colors[k] || 0) + 1;
      }
      return { w: W, h: H, colors: Object.keys(colors).length,
               heroH: V.HERO_H, tile: V.TILE, roofRatio: 40 / 68 };
    }
  };
})(window);
