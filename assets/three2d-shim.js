/* =========================================================================
   assets/three2d-shim.js — Three.js 最小 2D 兼容垫片
   -------------------------------------------------------------------------
   彻底转 2D 顶视像素引擎后，rpg.js 中关于幻兽 / BOSS / 掉落 / 传送门 / 店面
   NPC 的可见对象仍以 THREE.* 描述。本垫片把这些类映射为轻量 2D 场景节点，
   由 scene2d-pixel.js 递归绘制，从而做到 rpg.js 零改动、玩法零回归。
   ========================================================================= */
(function () {
  'use strict';
  function Vec3(x, y, z) {
    this.x = x || 0; this.y = y || 0; this.z = z || 0;
  }
  Vec3.prototype.set = function (x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; return this; };
  Vec3.prototype.copy = function (v) { return this.set(v.x, v.y, v.z); };
  Vec3.prototype.clone = function () { return new Vec3(this.x, this.y, this.z); };

  function Node() {
    this.children = [];
    this.position = new Vec3();
    this.rotation = new Vec3();
    this.scale = new Vec3(1, 1, 1);
    this.userData = {};
    this.visible = true;
    this.frustumCulled = true;
    this.parent = null;
  }
  Node.prototype.add = function (child) {
    if (!child) return this;
    if (child.parent) child.parent.remove(child);
    child.parent = this;
    this.children.push(child);
    return this;
  };
  Node.prototype.remove = function (child) {
    var i = this.children.indexOf(child);
    if (i >= 0) { this.children.splice(i, 1); child.parent = null; }
    return this;
  };
  Node.prototype.traverse = function (fn) {
    fn(this);
    for (var i = 0; i < this.children.length; i++) this.children[i].traverse(fn);
  };

  function Group() { Node.call(this); }
  Group.prototype = Object.create(Node.prototype);
  Group.prototype.constructor = Group;

  function Mesh(geometry, material) {
    Node.call(this);
    this.geometry = geometry || null;
    this.material = material || null;
  }
  Mesh.prototype = Object.create(Node.prototype);
  Mesh.prototype.constructor = Mesh;

  function Geom(type, args) { this.type = type; this.args = args || []; }
  function PlaneGeometry(w, h) { Geom.call(this, 'PlaneGeometry', [w, h]); }
  function RingGeometry(ri, ro, seg) { Geom.call(this, 'RingGeometry', [ri, ro, seg]); }
  function CylinderGeometry(rt, rb, h, seg) { Geom.call(this, 'CylinderGeometry', [rt, rb, h, seg]); }
  function SphereGeometry(r, ws, hs) { Geom.call(this, 'SphereGeometry', [r, ws, hs]); }
  function ConeGeometry(r, h, seg) { Geom.call(this, 'ConeGeometry', [r, h, seg]); }
  [PlaneGeometry, RingGeometry, CylinderGeometry, SphereGeometry, ConeGeometry].forEach(function (G) {
    G.prototype = Object.create(Geom.prototype);
    G.prototype.constructor = G;
  });

  function Texture(image) {
    this.image = image || null;
    this.needsUpdate = false;
    this.repeat = { x: 1, y: 1, set: function (x, y) { this.x = x; this.y = y; } };
    this.offset = { x: 0, y: 0, set: function (x, y) { this.x = x; this.y = y; } };
    this.wrapS = 0; this.wrapT = 0;
    this.magFilter = 0; this.minFilter = 0;
    this.generateMipmaps = false;
    this.colorSpace = '';
  }
  Texture.prototype.clone = function () { return new Texture(this.image); };
  function CanvasTexture(canvas) { Texture.call(this, canvas); }
  CanvasTexture.prototype = Object.create(Texture.prototype);
  CanvasTexture.prototype.constructor = CanvasTexture;

  function Color(v) {
    this.value = (v && typeof v === 'object' && v.value !== undefined) ? v.value : (v !== undefined ? v : 0xffffff);
  }
  Color.prototype.copy = function (c) { this.value = (c && typeof c === 'object' && c.value !== undefined) ? c.value : c; return this; };
  Color.prototype.set = function (v) { return this.copy(v); };
  Color.prototype.setHex = function (v) { this.value = v; return this; };
  Color.prototype.getHex = function () {
    return typeof this.value === 'string' ? parseInt(this.value.replace('#', ''), 16) : (this.value >>> 0);
  };
  Color.prototype.getStyle = function () {
    return typeof this.value === 'string' ? this.value : hexColor(this.value);
  };
  Color.prototype.toString = function () { return this.getStyle(); };
  Color.prototype.clone = function () { return new Color(this.value); };
  function hexColor(c) {
    if (typeof c === 'string') return c;
    return '#' + ('000000' + (c >>> 0).toString(16)).slice(-6);
  }

  function Material(opts) {
    var o = opts || {};
    this.color = new Color(o.color !== undefined ? o.color : 0xffffff);
    this.map = o.map || null;
    this.transparent = !!o.transparent;
    this.opacity = o.opacity !== undefined ? o.opacity : 1;
    this.side = o.side || 0;
    this.depthWrite = o.depthWrite !== false;
    this.alphaTest = o.alphaTest || 0;
    this.wireframe = !!o.wireframe;
  }
  function MeshBasicMaterial(opts) { Material.call(this, opts); }
  function MeshLambertMaterial(opts) { Material.call(this, opts); }
  MeshBasicMaterial.prototype = Object.create(Material.prototype);
  MeshLambertMaterial.prototype = Object.create(Material.prototype);

  window.THREE = {
    Vector3: Vec3, Group: Group, Mesh: Mesh,
    PlaneGeometry: PlaneGeometry, RingGeometry: RingGeometry,
    CylinderGeometry: CylinderGeometry, SphereGeometry: SphereGeometry, ConeGeometry: ConeGeometry,
    Texture: Texture, CanvasTexture: CanvasTexture,
    MeshBasicMaterial: MeshBasicMaterial, MeshLambertMaterial: MeshLambertMaterial,
    Color: Color,
    DoubleSide: 2, FrontSide: 0, BackSide: 1,
    NearestFilter: 1003, LinearFilter: 1006,
    RepeatWrapping: 1000, ClampToEdgeWrapping: 1001,
    SRGBColorSpace: 'srgb'
  };
})();
