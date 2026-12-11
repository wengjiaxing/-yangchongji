/* =========================================================================
   g3d-demo.js — 3D 样板验证（?g3d=1 开启）
   目的：把主角与第一栋房子从「面片 billboard」替换为真 3D 模型 (GLB)，
   加上程序化走路动画，放进现有吉卜力场景，直观比对风格/比例/性能。
   不改 scene3d.js 主体：加载完成后从外部覆盖 __scene3d 的对象。
   ========================================================================= */
(function () {
  'use strict';
  var params = new URLSearchParams(location.search);
  if (params.get('g3d') !== '1') return;                 // 仅样板模式启用

  var S = null;
  function boot() {
    S = window.__scene3d;
    if (!S || !S.scene) { setTimeout(boot, 80); return; }
    if (!window.THREE || !THREE.GLTFLoader) { console.warn('[g3d] GLTFLoader 未就绪，重试'); setTimeout(boot, 80); return; }
    start();
  }

  var loader = null;
  var hero3d = null, house3d = null;
  var heroAnkle = 0, walkT = 0, lastPos = null, lastFacing = -Math.PI / 2;  // 默认背对镜头
  var MODEL_HERO = 'assets/g3d/hero.glb';
  // 新版房子（house3 水彩素材生成，风格更接近绘本）；?house=old 回退旧石屋
  var MODEL_HOUSE = new URLSearchParams(location.search).get('house') === 'old'
    ? 'assets/g3d/house.glb' : 'assets/g3d/house_new.glb';

  // 把模型等比缩放到指定世界高度，并把脚底对齐到 y=0。
  // 用几何体顶点直接算包围盒：AI 模型的 skin/morph 会让 Box3.setFromObject 返回 NaN。
  function rawBounds(obj) {
    var min = new THREE.Vector3(Infinity, Infinity, Infinity);
    var max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    obj.updateWorldMatrix(true, true);
    obj.traverse(function (n) {
      if (!n.isMesh || !n.geometry || !n.geometry.attributes.position) return;
      var p = n.geometry.attributes.position;
      var v = new THREE.Vector3();
      for (var i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(n.matrixWorld);
        if (v.x < min.x) min.x = v.x; if (v.y < min.y) min.y = v.y; if (v.z < min.z) min.z = v.z;
        if (v.x > max.x) max.x = v.x; if (v.y > max.y) max.y = v.y; if (v.z > max.z) max.z = v.z;
      }
    });
    return { min: min, max: max, size: new THREE.Vector3().subVectors(max, min) };
  }
  function fitModel(obj, targetH) {
    var b = rawBounds(obj);
    var h = Math.max(1, b.size.y);
    var s = targetH / h;
    obj.scale.multiplyScalar(s);
    // 缩放后顶点世界 y 也缩放了，脚底归零
    var b2 = rawBounds(obj);
    obj.position.y -= b2.min.y;
    return { w: b.size.x * s, h: targetH, d: b.size.z * s };
  }

  function loadGLB(url, cb) {
    if (!loader) loader = new THREE.GLTFLoader();
    loader.load(url, function (gltf) {
      var obj = gltf.scene;
      obj.traverse(function (n) {
        if (n.isMesh) {
          n.castShadow = true; n.receiveShadow = true;
          n.frustumCulled = false;   // AI 模型包围盒可能含 NaN，关闭剔除避免整模型消失
        }
      });
      cb(obj, gltf.animations || []);
    }, undefined, function (e) { console.warn('[g3d] 加载失败 ' + url, e); });
  }

  function start() {
    var scene = S.scene;

    // ---- 地表水彩纹理：仅样板模式覆盖地面材质 ----
    new THREE.TextureLoader().load('assets/g3d/ground-watercolor.jpg', function (tex) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(14, 10);
      tex.colorSpace = THREE.SRGBColorSpace;
      // 找到最大的水平面（地面）
      var ground = null;
      scene.traverse(function (n) {
        if (n.isMesh && n.geometry && n.geometry.type === 'PlaneGeometry'
            && n.geometry.parameters && n.geometry.parameters.width > 1000) ground = n;
      });
      if (ground && ground.material) {
        window.__g3d = window.__g3d || {};
        window.__g3d.groundTex = tex;
        ground.material.map = tex;
        ground.material.needsUpdate = true;
        console.log('[g3d] 地表纹理已应用');
      }
    });

    // ---- 主角 3D：覆盖面片 hero ----
    loadGLB(MODEL_HERO, function (obj, anims) {
      // 高度统一从 SCALE 标准取（1 人高 = 16 世界单位），不再写死
      var HERO_TARGET_H = (window.SCALE && SCALE.human) || 16;
      var d = fitModel(obj, HERO_TARGET_H);
      // 不套 Group：直接操作模型本体，避免非标准原点导致的位移错位
      obj.rotation.y = -Math.PI / 2;   // 初始：背对镜头
      var baseRotY = obj.rotation.y;
      hero3d = { root: obj, model: obj, baseY: obj.position.y, targetH: HERO_TARGET_H,
                 baseRotY: baseRotY, anims: anims,
                 mixer: anims.length ? new THREE.AnimationMixer(obj) : null };
      obj.userData.g3d = 'hero';
      scene.add(obj);
      if (S.hero) S.hero.visible = false;        // 隐藏原面片角色
      window.__g3d = window.__g3d || {};
      window.__g3d.hero = hero3d;
      console.log('[g3d] hero 已加载', d);
    });

    // ---- 第一栋房子 3D：覆盖对应面片 ----
    loadGLB(MODEL_HOUSE, function (obj, anims) {
      var d = fitModel(obj, (window.SCALE && SCALE.house) || 40);   // 房子高度取标准 40
      var target = S.billboards && S.billboards[0];
      if (target) {
        obj.position.x = target.position.x;
        obj.position.z = target.position.z;
        target.visible = false;                  // 隐藏原面片房子
      } else {
        obj.position.set(22 * 16, 0, 22 * 16);
      }
      obj.userData.g3d = 'house';
      scene.add(obj);
      house3d = obj;
      window.__g3d = window.__g3d || {};
      window.__g3d.house = house3d;
      console.log('[g3d] house 已加载', d);
    });

    // ---- 每帧同步：位置、朝向、程序化走路动画 ----
    function tick() {
      requestAnimationFrame(tick);
      if (hero3d) {
        var pl = S.getPlayer();
        var root = hero3d.root;      // facing 组：位置 + 世界朝向
        var model = hero3d.model;    // 模型本体：脚底对齐 + 走路起伏
        root.position.x = pl.x;
        root.position.z = pl.z;
        // 用位置差推断世界行进方向
        if (!lastPos) lastPos = { x: pl.x, z: pl.z };
        var dx = pl.x - lastPos.x, dz = pl.z - lastPos.z;
        var moving = (dx * dx + dz * dz) > 0.0001;
        if (moving) {
          root.rotation.y = Math.atan2(dx, dz) + Math.PI;
          lastFacing = root.rotation.y;
        } else if (lastFacing !== null) {
          root.rotation.y = lastFacing;   // 静止保持上一次朝向
        }
        lastPos = { x: pl.x, z: pl.z };

        // 程序化走路：无骨骼时整体起伏（脚底 baseY 已在 fitModel 对齐）
        if (hero3d.mixer) {
          hero3d.mixer.update(1 / 60);
        } else {
          if (moving) {
            walkT += 0.28;
            var bob = hero3d.targetH * 0.04;   // 起伏 = 身高 4%，随标准缩放自动适配
            model.position.y = hero3d.baseY + Math.abs(Math.sin(walkT)) * bob;
          } else {
            model.position.y = hero3d.baseY;
          }
        }
      }
    }
    tick();
  }

  // 等 three + scene3d 就绪
  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot);
})();
