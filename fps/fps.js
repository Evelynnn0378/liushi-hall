// 流石闪击第一人称：枪、手、开火、墨镜灵成像。地图、行走与碰撞来自流石会馆网站引擎（window.__H）。
{
const HERE = new URL('.', document.currentScript.src).href, VER = new URL(document.currentScript.src).search;   // VER：换版本时素材一起换，不吃旧缓存
const $ = id => document.getElementById(id), stage = $('stage'), canvas = $('world');
const VM_POS = [.13, -.225, -.36], EYE = .058, ADS_POS = [0, -.177, .0585 - .058], LOW = -.42;   // 枪握把相对眼睛的位置（米）
const CLIP = 30, LOAD = 2.05;                                                     // 弹匣容量，换弹用时（秒）
const SHOT = .125, FLASH = 1 / 24, MAGS = [2, 3];                   // 电影：24 帧里每 3 帧一发，火光亮 1 帧
const touch = navigator.maxTouchPoints > 0 && matchMedia('(pointer:coarse)').matches;
let T, W, C, vm, playing = false, firing = false, aiming = false, thermal = 0, FOV = 73, mag = 2, panel = false;
const heat = { value: 0 }, hole = { value: null };                         // hole：开镜时镜片范围（像素），枪在这里镂空

// ---------- 灵成像（墨镜）：场景按材质压成灰度，只有带灵力的东西是红黄色。照电影 2:17。
const GREY = { leaf: .56, grass: .40, moss: .36, bark: .50, treeWood: .52, treeTwigs: .5, treeVeil: .56, treeFrost: .6,
  stone: .19, joint: .10, rock: .24, carving: .22, earth: .20, water: .12, tile: .33, ridge: .26, bronze: .17, brass: .2,
  red: .42, timber: .40, beam: .38, edge: .42, teal: .36, paper: .5, woodfloor: .3, windowpaper: .52, flame: .6 };
const THERMAL = `
 { vec3 c0 = gl_FragColor.rgb; float l0 = dot(c0, vec3(.299,.587,.114));
   float g0 = hBase + (l0 - .34) * hGain;
   #ifdef USE_FOG
     g0 = mix(g0, .47, 1. - exp(-pow(vFogDepth / 95., 1.6)));
   #endif
   vec3 t0 = hBase > 1.5 ? vec3(1., .28 + .6 * l0, .04) : clamp(g0, .03, .95) * vec3(.985, 1., .985);
   gl_FragColor.rgb = mix(c0, t0, heatOn); }`;
function patch(m, base, gain = .42, cut = false, own = '') {                // own：自己的灵成像颜色（写进 t0）
  if (!m || m.userData.heat) return m;
  m.userData.heat = true;
  const old = m.onBeforeCompile, key = String(old);
  m.onBeforeCompile = function (s, r) {
    old?.call(m, s, r);
    s.uniforms.heatOn = heat; s.uniforms.hBase = { value: base }; s.uniforms.hGain = { value: gain };
    if (cut) s.uniforms.hole = hole;
    const end = s.fragmentShader.lastIndexOf('}');
    s.fragmentShader = 'uniform float heatOn,hBase,hGain;\n' + (cut ? 'uniform vec3 hole;\n' : '') + s.fragmentShader.slice(0, end) + (cut ? ' if (hole.z > 0. && distance(gl_FragCoord.xy, hole.xy) < hole.z) discard;' : '') + (own ? THERMAL.replace('gl_FragColor.rgb = mix(', own + '\n   gl_FragColor.rgb = mix(') : THERMAL) + '\n}';
  };
  m.customProgramCacheKey = () => key + '|heat' + (cut ? '|cut' : '') + own;
  m.needsUpdate = true;
  return m;
}
const skies = new WeakMap(); let grey;
function setThermal(on) {
  thermal = on ? 1 : 0; heat.value = thermal;
  $('mode').innerHTML = '<kbd>Q</kbd>' + (on ? '灵成像：开' : '灵成像：关'); $('mode').classList.toggle('on', !!on);
  if (!W) return;
  if (on) { if (W.scene.background !== grey) skies.set(W, W.scene.background); W.scene.background = grey; }
  else if (skies.get(W)) W.scene.background = skies.get(W);
  W.invalidate(true);
}

// ---------- 枪和手 ----------
const b64 = (s, A) => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return new A(b.buffer); };
async function buildGun() {
  hole.value = new T.Vector3();
  const data = await (await fetch(HERE + 'vm.json' + VER)).json(), load = new T.TextureLoader();
  const tex = (u, srgb = true) => { const t = load.load(HERE + u + VER, () => W.invalidate()); if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .01, 12), root = new T.Group(), kick = new T.Group();
  scene.add(root); root.add(kick);
  const sky = new T.HemisphereLight(0xffffff, 0x777766, 1.6), sun = new T.DirectionalLight(0xffffff, 1.6), pop = new T.PointLight(0xffc04a, 0, 3, 1.6);
  scene.add(sky, sun, sun.target, pop);
  const armTex = tex('arm.jpg'); armTex.flipY = true;
  let bolt, armL; const left = new T.Group(), mag = new T.Group(); kick.add(left, mag);
  for (const d of data) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(b64(d.pos, Float32Array), 3));
    g.setAttribute('normal', new T.BufferAttribute(b64(d.nor, Int8Array), 3, true));
    if (d.uv) g.setAttribute('uv', new T.BufferAttribute(b64(d.uv, Float32Array), 2));
    g.setIndex(new T.BufferAttribute(b64(d.idx, Uint32Array), 1));
    const arm = d.name[0] === 'a';
    if (d.pos2) { g.morphAttributes.position = [new T.BufferAttribute(b64(d.pos2, Float32Array), 3)]; g.morphAttributes.normal = [new T.BufferAttribute(b64(d.nor2, Int8Array), 3, true)]; }
    const m = new T.MeshStandardMaterial({ roughness: d.rough, metalness: 0, side: T.DoubleSide, map: arm ? armTex : null });
    if (!arm) m.color.setRGB(...d.color).multiplyScalar(1.25);
    const lum = d.color[0] * .3 + d.color[1] * .6 + d.color[2] * .1;
    patch(m, arm ? .60 : .055 + lum * 1.1, arm ? .5 : .22, true);
    const o = new T.Mesh(g, m); o.frustumCulled = false; (d.name === 'armL' ? left : d.name === 'mag' ? mag : kick).add(o);
    if (d.name === 'bolt') bolt = o; if (d.name === 'armL') armL = o;
  }
  const add = u => new T.MeshBasicMaterial({ map: tex(u), transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false });
  const flash = new T.Group(); flash.position.set(0, .113, -.405); kick.add(flash);
  const L = .6, H = .235, fm = [add('flashA.png'), add('flashB.png')], blades = [];
  for (const s of [-1, 1]) {
    const g = new T.PlaneGeometry(L, H); g.rotateY(Math.PI / 2); g.rotateZ(s * Math.PI / 4); g.translate(0, 0, -L / 2);
    const o = new T.Mesh(g, fm[0]); flash.add(o); blades.push(o);
  }
  const star = new T.Mesh(new T.PlaneGeometry(.23, .23), add('flashS.png')); star.position.z = -.05; flash.add(star); flash.visible = false;
  // 抛壳口：开火那一帧变黑
  const port = new T.Mesh(new T.PlaneGeometry(.095, .019), new T.MeshBasicMaterial({ color: 0x020202, side: T.DoubleSide }));
  port.rotation.y = Math.PI / 2; port.position.set(.0225, .117, -.1295); port.visible = false; kick.add(port);
  vm = { scene, cam, root, kick, sky, sun, pop, flash, blades, fm, star, bolt, port, left, mag, armL, ammo: CLIP, load: -1, rec: 0, age: 1, ads: 0, raise: 0, bob: 0, sx: 0, sy: 0, n: 0, cool: 0 };
}

// ---------- 弹道、弹壳、落点 ----------
let tracers = [], cases = [], puffs = [], geo;
function setupWorldFx() {
  geo = { tr: new T.BoxGeometry(.022, .022, 1), cs: new T.CylinderGeometry(.0056, .0056, .045, 10), pf: new T.SphereGeometry(1, 8, 6) };
  const mt = new T.MeshBasicMaterial({ color: 0xfff1b8, toneMapped: false, fog: false });
  const mc = patch(new T.MeshStandardMaterial({ color: 0x8a6420, roughness: .45, metalness: .3 }), .3);
  for (let i = 0; i < 10; i++) { const m = new T.Mesh(geo.tr, mt); m.visible = false; m.frustumCulled = false; W.scene.add(m); tracers.push({ m, t: 9 }); }
  for (let i = 0; i < 24; i++) { const m = new T.Mesh(geo.cs, mc); m.visible = false; W.scene.add(m); cases.push({ m, t: 9, v: new T.Vector3(), w: new T.Vector3() }); }
  for (let i = 0; i < 14; i++) { const m = new T.Mesh(geo.pf, new T.MeshBasicMaterial({ color: 0xb9b4a4, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; W.scene.add(m); puffs.push({ m, t: 9 }); }
}
const take = a => { a.push(a.shift()); return a[a.length - 1]; };
function cast(o, d, far = 170) {                       // 用网站的碰撞数据求落点；坐标 (东, 北, 高)
  const nav = W.data.navigation, p = [o.x, -o.z, o.y], v = [d.x, -d.z, d.y]; let best = far;
  const box = (a, b, c, e, z0, z1) => {
    let t0 = .3, t1 = best; const lo = [a, b, z0], hi = [c, e, z1];
    for (let k = 0; k < 3; k++) {
      if (Math.abs(v[k]) < 1e-7) { if (p[k] < lo[k] || p[k] > hi[k]) return; continue; }
      let u = (lo[k] - p[k]) / v[k], w = (hi[k] - p[k]) / v[k]; if (u > w) [u, w] = [w, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, w); if (t0 > t1) return;
    }
    best = Math.min(best, t0);
  };
  for (const q of nav.walls) box(q[0], q[1], q[2], q[3], q[4], q[5]);
  for (const q of nav.discs) box(q[0] - q[2] * .85, q[1] - q[2] * .85, q[0] + q[2] * .85, q[1] + q[2] * .85, q[3], q[4]);
  for (let t = .6, last = 0; t < best; last = t, t += Math.max(.25, t * .012)) {
    if (p[2] + v[2] * t < C.ground.terrain(p[0] + v[0] * t, p[1] + v[1] * t)) { best = (t + last) / 2; return { t: best, hit: true }; }
  }
  return { t: best, hit: best < far };
}
function shoot() {
  const cam = W.camera; cam.updateMatrixWorld();
  vm.rec = 1; vm.age = 0; vm.n++; vm.ammo--; showAmmo(); play('shot' + vm.n % 3, .85, .97 + Math.random() * .06);
  const m = vm.fm[vm.n % 2]; for (const b of vm.blades) b.material = m;
  vm.star.rotation.z = Math.random() * 6.3; vm.flash.scale.setScalar(.9 + Math.random() * .2);
  const from = vm.root.position.clone().add(new T.Vector3(0, .113, -.42)).applyMatrix4(cam.matrixWorld);
  const s = aiming ? .0006 : .006, dir = new T.Vector3((Math.random() - .5) * s, (Math.random() - .5) * s, -1).normalize().transformDirection(cam.matrixWorld);
  const h = cast(cam.position, dir), body = hitElf(cam.position, dir, h.t); if (body) { h.t = body; h.hit = false; }
  const end = cam.position.clone().addScaledVector(dir, h.t);
  const tr = take(tracers); tr.a = from; tr.d = end.clone().sub(from); tr.len = tr.d.length(); tr.d.normalize(); tr.t = 0; tr.end = h.hit ? end : null;
  tr.m.lookAt(0, 0, 0); tr.m.position.copy(from); tr.m.lookAt(end);
  const c = take(cases); c.t = 0; c.m.visible = true;
  c.m.position.copy(vm.root.position).add(new T.Vector3(.035, .13, -.12)).applyMatrix4(cam.matrixWorld);
  c.v.set(1.5 + Math.random() * .5, 1.2 + Math.random() * .4, 1.6 + Math.random() * .6).transformDirection(cam.matrixWorld).multiplyScalar(2.6);
  c.w.set(Math.random() * 20, Math.random() * 14, Math.random() * 20);
  const kb = 1 / (1 + vm.ads * (mag - 1)); cam.rotation.x += .0022 * kb; cam.rotation.y += (Math.random() - .5) * .0016 * kb;       // 电影里枪口几乎不上跳
}
function worldFx(dt) {
  for (const t of tracers) {
    if (t.t > 5) continue;
    t.t += dt; const L = Math.min(7, t.len), head = Math.min(t.len, 4 + t.t * 260), tail = Math.max(1.2, head - L);
    if (tail >= t.len - .05 || t.t > .7) { t.m.visible = false; t.t = 9; continue; }
    t.m.visible = head > tail; t.m.scale.z = Math.max(.01, head - tail); t.m.position.copy(t.a).addScaledVector(t.d, (head + tail) / 2);
    if (t.end && head >= t.len) { const p = take(puffs); p.t = 0; p.m.position.copy(t.end); p.m.visible = true; t.end = null; }
  }
  for (const c of cases) {
    if (c.t > 5) continue;
    c.t += dt; c.v.y -= 9.8 * dt; c.m.position.addScaledVector(c.v, dt);
    c.m.rotation.x += c.w.x * dt; c.m.rotation.y += c.w.y * dt; c.m.rotation.z += c.w.z * dt;
    const g = (C.foot ? C.foot[2] : 0) + .008;
    if (c.m.position.y < g) { c.m.position.y = g; c.v.multiplyScalar(.35); c.v.y = Math.abs(c.v.y) < .3 ? 0 : -c.v.y * .6; c.w.multiplyScalar(.4); }
    if (c.t > 4) { c.m.visible = false; c.t = 9; }
  }
  for (const p of puffs) {
    if (p.t > 5) continue;
    p.t += dt; const k = p.t / .45; p.m.scale.setScalar(.05 + .28 * Math.sqrt(k)); p.m.material.opacity = .55 * (1 - k);
    if (k >= 1) { p.m.visible = false; p.t = 9; }
  }
}

// ---------- 靶子：妖精 6-5。动作、表情、分部位伤害来自「妖精6-5_血量与表情」，打死后 2 秒在原地复活 ----------
const TALL = 1.72, BACK = 2, IDLE = 56, SPOT = [2.39, -42.6, .091];                  // 身高（米），复活时间（秒），站好那一帧，位置（东、北、高）
let elf;
async function buildElf() {
  await new Promise((ok, no) => { const e = document.createElement('script'); e.src = HERE + 'elf.js' + VER; e.onload = ok; e.onerror = no; document.head.append(e); });
  const kit = window.__elfKit(T), [glb, map] = await Promise.all([fetch(HERE + 'elf.glb' + VER).then(r => { if (!r.ok) throw Error('妖精载入失败'); return r.arrayBuffer(); }), new T.TextureLoader().loadAsync(HERE + 'elf.jpg' + VER)]);
  map.flipY = false; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const rig = kit.readGLB(glb), box = new T.Group(), hot = (m, t0) => patch(m, 2, 1, false, 't0 = ' + t0 + ';');        // rig 在自己的模型空间里算，box 把它摆进场景
  box.position.set(SPOT[0], SPOT[2], -SPOT[1]); box.rotation.y = Math.atan2(2.76 - SPOT[0], 54.62 + SPOT[1]); box.scale.setScalar(TALL); W.scene.add(box);
  const show = (g, m) => { const o = new T.SkinnedMesh(g, m); o.bindMode = 'detached'; o.bind(rig.skeleton, new T.Matrix4()); o.frustumCulled = false; box.add(o); return o; };
  // 着色同原包（平涂两档明暗），整体亮度和冷暖跟着场景的天光走
  const glow = { value: new T.Color(1, 1, 1) }, skin = new T.MeshBasicMaterial({ map, side: T.DoubleSide, vertexColors: true, toneMapped: false });
  skin.onBeforeCompile = q => {
    q.uniforms.glow = glow;
    q.vertexShader = 'varying vec3 vShade; varying float vGate; attribute float gate;\n' + q.vertexShader.replace('#include <begin_vertex>', 'mat4 BS = skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW;\nvShade = normalize(normalMatrix * mat3(BS) * normal); vGate = gate;\n#include <begin_vertex>');
    q.fragmentShader = `varying vec3 vShade; varying float vGate; uniform vec3 glow; vec3 raw;
      vec3 spiritTone() {
        float l = dot(raw, vec3(.299, .587, .114)), s = (raw.r - raw.b) / max(raw.r, .01);
        float bare = smoothstep(.15, .185, s) * (1. - smoothstep(.36, .40, s)) * smoothstep(.50, .62, raw.r) * step(raw.b, raw.g) * step(.5, vGate);
        if (vGate > 1.5 && vGate < 2.5) bare = 1.;
        float cloth = .045 + .38 * smoothstep(.5, .85, l); if (vGate > 2.5) cloth = .5;
        return vec3(1., mix(cloth, .895, bare), .045);
      }\n` + q.fragmentShader.replace('#include <opaque_fragment>', `raw = pow(max(diffuseColor.rgb, 0.), vec3(1. / 2.2)); vec3 N = normalize(vShade); float l = dot(N, normalize(vec3(-.34, .84, .47)));
      float k = .74 + .17 * smoothstep(-.26, -.16, l) + .14 * smoothstep(.55, .72, l);
      outgoingLight = (outgoingLight * vec3(1.02, 1.02, 1.06) * k * (.86 + .14 * smoothstep(0., .28, abs(N.z))) + vec3(.011, .014, .018)) * glow;
      #include <opaque_fragment>`);
  };
  // 灵成像照电影 3:05–3:14：露出的皮肤黄，头发和衣服红，浅色布料和鞋偏橙。皮肤按「部位 + 贴图颜色」认，gate：1 可能露皮肤，2 五官，3 脚
  const nv = rig.geometry.attributes.position.count, gate = new Float32Array(nv), J = rig.geometry.attributes.skinIndex, Wt = rig.geometry.attributes.skinWeight;
  for (let i = 0; i < nv; i++) {
    let j = 0; for (let k = 1; k < 4; k++) if (Wt.getComponent(i, k) > Wt.getComponent(i, j)) j = k;
    const b = rig.skin.joints[J.getComponent(i, j)], shin = b < 10 && b % 5 === 3, foot = b < 10 && b % 5 < 3;
    gate[i] = i >= nv - 3182 ? 2 : foot ? 3 : shin || (b >= 34 && b <= 36) || (b >= 10 && b <= 31) || (b >= 37 && b <= 58) ? 1 : 0;
  }
  rig.geometry.setAttribute('gate', new T.BufferAttribute(gate, 1));
  show(rig.geometry, hot(skin, 'spiritTone()'));
  // 描边：同原包，眼睛嘴巴那些面片不描
  const n = rig.geometry.attributes.position.count, idx = rig.geometry.index.array, line = new T.BufferGeometry();
  for (const k in rig.geometry.attributes) if (k !== 'color') line.setAttribute(k, rig.geometry.attributes[k]);
  line.setIndex(new T.BufferAttribute(idx.slice(0, idx.findIndex(v => v >= n - 3182)), 1));
  const ink = new T.MeshBasicMaterial({ side: T.BackSide, color: 0x1b1c1c, toneMapped: false });
  ink.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * .00082 * (position.y>.801 && position.y<.90 && abs(position.x)<.05 && position.z>.012 ? .08 : 1.);'); };
  show(line, hot(ink, 'vec3(1., .05, .04)'));
  const pools = kit.paints.map(([, color, opacity]) => { const o = new T.InstancedMesh(kit.sphere, hot(new T.MeshBasicMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity === 1, fog: false }), 'vec3(.99, .97, .76)'), 700); o.count = 0; o.frustumCulled = false; box.add(o); return o; });
  // 脚下的影子
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#0009'); gr.addColorStop(.45, '#0004'); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const shade = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), patch(new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), .05, .1)); box.add(shade);
  // 血条：街机模式才有
  const bar = new T.Group(), strip = (w, h, c, z, o = 1) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c, toneMapped: false, fog: false, transparent: o < 1, opacity: o })); m.position.z = z; bar.add(m); return m; };
  strip(.74, .085, 0x0c100e, 0, .75); const fill = strip(.70, .045, 0xd8512a, .004); bar.visible = false; W.scene.add(bar);
  elf = { kit, rig, box, glow, fall, pools, shade, bar, fill, shots: [], ops: [], f: IDLE, drawn: -9, id: 0, hp: kit.maxHP, dead: 0, inv: new T.Matrix4(), tmp: new T.Matrix4(), at: new T.Vector3(...[SPOT[0], SPOT[2], -SPOT[1]]) };
  poseElf(); W.invalidate(true);
}
// 倒地节奏照电影 2:04（最后一枪 124.40 秒，后背着地 124.87 秒，手脚停稳 125.40 秒）：把原动作的时间轴压到 0.18 秒反应、0.5 秒着地、1 秒停稳
function fall(zone, t) {
  const D = elf.kit.profiles[zone][0], k = [[0, 0], [5.4, D], [15, D + 25], [30, D + 50]];
  for (let i = 1; i < 4; i++) if (t <= k[i][0]) return k[i - 1][1] + (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]) * (k[i][1] - k[i - 1][1]);
  return D + 20 + t;
}
function poseElf() {
  const e = elf, { rig, kit } = e, end = e.dead ? e.shots.at(-1) : null; rig.rig(end ? end.f + fall(end.zone, e.f - end.f) : e.f, e.shots); e.drawn = e.f;
  for (const o of e.pools) o.count = 0;
  e.ops = e.ops.filter(o => o.hi > e.f);
  for (const op of e.ops) { const st = kit.state(op, e.f, rig), o = e.pools[op.paint]; if (st && o.count < 700) o.setMatrixAt(o.count++, e.tmp.compose(...st)); }
  for (const o of e.pools) o.instanceMatrix.needsUpdate = true;
  const hip = rig.at(64), chest = rig.at(61), lie = Math.min(1, Math.hypot(chest.x - hip.x, chest.z - hip.z) / .2);
  e.shade.position.set((hip.x + chest.x) / 2, .003, (hip.z + chest.z) / 2); e.shade.rotation.y = Math.atan2(chest.x - hip.x, chest.z - hip.z) * lie; e.shade.scale.set(.52 + .1 * lie, 1, .46 + .6 * lie);
}
function tickElf(dt) {
  const e = elf; if (!e) return; const cam = W.camera; e.f += dt * 30;
  if (e.dead && performance.now() - e.dead > BACK * 1000) { e.shots = []; e.ops = []; e.f = IDLE; e.drawn = -9; e.hp = e.kit.maxHP; e.dead = 0; }
  const a = W.skyLight, b = W.sun, lit = n => 1.1 * (1 - Math.exp(-1.2 * (a.color[n] * a.intensity * .6 + b.color[n] * b.intensity * .5))); e.glow.value.setRGB(lit('r'), lit('g'), lit('b'));
  // 离得远、背对着、或只是站着呼吸时少算
  const far = cam.position.distanceTo(e.at), hurt = e.shots.length && e.f - e.shots.at(-1).f < 60;
  if (hurt || (far < 90 && e.f - e.drawn > .95) || e.drawn < 0) poseElf();
  e.bar.visible = !real && !e.dead && far < 90;
  if (e.bar.visible) {
    const top = e.rig.at(35).multiplyScalar(TALL).applyAxisAngle(cam.up, e.box.rotation.y).add(e.at), k = e.hp / e.kit.maxHP;
    e.bar.position.set(top.x, top.y + .42, top.z); e.bar.quaternion.copy(cam.quaternion); e.bar.scale.setScalar(Math.max(1, far / 14)); e.fill.scale.x = Math.max(.001, k); e.fill.position.x = -.35 * (1 - k);
  }
  // 活着时挡路，不能从他身上穿过去
  if (!e.dead && C.mode === 'walk' && C.foot) {
    const x = C.foot[0] - SPOT[0], y = C.foot[1] - SPOT[1], d = Math.hypot(x, y);
    if (d < .5 && d > .001) { C.foot[0] = SPOT[0] + x / d * .5; C.foot[1] = SPOT[1] + y / d * .5; cam.position.x = C.foot[0]; cam.position.z = -C.foot[1]; }
  }
}
function hitElf(o, d, far) {                                // 子弹和当前姿势的每个三角面求交，返回命中距离
  const e = elf; if (!e || e.dead) return 0;
  const to = e.at.clone().setY(e.at.y + .8).sub(o), along = to.dot(d); if (along < 0 || to.lengthSq() - along * along > 1.7) return 0;
  e.box.updateMatrixWorld(); e.inv.copy(e.box.matrixWorld).invert();
  const p = o.clone().applyMatrix4(e.inv), v = d.clone().transformDirection(e.inv), S = e.rig.skinned, I = e.rig.geometry.index.array; let best = far / TALL, face = -1;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ax = S[a], ay = S[a + 1], az = S[a + 2], ux = S[b] - ax, uy = S[b + 1] - ay, uz = S[b + 2] - az, wx = S[c] - ax, wy = S[c + 1] - ay, wz = S[c + 2] - az;
    const hx = v.y * wz - v.z * wy, hy = v.z * wx - v.x * wz, hz = v.x * wy - v.y * wx, det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-12) continue;
    const sx = p.x - ax, sy = p.y - ay, sz = p.z - az, q = (sx * hx + sy * hy + sz * hz) / det; if (q < 0 || q > 1) continue;
    const kx = sy * uz - sz * uy, ky = sz * ux - sx * uz, kz = sx * uy - sy * ux, w = (v.x * kx + v.y * ky + v.z * kz) / det; if (w < 0 || q + w > 1) continue;
    const t = (wx * kx + wy * ky + wz * kz) / det; if (t > 0 && t < best) { best = t; face = i; }
  }
  if (face < 0) return 0;
  const point = p.clone().addScaledVector(v, best);
  const h = e.kit.pick(e.rig, { ray: { direction: v }, intersectObject: () => [{ point, face: { a: I[face], b: I[face + 1], c: I[face + 2] } }] });
  h.f = e.f; e.shots.push(h); e.ops.push(...e.kit.burst(h, ++e.id).filter(o => o.name !== '弹道'));
  const st = e.kit.life(e.shots); e.hp = st.hp; if (st.fatal) e.dead = performance.now();
  return best * TALL;
}

// ---------- 声音（自己合成的，首次点击或按键后才能出声） ----------
let ac, bank = {}, out;
function audio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ac.createDynamicsCompressor(); out.threshold.value = -12; out.ratio.value = 5; const g = ac.createGain(); g.gain.value = .8; out.connect(g).connect(ac.destination);
  for (const n of ['shot0', 'shot1', 'shot2', 'empty', 'magout', 'magin'])
    fetch(HERE + n + '.mp3' + VER).then(r => r.arrayBuffer()).then(b => new Promise((y, z) => ac.decodeAudioData(b, y, z))).then(b => bank[n] = b).catch(() => {});
}
function play(n, vol = 1, rate = 1) {
  if (!ac || !bank[n]) return; const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = bank[n]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(out); s.start();
}

// ---------- 弹量和换弹：左手离开护手 → 抓弹匣拔出 → 带新弹匣回来插入 → 握回护手 ----------
function showAmmo() { $('ammo').firstElementChild.textContent = vm.ammo; $('ammo').classList.toggle('low', vm.ammo <= 6); $('ammo').classList.toggle('loading', vm.load >= 0); }
function reload() { if (vm.load >= 0 || vm.ammo === CLIP || C.mode !== 'walk') return; vm.load = 0; vm.cue = 0; setAim(false); showAmmo(); }
const step = (a, b, t) => { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
function loading(dt) {
  let hand = 0, drop = 0, tilt = 0, bump = 0;
  if (vm.load >= 0) {
    const t = vm.load += dt;
    tilt = step(0, .3, t) * (1 - step(1.6, 2, t)); hand = step(.08, .36, t) * (1 - step(1.58, 1.9, t));
    drop = t < .95 ? step(.44, .60, t) * .10 + step(.56, .86, t) * .36 : .46 - step(.98, 1.28, t) * .39 - step(1.36, 1.46, t) * .07;
    bump = Math.max(0, 1 - Math.abs(t - 1.49) / .09) + .6 * Math.max(0, 1 - Math.abs(t - .47) / .07);
    if (vm.cue === 0 && t > .42) { play('magout', .9); vm.cue = 1; }
    if (vm.cue === 1 && t > 1.36) { play('magin', 1); vm.cue = 2; }
    if (vm.cue === 2 && t > 1.48) { vm.ammo = CLIP; vm.cue = 3; showAmmo(); }
    if (t >= LOAD) { vm.load = -1; showAmmo(); }
  }
  vm.armL.morphTargetInfluences[0] = hand;
  vm.mag.position.set(-drop * .12, -drop, drop * .10); vm.left.position.copy(vm.mag.position);
  vm.left.position.y -= Math.sin(Math.PI * hand) * .045 * (hand < 1 ? 1 : 0); vm.left.position.x -= Math.sin(Math.PI * hand) * .03;
  return [tilt, bump];
}

// ---------- 跳：只抬高视线，水平走位和碰撞仍由网站引擎管 ----------
const HOP = 3.1, G = 9.8, EYES = 1.63;                                              // 起跳速度（米/秒），约跳 0.5 米高
let feet = null, vy = 0, land = 0;                                                  // feet：腾空时脚的高度，null 为在地上
function jump() { if (feet === null && C.mode === 'walk' && C.foot) { feet = C.foot[2]; vy = HOP; } }
function hop(dt, cam) {
  if (C.mode !== 'walk' || !C.foot) { feet = null; return; }
  if (feet !== null) { feet += vy * dt - G * dt * dt / 2; vy -= G * dt; if (vy < 0 && feet <= C.foot[2]) { land = Math.min(1, -vy / 4); feet = null; vy = 0; } else feet = Math.max(feet, C.foot[2]); }
  land *= Math.exp(-9 * dt); cam.position.y = (feet ?? C.foot[2]) + EYES - land * .05;
}

// ---------- 每帧 ----------
let last = 0, px = 0, pz = 0, yaw = 0, pitch = 0;
const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
function frame(now) {
  const gap = Math.min(.25, (now - last) / 1000 || .016), dt = Math.min(.05, gap), cam = W.camera; last = now;
  // 摇杆推到底就跑
  const walk = C.mode === 'walk'; stage.classList.toggle('looking', !walk); if (!walk) { firing = aiming = false; }
  if (touch) { const s = W.stick; (s.y < -.93 ? C.held.add('shift') : C.held.delete('shift')); }
  tickElf(gap); hop(dt, cam);
  const speed = Math.hypot(cam.position.x - px, cam.position.z - pz) / dt; px = cam.position.x; pz = cam.position.z;
  const move = Math.min(1, speed / 3.25), run = speed > 4.4 && !firing && !aiming && vm.load < 0, [tilt, bump] = loading(dt);
  let dy = cam.rotation.y - yaw; if (Math.abs(dy) > 3) dy = 0; const dp = cam.rotation.x - pitch; yaw = cam.rotation.y; pitch = cam.rotation.x;
  vm.sx = ease(vm.sx, Math.max(-.05, Math.min(.05, dy * .55)), 12, dt); vm.sy = ease(vm.sy, Math.max(-.04, Math.min(.04, dp * .55)), 12, dt);
  vm.ads = ease(vm.ads, aiming ? 1 : 0, 14, dt); vm.raise = ease(vm.raise, 1, 9, dt); vm.run = ease(vm.run || 0, run ? 1 : 0, 9, dt);
  vm.bob += dt * (speed > .3 && feet === null ? 5.2 + speed * .95 : 0); vm.amp = ease(vm.amp || 0, speed > .3 && feet === null ? move : 0, 8, dt); vm.air = ease(vm.air || 0, feet === null ? land : -vy / HOP * .6, 12, dt);
  vm.cool -= dt; if (firing && vm.raise > .9) { if (vm.cool <= 0 && vm.load < 0) { if (vm.ammo > 0) { shoot(); vm.cool = Math.max(vm.cool, -.03) + SHOT; } else { play('empty', .8); vm.cool = .3; reload(); } } }
  vm.age += dt; vm.rec *= Math.exp(-14 * dt);
  const lit = vm.age < FLASH || (vm.age === dt); vm.flash.visible = vm.port.visible = lit; vm.bolt.visible = !lit;
  const a = vm.amp * (1 - vm.ads * .97), br = Math.sin(now * .0016) * .0016 * (1 - vm.ads * .93), P = vm.root.position, k = vm.ads;
  P.set(VM_POS[0] * (1 - k) + ADS_POS[0] * k + Math.cos(vm.bob) * .009 * a + vm.sx * (1 - k * .96), VM_POS[1] * (1 - k) + ADS_POS[1] * k - Math.abs(Math.sin(vm.bob)) * .011 * a + br - vm.sy * (1 - k * .96) + LOW * (1 - vm.raise), VM_POS[2] * (1 - k) + ADS_POS[2] * k + vm.rec * .014 * (1 - k * .75));
  vm.root.rotation.set(vm.rec * .008 - (1 - vm.raise) * .7 - vm.run * .32 + vm.sy * .8, vm.run * .5 + vm.sx * 1.2, vm.sx * 1.4 + vm.run * .12, 'YXZ');
  if (k > .01) { const q = 1 - k * .93; vm.root.rotation.x *= q; vm.root.rotation.y *= q; vm.root.rotation.z *= q; }
  P.y -= vm.run * .05 + vm.air * .022 * (1 - k * .9);
  P.x -= tilt * .05; P.y += tilt * .115 + bump * .008; P.z -= tilt * .10;                 // 换弹：枪收到胸前，弹匣朝左露出来
  vm.root.rotation.x += tilt * .34 + bump * .02; vm.root.rotation.y += tilt * .06; vm.root.rotation.z -= tilt * .78;
  // 视场（引擎的 fov 是水平角）
  vm.zoom = ease(vm.zoom || mag, mag, 14, dt);
  const zoom = 1 + (vm.zoom - 1) * k * k, deg = 180 / Math.PI, vf = 2 * Math.atan(Math.tan((walk ? FOV : C.prefs.fov) / deg / 2) / cam.aspect) * deg;
  if (Math.abs(vf - cam.fov) > .01) { cam.fov = vf; cam.updateProjectionMatrix(); }
  $('grab').hidden = touch || locked() || panel || !walk || !$('keys').hidden; if (locked() && !begun) { begun = true; $('grab').textContent = '按任意键继续'; }
  C.prefs.turn = +$('turn').value / zoom; $('cross').style.opacity = k > .3 ? 0 : 1 - vm.run; scope(k);
  worldFx(dt);
  // 枪上的光跟着场景走
  vm.sky.color.copy(W.skyLight.color); vm.sky.groundColor.copy(W.skyLight.groundColor); vm.sky.intensity = W.skyLight.intensity * 1.1;
  vm.sun.color.copy(W.sun.color); vm.sun.intensity = W.sun.intensity * .8;
  if (W.sunDir) vm.sun.position.copy(W.sunDir).applyQuaternion(cam.quaternion.clone().invert()).multiplyScalar(5);
  vm.pop.intensity = lit ? 3.2 : 0; vm.pop.position.copy(P).add(new T.Vector3(-.05, .2, -.62));
}
// 开镜：从步枪自己的短镜里看出去。眼睛对焦在远处：场景清楚，镜框和枪离眼睛近，是虚的；只有镜片里放大
const lens = { r: 0, x: 0, y: 0 };                                          // 镜片：半径、相对画面中心的位置（画布像素，y 向上）
function scope(k) {
  const el = $('scope'), on = k > .85, H = canvas.clientHeight, ratio = W.renderer.getPixelRatio();
  el.classList.toggle('on', k > .93); if (!on) { lens.r = 0; return; }
  const t = Math.tan(FOV * Math.PI / 360) / W.camera.aspect, P = vm.root.position, d = .0585 - P.z, h = H / 2 / t;
  const cx = P.x / d * h, cy = (P.y + .177) / d * h, r = .0134 / d * h;
  lens.r = r * ratio; lens.x = cx * ratio; lens.y = cy * ratio;
  el.style.setProperty('--x', cx + 'px'); el.style.setProperty('--y', -cy + 'px'); el.style.setProperty('--s', Math.min(1, r / 90).toFixed(2));
}
let fx;
function buildFx() {
  // 标成 XR 目标，three 会用和屏幕一样的色调映射与着色器，颜色一致，也不用为开镜重新编译
  const target = (n, depth) => { const t = new T.WebGLRenderTarget(4, 4, { samples: n, depthBuffer: depth, generateMipmaps: false, colorSpace: T.SRGBColorSpace }); t.texture.internalFormat = 'RGBA8'; t.isXRRenderTarget = true; return t; };
  const pass = (frag, u, blend) => {
    const m = new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, transparent: blend, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v;\n' + frag });
    if (blend) { m.blending = T.CustomBlending; m.blendSrc = T.OneFactor; m.blendDst = T.OneMinusSrcAlphaFactor; }
    const o = new T.Mesh(quad, m), sc = new T.Scene(); o.frustumCulled = false; sc.add(o); return { sc, u };
  };
  const quad = new T.PlaneGeometry(2, 2), U = v => ({ value: v });
  fx = { cam: new T.Camera(), eye: new T.PerspectiveCamera(), lens: target(4, true), gun: target(4, true), a: target(0, false), b: target(0, false), clear: new T.Color(), size: new T.Vector2(),
    glass: pass('uniform sampler2D t; uniform vec2 mid; uniform float r, k; void main(){ vec2 p = (gl_FragCoord.xy - mid) / r; float a = k * (1. - smoothstep(.985, 1.025, length(p))); gl_FragColor = vec4(texture2D(t, p / 2.1 + .5).rgb * a, a); }', { t: U(null), mid: U(new T.Vector2()), r: U(1), k: U(0) }, true),
    // 越靠近画面下方的枪身离眼睛越近，虚得越厉害
    blur: pass('uniform sampler2D t; uniform vec2 dir; void main(){ float s = mix(1., 2.2, smoothstep(.36, .06, v.y)); vec4 c = vec4(0.); float n = 0.; for (int i = -8; i <= 8; i++) { float x = float(i) / 3.2, w = exp(-x * x / 2.); c += texture2D(t, v + dir * s * x) * w; n += w; } gl_FragColor = c / n; }', { t: U(null), dir: U(new T.Vector2()) }, false),
    put: pass('uniform sampler2D t, s; uniform float k; void main(){ gl_FragColor = mix(texture2D(s, v), texture2D(t, v), k); }', { t: U(null), s: U(null), k: U(0) }, true) };
}
const fit = (t, w, h) => { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (t.width !== w || t.height !== h) t.setSize(w, h); };
function drawGun() {
  const r = W.renderer, c = vm.cam, k = vm.ads; const vf = 2 * Math.atan(Math.tan(FOV * Math.PI / 360) / W.camera.aspect) * 180 / Math.PI;
  if (c.fov !== vf || c.aspect !== W.camera.aspect) { c.fov = vf; c.aspect = W.camera.aspect; c.updateProjectionMatrix(); }
  const old = r.autoClear; r.autoClear = false;
  if (k < .03) { hole.value.z = 0; r.clearDepth(); r.render(vm.scene, c); r.autoClear = old; return; }
  if (!fx) buildFx();
  const { width: w, height: h } = r.getDrawingBufferSize(fx.size), alpha = r.getClearAlpha(); r.getClearColor(fx.clear);
  const run = (p, to) => { r.setRenderTarget(to); r.render(p.sc, fx.cam); };
  if (lens.r > 0) {                                                                  // 镜片里：以准心为中心的放大画面
    const e = fx.eye, q = lens.r * 2.1; fit(fx.lens, q, q);
    e.position.copy(W.camera.position); e.quaternion.copy(W.camera.quaternion); e.near = W.camera.near; e.far = W.camera.far; e.aspect = 1;
    e.fov = 2 * Math.atan(Math.tan(vf * Math.PI / 360) / vm.zoom * q / h) * 180 / Math.PI; e.updateProjectionMatrix();
    r.setRenderTarget(fx.lens); r.clear(); r.render(W.scene, e);
    const u = fx.glass.u; u.t.value = fx.lens.texture; u.mid.value.set(w / 2 + lens.x, h / 2 + lens.y); u.r.value = lens.r; u.k.value = step(.85, .97, k); run(fx.glass, null);
  }
  const s = .5; fit(fx.gun, w * s, h * s); fit(fx.a, w / 4, h / 4); fit(fx.b, w / 4, h / 4);
  hole.value.set((w / 2 + lens.x) * s, (h / 2 + lens.y) * s, lens.r * s);
  r.setClearColor(0, 0); r.setRenderTarget(fx.gun); r.clear(); r.render(vm.scene, c); r.setClearColor(fx.clear, alpha);
  const sg = .0111 * k / (2 * Math.tan(vf * Math.PI / 360)), B = fx.blur.u;            // 虚化强度：跟枪在画面里的大小走
  B.t.value = fx.gun.texture; B.dir.value.set(sg * h / w, 0); run(fx.blur, fx.a); B.t.value = fx.a.texture; B.dir.value.set(0, sg); run(fx.blur, fx.b);
  fx.put.u.s.value = fx.gun.texture; fx.put.u.t.value = fx.b.texture; fx.put.u.k.value = step(.05, .4, k); run(fx.put, null);
  r.autoClear = old;
}

// ---------- 操作 ----------
function spawn(key) {
  window.liushi.setView(key, W.climate, W.weather); window.liushi.setMode('walk');
  const cam = W.camera; cam.rotation.set(0, cam.rotation.y, 0, 'YXZ');
  if (key === 'court' || key === 'gate') cam.rotation.y = Math.atan2(cam.position.x, cam.position.z + 34.9);
  skies.set(W, W.scene.background === grey ? skies.get(W) : W.scene.background);
  feet = null; land = 0; setThermal(thermal); vm.raise = 0; vm.ads = 0; firing = false; setAim(false);
}
function start(key) {
  spawn(key); playing = true; stage.classList.add('playing'); $('start').hidden = true; canvas.focus({ preventScroll: true });
  px = W.camera.position.x; pz = W.camera.position.z;
  if (!touch) lock();
}
let begun = false;
const locked = () => document.pointerLockElement === canvas, focus = () => canvas.focus({ preventScroll: true });
function lock() { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {} }
function menu() { togglePanel(false); playing = false; firing = false; document.exitPointerLock?.(); stage.classList.remove('playing'); $('start').hidden = false; W.invalidate(true); }
function setAim(v) { if (v && vm.load >= 0) v = false; aiming = v; $('aim').classList.toggle('on', v); $('mag').hidden = !v; }
function setMag(m) { mag = m; $('mag').textContent = m + '×'; }
// 拟真：不显示弹量，不开镜时没有准星；街机：都显示
let real = false; try { real = localStorage.getItem('liushi-fps-style') === 'real'; } catch {}
function setStyle(r) {
  real = r; stage.classList.toggle('real', r); try { localStorage.setItem('liushi-fps-style', r ? 'real' : 'arcade'); } catch {}
  for (const b of document.querySelectorAll('[data-style]')) b.setAttribute('aria-pressed', String((b.dataset.style === 'real') === r));
}
// 准星：腰射和开镜各选一种样式、一种颜色，记在浏览器里
const MARKS = { cross: ['十字', 'M0-16V-7M0 7V16M-16 0H-7M7 0H16', 0], crossdot: ['十字加点', 'M0-16V-7M0 7V16M-16 0H-7M7 0H16', 1.7], dot: ['圆点', '', 2.4], ring: ['圆环', 'M-11 0A11 11 0 1 1 11 0A11 11 0 1 1-11 0', 1.6], tee: ['T 形', 'M0 6V16M-16 0H-6M6 0H16', 0], arrow: ['箭头', 'M-8 9L0 0L8 9', 0] };
const INKS = { white: ['白', '#f4f1e4'], red: ['红', '#ff3a22'], green: ['绿', '#4dff5c'], cyan: ['青', '#35e6ff'], yellow: ['黄', '#ffe23a'], pink: ['粉', '#ff5ad1'] };
const marks = { hip: ['cross', 'white'], ads: ['dot', 'red'] };
try { const m = JSON.parse(localStorage.getItem('liushi-fps-mark')); for (const k in marks) if (MARKS[m?.[k]?.[0]] && INKS[m[k][1]]) marks[k] = m[k]; } catch {}
function markSvg(style, ink) {
  const [, d, dot] = MARKS[style], c = INKS[ink][1], one = (color, w, r) => (d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>` : '') + (dot ? `<circle r="${dot + r}" fill="${color}"/>` : '');
  return `<svg viewBox="-20 -20 40 40" width="40" height="40" aria-hidden="true">${one('#000a', 3.6, .9)}${one(c, 2, 0)}</svg>`;
}
function showMarks() {
  $('cross').innerHTML = markSvg(...marks.hip); $('scope').innerHTML = markSvg(...marks.ads); $('scope').style.setProperty('--ink', INKS[marks.ads[1]][1]);
  for (const b of document.querySelectorAll('[data-mark]')) { const [k, i, v] = b.dataset.mark.split('-'); b.setAttribute('aria-pressed', String(marks[k][i] === v)); if (i === '0') b.innerHTML = markSvg(v, marks[k][1]); }
}
function setMark(id) { const [k, i, v] = id.split('-'); marks[k][i] = v; try { localStorage.setItem('liushi-fps-mark', JSON.stringify(marks)); } catch {} showMarks(); }
function markPicker() {
  const row = (k, i, set) => `<div class="${+i ? 'inks' : 'shapes'}">${Object.entries(set).map(([v, [n, c]]) => `<button type="button" data-mark="${k}-${i}-${v}" aria-label="${n}" title="${n}"${+i ? ` style="--ink:${c}"` : ''}></button>`).join('')}</div>`;
  return [['hip', '腰射准星', '<small>拟真模式不显示</small>'], ['ads', '开镜准星', '']].map(([k, n, t]) => `<section><h3>${n}${t}</h3>${row(k, 0, MARKS)}${row(k, 1, INKS)}</section>`).join('');
}
const nextMag = () => setMag(mag === 2 ? 3 : 2);
function togglePanel(v = !panel) {                         // 设定图、场景调试
  if (v === panel) return;
  panel = v; firing = false; setAim(false); if (v) document.exitPointerLock?.();
  $('toggle-panel').click(); stage.classList.toggle('paneled', v); $('panel').classList.toggle('on', v); W.invalidate(true); if (!v) focus();
}
function back() { window.liushi.setMode('walk'); const c = W.camera; c.rotation.set(0, c.rotation.y, 0, 'YXZ'); vm.raise = 0; focus(); }
function bind() {
  for (const b of document.querySelectorAll('[data-spot]')) b.onclick = () => start(b.dataset.spot);
  const keep = f => () => { f(); focus(); };
  $('home').onclick = menu; $('mode').onclick = keep(() => setThermal(!thermal)); $('panel').onclick = () => togglePanel(); $('back').onclick = back; $('mag').onclick = keep(nextMag);
  $('reload').onclick = keep(reload); for (const n of ['pointerdown', 'keydown']) addEventListener(n, audio, { capture: true });
  $('fov').addEventListener('input', () => { FOV = +$('fov').value; });
  // 按住 Tab：放出鼠标指针来点选，松开后自动锁回
  let relock = false;
  const keysOff = () => { if ($('keys').hidden) return; $('keys').hidden = true; if (relock && playing && !panel) lock(); relock = false; };
  addEventListener('mousedown', e => { if (!$('keys').hidden && e.button === 0) { e.stopImmediatePropagation(); e.preventDefault(); const b = e.target.closest?.('[data-style],[data-mark]'); if (b) b.dataset.mark ? setMark(b.dataset.mark) : setStyle(b.dataset.style === 'real'); } }, { capture: true });
  canvas.addEventListener('mousedown', e => {
    if (!playing || C.mode !== 'walk') return;
    if (panel) togglePanel(false);
    if (e.button === 0 && locked()) firing = true; if (e.button === 2) setAim(true);
  });
  addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2) setAim(false); });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { if (C.mode !== 'walk') return; e.preventDefault(); e.stopImmediatePropagation(); if (aiming && Math.abs(e.deltaY) > 3) setMag(e.deltaY < 0 ? 3 : 2); }, { capture: true, passive: false });
  addEventListener('keydown', e => {
    if (!playing || document.querySelector('dialog[open]')) return;
    // 没锁住鼠标时，按任意键（或点一下）就进入；第一下只用来开始
    if (!touch && !locked() && !panel && $('keys').hidden && C.mode === 'walk' && !/^(Escape|KeyH|KeyP|KeyM)$/.test(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) { lock(); if (!begun) { e.preventDefault(); return; } }
    if (e.code === 'Tab') { e.preventDefault(); if ($('keys').hidden) { $('keys').hidden = false; firing = false; setAim(false); if (relock = locked()) document.exitPointerLock(); } return; }
    if (!$('keys').hidden && !e.repeat && (e.code === 'Digit1' || e.code === 'Digit2')) { setStyle(e.code === 'Digit1'); return; }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.code === 'KeyQ' && C.mode !== 'fly') setThermal(!thermal);
    if (e.code === 'KeyX') nextMag();
    if (e.code === 'KeyP') togglePanel();
    if (e.code === 'KeyR') reload();
    if (e.code === 'KeyH') C.mode === 'walk' ? menu() : back();
    if (e.code === 'KeyM') $('map-box').click();
    if (e.code === 'Escape' && panel) togglePanel(false);
    if (e.code === 'Space' && C.mode === 'walk' && !panel) { jump(); e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (e.code === 'Tab') keysOff(); });
  addEventListener('blur', () => { firing = false; setAim(false); relock = false; keysOff(); });
  // 手机：开火键按住连发，同时可以拖动转向
  const fire = $('fire'); let q = null;
  fire.addEventListener('pointerdown', e => { e.preventDefault(); fire.setPointerCapture(e.pointerId); q = [e.clientX, e.clientY]; firing = true; });
  fire.addEventListener('pointermove', e => { if (!q) return; C.look(e.clientX - q[0], e.clientY - q[1]); q = [e.clientX, e.clientY]; });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) fire.addEventListener(n, () => { q = null; firing = false; });
  $('aim').addEventListener('click', () => setAim(!aiming));
  // 原来浮在画面上的季节、天气、房间入口和相机模式，收进场景调试
  const box = $('control-panel'); const mk = document.createElement('div'); mk.className = 'marks'; mk.innerHTML = markPicker();
  box.addEventListener('click', e => { const b = e.target.closest('[data-mark]'); if (b) setMark(b.dataset.mark); });
  box.prepend(document.querySelector('#keys .pick').cloneNode(true), mk, $('park-tools'), document.querySelector('.view-controls'));
}
async function boot() {
  ({ world: W, ctl: C, THREE: T } = window.__H);
  grey = new T.Color(.40, .41, .40);
  const zoom0 = C.zoom.bind(C); C.zoom = v => { if (C.mode !== 'walk') zoom0(v); };                                         // 双指和滚轮不再改视场
  if (touch) { const look = C.look.bind(C); C.look = (x, y) => look(x * 2.1, y * 2.1); }
  const make = W.mat.bind(W); W.mat = k => patch(make(k), GREY[k] ?? .34);
  for (const [k, m] of W.materials) patch(m, GREY[k] ?? .34);
  if (W.forest?.mesh) patch(W.forest.mesh.material, .52, .55);
  const clim = W.climateAt.bind(W); W.climateAt = (...a) => { clim(...a); skies.set(W, W.scene.background); if (thermal) W.scene.background = grey; };
  await buildGun(); setupWorldFx();
  const draw = W.draw.bind(W);
  W.draw = () => {
    if (playing) { frame(performance.now()); W.invalidate(false); }
    const r = draw(); if (r && playing && C.mode === 'walk') drawGun(); return r;
  };
  $('marks').innerHTML = markPicker(); bind(); showMarks(); setThermal(0); buildElf().catch(e => console.error(e));
  if (touch) $('tip').textContent = '左手摇杆走路，推到底就跑。右手在画面上滑动转向，按住开火键连发，按着它滑也能转向。';
  setMag(2); showAmmo(); setStyle(real);
  for (const b of document.querySelectorAll('#control-panel [data-style]')) b.onclick = () => setStyle(b.dataset.style === 'real');
  if (!$('workspace').classList.contains('hide-tools')) $('toggle-panel').click();
  // 带机位或房间的旧链接照常打开那个机位，其余直接进游戏
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.has('view') || h.has('room')) { playing = true; stage.classList.add('playing'); $('start').hidden = true; } else start('court');
  window.__fps = { start, spawn, setThermal, shoot, vm, fire: v => firing = v, aim: setAim, mag: setMag, panel: togglePanel, reload, jump, get elf() { return elf; }, get W() { return W; }, get C() { return C; } };
}
const wait = setInterval(() => {
  if (window.__H && window.liushi?.ready) { clearInterval(wait); boot().catch(e => { window.__fpsError = e.message; console.error(e); }); }
}, 100);
}
