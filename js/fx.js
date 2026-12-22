/* Ortam (deney hücresi / gökyüzü), hava akışı, alev, duman, kuş ve son işlem */
(function () {
  'use strict';
  const { CORE, BYP, path, revolve, heat, lerp, sm, canvasTex, Geo, Parts } = window.Jet3D, clamp = JetPhysics.clamp, TAU = Math.PI * 2;
  const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+17.1;a*=.5;}return s;}`;

  function makeEnv(renderer) { // stüdyo ışık kutuları → yansıma haritası
    const s = new THREE.Scene(), add = (x, y, z, a, b, c, i, col) => { const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), new THREE.MeshBasicMaterial({ color: new THREE.Color(col || '#ffffff').multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
    s.add(new THREE.Mesh(new THREE.BoxGeometry(40, 24, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color('#3a3c3f').multiplyScalar(.55), side: THREE.BackSide })));
    add(0, 11, 0, 26, .3, 4, 5); add(0, 11, 9, 26, .3, 1.4, 4); add(-6, 3, 19, 5, 9, .3, 2.2, '#fffaf2'); add(8, 4, 19, 2.4, 10, .3, 2.8); add(-19, 2, 0, .3, 9, 10, 1.6, '#e6eefa'); add(19, 2, 4, .3, 6, 6, 1.4, '#fff0e0'); add(0, -11.6, 0, 38, .3, 38, .22, '#a2a4a7');
    const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .02).texture; p.dispose(); return t;
  }

  /* açık hava yansıma haritası: ufuk, gök, zemin ve güneş; c: [gök, ufuk, zemin, şiddet, güneş] */
  function makeSkyEnv(renderer, c, sun, sc, night) {
    const s = new THREE.Scene(), L = h => new THREE.Color(h), m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { z: { value: L(c[0]) }, h: { value: L(c[1]) }, g: { value: L(c[2]) }, s: { value: sun }, sc: { value: L(sc) }, k: { value: new THREE.Vector2(c[3], c[4]) } }, vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 v;uniform vec3 z,h,g,s,sc;uniform vec2 k;void main(){vec3 d=normalize(v);float m=max(dot(d,s),0.);vec3 c=d.y>0.?mix(h,z,pow(d.y,.6)):mix(h*.55,g,smoothstep(0.,-.22,d.y));c=c*k.x+sc*k.y*(pow(m,6.)*.35+pow(m,90.)*7.);gl_FragColor=vec4(c,1.);}' });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 24), m)); if (night) for (const [x, y, z, a, b, i, col] of [[-6, 9, 13, 5, 1.2, 9, '#ffe3bd'], [8, 9, 13, 5, 1.2, 7, '#ffe3bd'], [0, 11, -8, 9, .8, 5, '#dfe8ff'], [-14, 6, 4, 1.4, 4, 4, '#ffd9a8']]) { const q = new THREE.Mesh(new THREE.BoxGeometry(a, b, .4), new THREE.MeshBasicMaterial({ color: L(col).multiplyScalar(i) })); q.position.set(x, y, z); q.lookAt(0, 0, 0); s.add(q); }
    const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .015).texture; p.dispose(); return t;
  }

  class Sky { // hücre duvarı ↔ gökyüzü geçişi
    constructor(scene) {
      this.u = { t: { value: 0 }, k: { value: 0 }, alt: { value: 0 }, wet: { value: 0 } };
      this.m = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: NOISE + `varying vec3 v;uniform float t,k,alt,wet;void main(){
          float a=atan(v.z,v.x);vec3 wall=mix(vec3(.040,.043,.047),vec3(.100,.107,.115),smoothstep(-.3,.6,v.y));
          float pan=smoothstep(.02,.0,abs(fract(a*4.4563)-.5)*.5);wall*=1.-.22*pan;wall+=vec3(.07,.075,.08)*exp(-((v.y-.6)*(v.y-.6)*16.))*.5;
          vec3 c=wall;
          if(k>.004){float y=v.y;vec3 zen=mix(vec3(.10,.30,.66),vec3(.008,.035,.15),alt),hor=mix(vec3(.62,.76,.86),vec3(.34,.56,.78),alt);
            vec3 s=mix(hor,zen,pow(clamp(y,0.,1.),.55));
            if(y<-.012){vec2 q=v.xz/(-y)*1.6;q.x+=t;float d=exp(-(length(q)*.035));float n=fb(q*.55),m=smoothstep(.42,.7,n);
              vec3 gr=mix(vec3(.09,.13,.17),vec3(.17,.26,.38),alt);vec3 cl=mix(vec3(.55,.66,.74),vec3(.97),smoothstep(.45,.85,n));s=mix(hor,mix(gr,cl,m),d);}
            if(wet>.01){float n=fb(vec2(a*2.6+t*.25,v.y*5.));s=mix(s,mix(vec3(.30,.36,.40),vec3(.58,.64,.68),n)*(.75+.35*smoothstep(-.4,.7,v.y)),wet*.9);}c=mix(c,s*.85,k);}
          gl_FragColor=vec4(c,1.);}` }));
      this.m.renderOrder = -10; scene.add(this.m);
      const tex = canvasTex(1024, 1024, (g, w) => { g.fillStyle = '#474a4e'; g.fillRect(0, 0, w, w); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '12,14,16' : '215,218,222'},${Math.random() * .05})`; g.fillRect(Math.random() * w, Math.random() * w, 3, 3); } g.strokeStyle = 'rgba(14,16,18,.55)'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, w); g.moveTo(0, i * 128); g.lineTo(w, i * 128); g.stroke(); } g.strokeStyle = '#e0b32a'; g.lineWidth = 7; g.strokeRect(300, 392, 424, 240); });
      this.floorM = new THREE.MeshStandardMaterial({ map: tex, roughness: .55, metalness: .1, transparent: true, envMapIntensity: .5 });
      this.floorM.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vWp; void main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vWp=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vWp; void main() {').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a*=1.-smoothstep(8.,13.,length(vWp.xz-vec2(.8,0.)));'); };
      this.floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), this.floorM); this.floor.rotation.x = -Math.PI / 2; this.floor.position.set(.8, -1.75, 0); this.floor.receiveShadow = true; scene.add(this.floor);
    }
    buildCell(scene, env, eng) { // deney hücresi: panolar, ışık şeritleri, egzoz toplama borusu, tesisat
      const g = this.cell = new THREE.Group(); scene.add(g); const V = (x, y, z) => new THREE.Vector3(x, y, z), G = Geo;
      const wt = canvasTex(2048, 768, (c, w, h) => { c.fillStyle = '#3f444a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) { const x = i * 128, y = j * 128, v = 84 + ((i * 7 + j * 13) % 5) * 4; c.fillStyle = `rgb(${v},${v + 5},${v + 10})`; c.fillRect(x + 3, y + 3, 122, 122); c.fillStyle = 'rgba(18,21,25,.5)'; for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) c.fillRect(x + 12 + a * 12.4, y + 12 + b * 12.4, 4, 4); } const sh = c.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, 'rgba(10,12,14,.28)'); sh.addColorStop(.35, 'rgba(10,12,14,0)'); sh.addColorStop(.75, 'rgba(10,12,14,.12)'); sh.addColorStop(1, 'rgba(10,12,14,.5)'); c.fillStyle = sh; c.fillRect(0, 0, w, h); c.fillStyle = '#3f7fc4'; c.fillRect(0, 560, w, 8); c.fillStyle = 'rgba(214,220,227,.5)'; c.font = '700 74px "Barlow Semi Condensed","Arial Narrow",sans-serif'; c.textBaseline = 'middle'; c.fillText('DENEY HÜCRESİ 2', 1470, 502); }, null, 1);
      // dört duvar; hepsi içeri bakar, kamera dışarı çıkınca önündeki duvar çizilmez
      const pl = (w, u) => { const p = new THREE.PlaneGeometry(w, 9), a = p.attributes.uv; for (let i = 0; i < 4; i++) a.setX(i, a.getX(i) * u); return p; }, W = new Parts(new THREE.MeshStandardMaterial({ map: wt, roughness: .85, envMapIntensity: .5 }));
      W.add(pl(24, 1).translate(1, 2.75, -6.5)).add(pl(13, .5417).rotateY(-Math.PI / 2).translate(12.9, 2.75, 0)).add(pl(13, .5417).rotateY(Math.PI / 2).translate(-10.9, 2.75, 0)).add(pl(24, 1).rotateY(Math.PI).translate(1, 2.75, 6.5)); W.build(g);
      const std = o => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, envMap: env }, o)), P = new Parts(std({ roughness: .52, metalness: .15, envMapIntensity: .6 })), T = new Parts(std({ roughness: .34, metalness: .85 })), L = new Parts(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(2.2), vertexColors: true })), S = new Parts(eng.signM);
      const dark = '#17191c', hood = '#2f343a', red = '#86160f', yel = '#b8931f', gry = '#8b9197', stl = '#b0b4b8';
      for (const [y, z] of [[5.1, -6.2], [6.4, -3.4]]) for (let i = 0; i < 5; i++) { L.add(G.box(-7 + i * 4, y, z, 2.6, .05, .16), '#fff2dc'); P.add(G.box(-7 + i * 4, y + .08, z, 2.8, .12, .3), hood); }
      const dm = new THREE.MeshStandardMaterial({ color: '#777c82', roughness: .5, metalness: .7, envMap: env, side: THREE.DoubleSide }), dk = new THREE.MeshStandardMaterial({ color: dark, roughness: .95, side: THREE.DoubleSide });
      g.add(new THREE.Mesh(revolve([[8.2, 1.75], [8.6, 1.42], [9.2, 1.32], [12.8, 1.32], [12.8, 1.4], [9.2, 1.4], [8.62, 1.5], [8.24, 1.83]], { closed: true, seg: 64 }), dm), new THREE.Mesh(revolve([[9.0, 1.31], [12.7, 1.31], [12.7, .01]], { seg: 48 }), dk));
      for (const x of [8.75, 10.2, 11.9]) P.add(G.box(x, -1.555, 0, .18, .39, 1.8), hood);
      for (let i = 0; i < 14; i++) P.add(G.box(-10.6, 1.6, -5.7 + i * .877, .5, 6.7, .22), i % 2 ? '#4b5056' : '#565c63'); // giriş susturucu panoları
      for (let i = 0; i < 3; i++) P.add(G.cyl(V(-10.9, 4.55 - i * .28, -6.25), V(12.9, 4.55 - i * .28, -6.25), .09, .09, 14), [red, yel, gry][i]);

      // yakıt ve marş havası istasyonu: duvar panosu, vanalar, göstergeler, zemin hatları
      P.add(G.box(.45, -.5, -6.45, 1.9, 2.0, .06), '#59616a'); for (const [a, b, c, d] of [[.45, .5, 1.94, .04], [.45, -1.5, 1.94, .04], [-.5, -.5, .04, 2.04], [1.4, -.5, .04, 2.04]]) P.add(G.box(a, b, -6.44, c, d, .1), '#2f343a');
      const run = (x, r, c, y, z1, top) => { P.add(G.cyl(V(x, top, -6.25), V(x, y, -6.25), r, r, 16), c); P.add(G.cyl(V(x, y, -6.25), V(x, y, z1), r, r, 16), c); P.add(new THREE.SphereGeometry(r * 1.22, 14, 10).translate(x, y, -6.25), c); for (let z = -5.4; z < z1; z += 1.3) T.add(G.box(x, y - r * .3, z, r * 3.2, r * 1.6, .05), stl); T.add(G.cyl(V(x, y, z1 - .06), V(x, y, z1), r * 1.5, r * 1.5, 16), stl); };
      run(.85, .052, yel, -1.655, -1.5, 4.27); run(.05, .088, gry, -1.62, -2.1, 3.99);
      const wheel = (x, y, z, R, c) => { P.add(G.ring(x, y, z, R, R * .1), c); for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; P.add(G.cyl(V(x + R * Math.cos(a), y + R * Math.sin(a), z), V(x - R * Math.cos(a), y - R * Math.sin(a), z), R * .06, R * .06, 6), c); } T.add(G.cyl(V(x, y, -6.25), V(x, y, z + .03), R * .12, R * .12, 10), stl); };
      const valve = (x, y, r) => { T.add(G.cyl(V(x, y - r * 2.4, -6.25), V(x, y - r * 1.9, -6.25), r * 2, r * 2, 18), stl); T.add(G.cyl(V(x, y + r * 1.9, -6.25), V(x, y + r * 2.4, -6.25), r * 2, r * 2, 18), stl); T.add(new THREE.SphereGeometry(r * 1.9, 16, 12).translate(x, y, -6.25), '#80868c'); };
      valve(.85, -.35, .06); wheel(.85, -.35, -5.95, .2, '#c01a10'); valve(.05, -.35, .092); wheel(.05, -.35, -5.88, .24, '#2f6cb0'); T.add(G.cyl(V(.85, -1.2, -6.25), V(.85, -.82, -6.25), .1, .1, 18), '#cacdd0');
      for (const x of [.42, 1.17]) { T.add(G.cyl(V(x, .12, -6.42), V(x, .12, -6.32), .11, .11, 22), '#3b4046'); P.add(G.cyl(V(x, .12, -6.33), V(x, .12, -6.314), .095, .095, 22), '#eeefef'); P.add(new THREE.BoxGeometry(.012, .085, .006).translate(0, .03, 0).rotateZ(x < 1 ? -.7 : .8).translate(x, .12, -6.31), '#a3160f'); }
      S.add(eng.sign(1, .42, .084).translate(1.12, .36, -6.41)).add(eng.sign(2, .36, .072).translate(-.27, .37, -6.41));

      // kontrol odası penceresi
      const wn = canvasTex(1024, 400, (c, w, h) => {
        const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#6b6a66'); bg.addColorStop(.45, '#8f8c84'); bg.addColorStop(1, '#3a3a39'); c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = '#fff6e4'; for (let i = 0; i < 4; i++) c.fillRect(90 + i * 240, 26, 150, 12);
        c.fillStyle = '#5b5a57'; c.fillRect(0, 96, w, 5); for (let i = 0; i < 6; i++) { const x = 70 + i * 156; c.fillStyle = '#0f1318'; c.fillRect(x, 122, 132, 82); c.strokeStyle = ['#79b4f5', '#e0b32a', '#79b4f5', '#62d28c', '#79b4f5', '#e0b32a'][i]; c.lineWidth = 3; c.beginPath(); for (let k = 0; k <= 20; k++) c.lineTo(x + 10 + k * 5.6, 186 - 46 * Math.abs(Math.sin(k * .21 + i * 1.7)) * (k / 20 + .25)); c.stroke(); }
        c.fillStyle = '#1d2023'; for (const [x, s] of [[210, 1], [470, 1.1], [745, .96]]) { c.beginPath(); c.arc(x, 214, 25 * s, 0, 7); c.fill(); c.beginPath(); c.moveTo(x - 60 * s, h); c.quadraticCurveTo(x - 58 * s, 246, x, 244); c.quadraticCurveTo(x + 58 * s, 246, x + 60 * s, h); c.fill(); } c.fillStyle = '#111315'; c.fillRect(0, 330, w, 70); for (const x of [300, 590, 860]) c.fillRect(x, 284, 104, 60); c.fillStyle = 'rgba(225,234,245,.09)'; c.beginPath(); c.moveTo(620, 0); c.lineTo(760, 0); c.lineTo(520, h); c.lineTo(380, h); c.fill();
      }); const win = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.2), new THREE.MeshBasicMaterial({ map: wn })); win.material.color.setScalar(.85); win.position.set(10, -.42, -6.455); g.add(win);
      for (const [x, y, a, b] of [[10, .24, 3.34, .12], [10, -1.08, 3.34, .12], [8.39, -.42, .12, 1.44], [11.61, -.42, .12, 1.44], [9.48, -.42, .05, 1.2], [10.52, -.42, .05, 1.2]]) P.add(G.box(x, y, -6.42, a, b, .13), '#22262b'); S.add(eng.sign(6, .7, .14).translate(10, .43, -6.48));

      // yangın söndürme: kırmızı hat, motora bakan dört nozul (ikisi askıda – engine3d.js, ikisi arka zeminde; ön taraf görüş için boş)
      P.add(G.cyl(V(1.75, 4.55, -6.25), V(1.75, -1.7, -6.25), .035, .035, 10), red); P.add(G.cyl(V(1.75, -1.705, -6.25), V(1.75, -1.705, -1.35), .021, .021, 10), red); P.add(G.cyl(V(.2, -1.705, -1.35), V(2.7, -1.705, -1.35), .021, .021, 10), red); S.add(eng.sign(3, .52, .104).translate(2.12, .36, -6.48));
      for (const x of [.2, 2.7]) { P.add(G.cyl(V(x, -1.72, -1.35), V(x, -1.3, -1.35), .026, .026, 10), red); T.add(G.cyl(V(x, -1.75, -1.35), V(x, -1.725, -1.35), .075, .075, 14), stl); G.nozzle(P, T, V(x, -1.3, -1.35), V(1.3, 0, 0)); }

      // yağ servis arabası
      const cart = new THREE.Matrix4().makeRotationY(.3).setPosition(-2.6, 0, -3.6), C = (b, q, c) => b.add(q.applyMatrix4(cart), c); C(P, G.box(0, -1.3, 0, 1.1, .5, .6), yel); C(P, G.box(0, -1.575, 0, 1.2, .05, .66), dark); C(P, G.box(-.18, -1.25, .305, .56, .3, .012), dark); C(T, G.cyl(V(-.25, -1.05, 0), V(-.25, -.5, 0), .21, .21, 24), '#c7cbcf'); C(T, new THREE.SphereGeometry(.21, 24, 8, 0, TAU, 0, Math.PI / 2).scale(1, .45, 1).translate(-.25, -.5, 0), '#c7cbcf'); C(P, G.cyl(V(-.25, -.72, 0), V(-.25, -.68, 0), .213, .213, 24), yel);
      C(P, G.box(.3, -.95, 0, .3, .2, .34), '#4a5561'); C(P, G.cyl(V(.3, -.85, 0), V(.3, -.56, .02), .018), dark); C(P, G.cyl(V(.3, -.56, .02), V(.46, -.5, .02), .016), red); for (const r of [.13, .165]) C(P, G.ring(.36, -1.28, .325, r, .017), dark); C(T, G.cyl(V(-.56, -1.1, -.24), V(-.56, -.62, -.24), .016), stl); C(T, G.cyl(V(-.56, -1.1, .24), V(-.56, -.62, .24), .016), stl); C(T, G.cyl(V(-.56, -.62, -.24), V(-.56, -.62, .24), .018), stl); C(S, eng.sign(4, .4, .08).translate(-.2, -1.25, .314)); for (const x of [-.4, .4]) for (const z of [-.25, .25]) C(P, new THREE.CylinderGeometry(.13, .13, .08, 18).rotateX(Math.PI / 2).translate(x, -1.62, z), dark);

      // sehpalar: iki projektör, bir yüksek hızlı kamera
      const tri = (x, z, h) => { for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + .5; P.add(G.cyl(V(x + .3 * Math.cos(a), -1.74, z + .3 * Math.sin(a)), V(x, -1.05, z), .014), dark); } T.add(G.cyl(V(x, -1.15, z), V(x, h, z), .02), stl); return V(x, h + .02, z); };
      const aim = (p, t) => new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(...t).sub(p).normalize())).setPosition(p);
      for (const [x, z, h] of [[4.6, -3.1, .35], [-1.9, -3.0, .55]]) { const p = tri(x, z, h), m = aim(p, [1, 0, 0]); for (const s of [-.17, .17]) { P.add(G.box(s, .1, 0, .29, .22, .12).applyMatrix4(m), '#26292d'); L.add(G.box(s, .1, .063, .24, .17, .006).applyMatrix4(m), '#fff0d6'); } P.add(G.box(0, -.03, 0, .5, .03, .05).applyMatrix4(m), dark); }
      { const m = aim(tri(3.7, -2.5, -.15), [2.4, 0, 0]); P.add(G.box(0, .08, 0, .13, .15, .26).applyMatrix4(m), '#d9dbdd'); P.add(G.cyl(V(0, .08, .13), V(0, .08, .27), .05, .058, 18).applyMatrix4(m), dark); P.add(G.box(0, .17, 0, .03, .03, .14).applyMatrix4(m), dark); L.add(G.box(.045, .13, .132, .016, .016, .004).applyMatrix4(m), '#d02a18'); }
      for (const q of [P, T, L, S]) q.build(g);
    }
    update(e, dt, rate, on) {
      if (on) { this.k = 1; this.cell.visible = this.floor.visible = this.m.visible = false; return; } this.m.visible = true; // uçakta: gökyüzünü ve yeri World çizer
      this.cell.visible = this.k < .35;
      const k = clamp(Math.max(e.alt / 500, e.mach / .12), 0, 1); this.k = k; this.u.k.value = k; this.u.alt.value = clamp(e.alt / 12000, 0, 1); this.u.wet.value += ((e.wet ? 1 : 0) - this.u.wet.value) * Math.min(1, dt * .8); this.u.t.value += dt * (e.mach * 1.6) * rate;
      this.floor.visible = k < .99; this.floorM.opacity = 1 - k; this.m.position.set(0, 0, 0);
    }
  }


  /* ---------- uçaktaki dünya: gökyüzü, yer, bulut; hepsi tek gölgelendiricide ışın-düzlem kesişimiyle ----------
     Uçak sabittir; yatış ve yunuslama kamera ışınlarını dünyaya döndürerek gösterilir. S: pist boyunca (ileri +), L: yana (sol +). */
  function noiseTex() { // döşenebilir gürültü: R, G yumuşak; B noktasal; A kümeli (bulut)
    const n = 256, d = new Uint8Array(n * n * 4), g = (s, P) => { const a = new Float32Array(P * P); let x = s; for (let i = 0; i < P * P; i++) { x = (x * 16807) % 2147483647; a[i] = x / 2147483647; } return a; };
    const F = [], per = [4, 8, 16, 32, 64, 128]; for (let c = 0; c < 3; c++) F.push(per.map((P, i) => g(977 + c * 7919 + i * 131, P)));
    const v = (a, P, x, y) => { const X = x * P / n, Y = y * P / n, i = X | 0, j = Y | 0; let u = X - i, w = Y - j; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); const I = (i + 1) % P, J = (j + 1) % P; return (a[j * P + i] * (1 - u) + a[j * P + I] * u) * (1 - w) + (a[J * P + i] * (1 - u) + a[J * P + I] * u) * w; }, W = g(31, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4, f = [0, 0, 0]; for (let c = 0; c < 3; c++) { let a = .5, s = 0; for (let i = 0; i < 6; i++) { const q = v(F[c][i], per[i], x, y); s += a * (c === 2 ? 1 - Math.abs(q * 2 - 1) * 1.25 : q); a *= .52; } f[c] = s / 1.0; }
      d[k] = clamp((f[0] - .5) * 1.75 + .5, 0, 1) * 255; d[k + 1] = clamp((f[1] - .5) * 1.75 + .5, 0, 1) * 255; d[k + 2] = W[y * n + x] * 255; d[k + 3] = clamp((f[2] - .52) * 1.9 + .5, 0, 1) * 255; }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  /* günün saati: sun yönü dünya ekseninde (x −ileri, y yukarı, z sol); renkler doğrusal */
  const lin = (h, k) => new THREE.Color(h).convertSRGBToLinear().multiplyScalar(k == null ? 1 : k);
  const TOD = {
    gun: { sun: [-2.2, 5, 4.6], sc: lin('#fff2dc', 1.5), zen: lin('#2a64b4', .95), hA: lin('#b7cfe4', .95), hS: lin('#cfdfea', 1.05), amb: lin('#a9c4e2', .62), cl: lin('#ffffff', 1.05), cd: lin('#8b9db0', .8), glow: .35, night: 0, L: ['#fff1dc', 1.5, '#c3d6ec', .32, '#cfe0f2', '#6d6a60', .24], env: ['#4a7fc4', '#d3e0ea', '#6f6e68', .56, .8] },
    safak: { sun: [-4.2, 1.15, 3.4], sc: lin('#ffb27a', 1.35), zen: lin('#4a6ca8', .78), hA: lin('#b58fa0', .75), hS: lin('#ffc08a', 1.15), amb: lin('#9498bd', .55), cl: lin('#ffcfae', 1.0), cd: lin('#6d6a86', .7), glow: 1, night: .22, L: ['#ffbd86', 1.7, '#9fb0d8', .4, '#b9b9da', '#584c48', .24], env: ['#4b69a0', '#eab58e', '#4b4644', .5, 1.1] },
    aksam: { sun: [-5, .62, -1.9], sc: lin('#ff7d3c', 1.1), zen: lin('#3c5690', .72), hA: lin('#7c6684', .6), hS: lin('#ff8a45', 1.15), amb: lin('#8583ad', .6), cl: lin('#ffb08c', .9), cd: lin('#524d74', .6), glow: 1.25, night: .5, L: ['#ffae7c', 1.35, '#c9b2b8', .7, '#a7a4cc', '#43393a', .26], env: ['#3b4a78', '#cf9c84', '#38343a', .46, .8] },
    gece: { sun: [-2.2, 4.6, 4.4], sc: lin('#9fb8e6', .035), zen: lin('#050a18', .9), hA: lin('#121c33', .75), hS: lin('#172440', .75), amb: lin('#7088b8', .022), cl: lin('#7f93bd', .085), cd: lin('#2a3350', .05), glow: .15, night: 1, L: ['#cfdcf6', .27, '#ffe2b8', .3, '#8fa4d0', '#3a332c', .16], env: ['#0b1224', '#1d2942', '#1a1a1c', .5, .55] }
  };
  class World {
    constructor(scene, eng) {
      this.eng = eng; const V3 = () => new THREE.Vector3(), c = () => ({ value: new THREE.Color() }), f = x => ({ value: x || 0 });
      this.u = { N: { value: noiseTex() }, G: { value: null }, M: { value: new THREE.Matrix3() }, C: { value: V3() }, S: { value: V3() }, sun: { value: V3() }, sc: c(), zen: c(), hA: c(), hS: c(), amb: c(), cl: c(), cd: c(), rw: { value: new THREE.Vector4(0, 0, 0, 0) }, wt: { value: new THREE.Vector4(1, 0, 0, 0) }, ter: { value: new THREE.Vector4(0, 1, 0, 0) }, cld: { value: new THREE.Vector4(9e4, 9e4, 0, 0) }, mx: { value: new THREE.Vector4() }, px: f(.001), vb: f(), t: f(), glow: f(), nite: f(), sh: { value: new THREE.Vector4() }, gs: f() };
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      this.me = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, depthWrite: false, extensions: { shaderTextureLOD: true }, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: WORLD })); this.me.frustumCulled = false; this.me.renderOrder = 60; this.me.visible = false; this.scene = scene; scene.add(this.me); // en son çizilir: yalnız boş kalan pikseller hesaplanır
      this.me.onBeforeRender = (r, s, cam) => this.rays(r, cam); this.Rm = new THREE.Matrix4(); this.Ri = new THREE.Matrix4(); this.E = new THREE.Euler(0, 0, 0, 'ZXY'); this.col = {}; this.tod = null; this.pl = [1, 0, 0]; this.num = null; this.s0 = 0; this.ls = null; this.vb = 0; this.piv = new THREE.Vector3(5.7, -1.5, -4.83); this.props = null;
    }
    rays(r, cam) {
      const u = this.u, m = this._q || (this._q = new THREE.Matrix4()), a = Math.tan(cam.fov * Math.PI / 360), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); m.multiplyMatrices(this.Rm, cam.matrixWorld).extractBasis(X, Y, Z); X.multiplyScalar(a * cam.aspect); Y.multiplyScalar(a); Z.negate(); u.M.value.set(X.x, Y.x, Z.x, X.y, Y.y, Z.y, X.z, Y.z, Z.z);
      const c = u.C.value.setFromMatrixPosition(cam.matrixWorld).sub(this.piv).applyMatrix4(this.Rm); c.y = Math.max(.05, c.y + this.agl); u.px.value = 2 * a / r.getDrawingBufferSize(this._s || (this._s = new THREE.Vector2())).y;
    }
    number(no) { if (this.num === no) return; this.num = no; const c = this.nc || (this.nc = document.createElement('canvas')); c.width = 256; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff'; g.font = '700 236px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(128, 136); g.scale(1, 1.12); g.fillText(no, 0, 0, 236); g.restore(); if (this.u.G.value) this.u.G.value.dispose(); const t = this.u.G.value = new THREE.CanvasTexture(c); t.anisotropy = 8; }
    update(w, e, dt, rate) {
      const u = this.u, S = +w.s || 0, first = this.tod === null, k = first ? 1 : Math.min(1, dt * 1.6), T = TOD[w.tod] || TOD.gun; this.agl = Math.max(0, +w.agl || 0); this.tod = w.tod || 'gun';
      for (const n of ['sc', 'zen', 'hA', 'hS', 'amb', 'cl', 'cd']) u[n].value.lerp(T[n], k); u.glow.value += (T.glow - u.glow.value) * k; u.nite.value += (T.night - u.nite.value) * k;
      this.E.set(-(+w.bank || 0) * Math.PI / 180, 0, -(+w.pitch || 0) * Math.PI / 180); this.Rm.makeRotationFromEuler(this.E); this.Ri.copy(this.Rm).invert(); const sd = this.sd || (this.sd = new THREE.Vector3(...T.sun).normalize()); sd.lerp(this._t || (this._t = new THREE.Vector3()), 0); sd.lerp(this._t.set(...T.sun).normalize(), k).normalize(); u.sun.value.copy(sd);
      // yol: pist için pist başına göre, arazi için döşeme boyunda sarılmış
      const ds = this.ls == null ? 0 : S - this.ls; this.ls = S; const v = dt > 1e-4 ? Math.min(400, Math.max(+w.v || 0, Math.abs(ds) / dt)) : this.vb; this.vb += (v - this.vb) * Math.min(1, dt * 6); u.vb.value = this.vb; const gate = w.gate == null ? this.s0 : +w.gate; u.S.value.set(S % 196608, S - gate, 0);
      const p = w.place || (w.rwy ? 'rwy' : 'air'); if (w.gate == null && p === 'apron' && Math.abs(S - this.s0) > 400) this.s0 = S; const rw = w.rwy; if (rw) { this.number(String(rw.no == null ? '24' : rw.no)); u.rw.value.set(S - (+rw.a || 0), +rw.len || 3000, 1, 0); } else { if (!u.G.value) this.number('24'); u.rw.value.z = Math.max(0, u.rw.value.z - (first ? 1 : dt * .8)); if (ds) u.rw.value.x += ds; }
      const to = [p === 'apron' ? 1 : 0, p === 'taxi' ? 1 : 0, p === 'rwy' || p === 'air' ? 1 : 0]; this.pl.forEach((x, i) => { this.pl[i] = first ? to[i] : x + clamp(to[i] - x, -dt / .9, dt / .9); }); u.wt.value.set(this.pl[0], this.pl[1], this.pl[2], 0);
      const te = { deniz: 0, bozkir: 1, dag: 2, sehir: 3 }[w.terrain], tv = u.ter.value.toArray(); u.ter.value.fromArray(tv.map((x, i) => first ? (i === (te == null ? 1 : te) ? 1 : 0) : x + ((i === (te == null ? 1 : te) ? 1 : 0) - x) * Math.min(1, dt * .25)));
      const el = +w.elev || 0, cov = clamp(+w.cover || 0, 0, 1), b = (w.base == null ? 1500 : +w.base) - el, tp = Math.max(b + 150, (w.top == null ? b + el + 1200 : +w.top) - el); u.cld.value.set(b, tp, first ? cov : u.cld.value.z + (cov - u.cld.value.z) * Math.min(1, dt * .8), clamp(((+w.alt || 0) - 500) / 11000, 0, 1));
      const wet = e.wet ? 1 : 0, sn = clamp(+w.snow || 0, 0, 1); u.mx.value.set(u.mx.value.x + (wet - u.mx.value.x) * Math.min(1, dt * .8), first ? sn : u.mx.value.y + (sn - u.mx.value.y) * Math.min(1, dt), w.lights === false ? 0 : 1, clamp(+w.gear || 0, 0, 1)); u.t.value = (u.t.value + dt) % 3600; u.gs.value = (+w.pitch || 0) * Math.PI / 180;
      this.scenery(w, S - gate, p);
    }
    /* apron yapıları: terminal cephesi, aydınlatma direkleri, yer araçları; yol aldıkça geride kalır */
    scenery(w, ds, p) {
      const on = (p === 'apron' || p === 'taxi') && Math.abs(ds) < 420; if (on && !this.props) this.buildProps(); if (!this.props) return; this.props.visible = on; if (!on) return; this.props.position.set(ds, -1.5 - this.agl, 0); const n = this.u.nite.value; this.fac.emissiveIntensity = .12 + 1.5 * n; this.lampM.color.setScalar(.5 + 6 * n); this.near.visible = Math.abs(ds) < .6;
    }
    buildProps() {
      const g = this.props = new THREE.Group(), env = this.eng.env, V = (x, y, z) => new THREE.Vector3(x, y, z), G = Geo, std = o => new THREE.MeshStandardMaterial(Object.assign({ envMap: env, roughness: .7, metalness: .1, envMapIntensity: .6 }, o)); this.scene.add(g);
      const day = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = '#7f8c99'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9d0d6'; c.fillRect(0, 0, w, 66); c.fillStyle = '#59646f'; c.fillRect(0, 352, w, 160); for (let i = 0; i < 16; i++) { const x = i * 64; for (let j = 0; j < 3; j++) { const v = 92 + ((i * 5 + j * 3) % 7) * 7; c.fillStyle = `rgb(${v - 34},${v - 8},${v + 14})`; c.fillRect(x + 3, 78 + j * 90, 58, 84); c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(x + 3, 78 + j * 90, 58, 26); } if (i % 4 === 1) { c.fillStyle = '#39424b'; c.fillRect(x + 4, 380, 120, 132); c.fillStyle = '#e0b32a'; c.fillRect(x + 4, 374, 120, 6); } } }), nite = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) { const v = .35 + ((i * 7 + j * 5) % 6) * .11; c.fillStyle = `rgba(255,${214 - (i * 3 + j) % 3 * 14},${160 + (i + j) % 4 * 16},${v})`; c.fillRect(i * 64 + 3, 78 + j * 90, 58, 84); } c.fillStyle = 'rgba(255,220,170,.35)'; for (let i = 1; i < 16; i += 4) c.fillRect(i * 64 + 14, 392, 100, 100); });
      day.repeat.set(5, 1); nite.repeat.set(5, 1); day.anisotropy = nite.anisotropy = 8; this.fac = std({ map: day, emissiveMap: nite, emissive: '#ffffff', roughness: .35 }); const F = new THREE.Mesh(new THREE.PlaneGeometry(210, 15).translate(0, 7.5, -78), this.fac); g.add(F);
      const P = new Parts(std({ vertexColors: true })), L = this.lampM = new THREE.MeshBasicMaterial({ color: '#ffffff' }), Q = new Parts(L); P.add(G.box(0, 15.3, -80, 214, .7, 9), '#d7dde2').add(G.box(0, 19, -98, 90, 9, 24), '#8995a1').add(G.box(-60, 25, -100, 7, 26, 7), '#aab4bd').add(G.box(-60, 39, -100, 11, 4, 11), '#2c3742');
      for (const x of [-72, -24, 24, 72]) { P.add(G.cyl(V(x, 0, -64), V(x, 22, -64), .22, .14, 8), '#8b949c').add(G.box(x, 22, -63.6, 3.2, .5, .5), '#4c545c'); Q.add(G.box(x, 21.9, -63.3, 2.9, .34, .08), '#fff1da'); } P.build(g); Q.build(g);
      const N = this.near = new THREE.Group(), K = new Parts(std({ vertexColors: true, roughness: .55 })); g.add(N); const car = (x, z, a, col, h) => { const m = new THREE.Matrix4().makeRotationY(a).setPosition(x, 0, z), q = (b, c) => K.add(b.applyMatrix4(m), c); q(G.box(0, .62, 0, 3.4, .55, 1.6), col); q(G.box(-.95, 1.2, 0, 1.2, .75, 1.5), '#20272e'); q(G.box(-.95, 1.62, 0, 1.3, .08, 1.56), col); q(G.box(.75, 1.1 + h / 2 - .2, 0, 1.75, h, 1.5), '#d6dbdf'); for (const a of [-1.1, 1.05]) for (const s of [-.72, .72]) q(new THREE.CylinderGeometry(.34, .34, .24, 18).rotateX(Math.PI / 2).translate(a, .34, s), '#17191b'); };
      car(-17.5, -10.5, .5, '#e2a81c', .9); car(-3.5, -15.8, -.15, '#c8ced3', .5); for (const [x, z] of [[-3.1, 2.1], [-3.1, -2.0], [4.7, 13.6], [9.9, 13.6]]) { K.add(new THREE.CylinderGeometry(.035, .15, .62, 14).translate(x, .35, z), '#e2561d').add(new THREE.CylinderGeometry(.085, .108, .13, 14).translate(x, .42, z), '#f1f1ec').add(G.box(x, .02, z, .38, .04, .38), '#26292c'); }
      for (const x of [5.05, 6.35]) for (const z of [-1.97, -7.69]) K.add(G.box(x, .1, z, .22, .2, .8), '#e0b32a'); K.build(N).castShadow = true;
    }
  }
  const WORLD = `precision highp float;varying vec2 q;uniform sampler2D N,G;uniform mat3 M;uniform vec3 C,S,sun,sc,zen,hA,hS,amb,cl,cd;uniform vec4 rw,wt,ter,cld,mx,sh;uniform float px,vb,t,glow,nite,gs;
  #ifdef GL_EXT_shader_texture_lod
  #define TL texture2DLodEXT
  #else
  #define TL texture2DLodEXT
  #endif
  float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  vec2 h2(vec2 p){float n=h1(p);return vec2(n,h1(p+n*31.7+7.1));}
  vec4 nz(vec2 p,float k,float f){return TL(N,p/k,max(0.,log2(f*256./k)));}                 // k: döşeme boyu (m), f: pikselin yerdeki izi (m)
  float bx(float x,float a,float b,float w){return max(0.,min(x+.5*w,b)-max(x-.5*w,a))/w;}      // kutu süzgeçli şerit
  float pI(float x,float P,float D){return floor(x/P)*D+min(x-P*floor(x/P),D);}
  float pt(float x,float P,float D,float w){return (pI(x+.5*w,P,D)-pI(x-.5*w,P,D))/w;}        // kutu süzgeçli kesik çizgi
  float sq(float x){return x*x;} // pow eksi tabanda tanımsız
  vec4 DR; // bakış yönü (S,L), boyuna ve enine piksel izi
  float dots(vec2 d,float r){vec2 a=vec2(dot(d,DR.xy)/DR.z,(d.x*DR.y-d.y*DR.x)/DR.w)/(1.15+r/DR.w);return exp(-dot(a,a));}
  vec3 sky(vec3 d){float y=max(d.y,0.),mu=clamp(dot(d,sun),0.,1.),az=.5+.5*dot(normalize(d.xz+1e-4),normalize(sun.xz)),A=cld.w;vec3 h=mix(hA,hS,az*az*mix(az,az*az*az*az,clamp(glow,0.,1.))),Z=mix(zen,zen*vec3(.18,.26,.5),A);
    vec3 c=mix(h,Z,1.-exp(-(y+.012*A)*(mix(3.6,8.5,A)+3.2*max(0.,glow-.35))));float lo=exp(-y*5.);c+=sc*glow*(pow(mu,5.)*.16*lo+pow(mu,48.)*.30+pow(mu,900.)*1.2);c+=sc*step(.02,sc.r)*smoothstep(.99990,.99996,mu)*9.*(1.-nite*.0);
    if(nite>.3&&d.y>0.){vec3 g=d*140.,i=floor(g),r=fract(g)-.5;float n=h1(i.xy+i.z*17.3);if(n>.965){vec3 o=vec3(h1(i.yz),h1(i.zx),h1(i.xy+3.))-.5;float a=length(r-o*.6)/(140.*px*1.1);c+=vec3(.9,.95,1.)*exp(-a*a)*(n-.965)*22.*(nite-.3)*smoothstep(.0,.2,d.y);}}
    return c;}
  /* bulut gürültüsü 0–1 */
  float cn(vec2 p,float f){return nz(p+vec2(t*4.,0.),21000.,f).a*.58+nz(p.yx+900.,6100.,f).r*.29+nz(p,1700.,f).g*.13;}
  float dens(float n,float c){return smoothstep(.80-c*.74,.92-c*.62,n);}
  /* uçağın yer gölgesi: güneş yönünde izdüşürülmüş gövde, kanat, motor */
  float seg(vec2 p,vec2 a,vec2 b,float r,float w){vec2 e=b-a,q=p-a-e*clamp(dot(p-a,e)/dot(e,e),0.,1.);return smoothstep(r+w,r-w,length(q));}
  float shade(vec2 g,float H,out float ao){vec2 k=sun.xz/max(sun.y,.12);float w=.12+H*.02+.05;float s=0.;vec2 a=g+k*(H+3.4);a.y=a.y;s=max(s,seg(a,vec2(-17.6,0.),vec2(16.5,0.),1.75,w+.1));a=g+k*(H+2.6);float z=abs(a.y),x=a.x+5.7;s=max(s,smoothstep(-w,w,x-(-.75+.545*z))*smoothstep(-w,w,min(7.1,0.)+7.1+max(0.,z-5.75)*.25-x)*smoothstep(17.4+w,17.4-w,z));
    s=max(s,smoothstep(-w,w,x-(18.7+.7*z))*smoothstep(-w,w,23.2+.28*z-x)*smoothstep(7.2+w,7.2-w,z));a=g+k*(H+1.5);s=max(s,seg(vec2(a.x+5.7,abs(a.y)),vec2(-.3,4.83),vec2(2.4,4.83),.85,w));
    vec2 c=vec2(g.x+5.7,abs(g.y));float o=exp(-H*.35);ao=o*max(.62*seg(c,vec2(-9.,0.),vec2(16.,0.),1.2,1.6),max(.72*seg(c,vec2(-.4,4.83),vec2(2.2,4.83),.55,.75),.5*smoothstep(1.3,-1.,abs(c.x-(2.6+.35*c.y))-2.)*smoothstep(15.,6.,c.y)));for(float i=0.;i<2.;i++){vec2 o2=i<1.?vec2(5.7,2.86):vec2(-9.9,0.);vec2 q=(c-o2)/(i<1.?vec2(.42,.62):vec2(.28,.36));ao=max(ao,o*.85*exp(-dot(q,q)*1.1));}return s;}

  vec3 land(vec2 P,vec2 F,float f,float H,out float sea,out float town){ // arazi rengi (yansıtma); P=(S,L)
    vec4 a=nz(P,24576.,f),b=nz(P,3072.,f),c=nz(P,384.,f);sea=0.;town=0.;float gr=c.r*.6+b.g*.4;vec3 dry=mix(vec3(.235,.195,.115),vec3(.33,.285,.185),gr),col=dry;
    // tarlalar: hafif kıvrılmış parsel ızgarası
    float an=.35+floor(a.g*7.)*.61,cs=cos(an),sn=sin(an);vec2 r=mat2(cs,sn,-sn,cs)*P+(b.rg-.5)*190.;vec2 g=r/vec2(430.,210.);if(h1(floor(g*.5)+3.1)>.55)g*=.5;float row=floor(g.y);g.x+=h1(vec2(row,3.7))*7.;vec2 id=floor(g);float n=h1(id),m=h1(id+17.3),fg=f/150.;
    vec3 fl=n<.30?vec3(.36,.30,.155):n<.52?vec3(.115,.165,.062):n<.72?vec3(.205,.150,.100):n<.88?vec3(.27,.245,.13):vec3(.085,.12,.05);fl=mix(vec3(.20,.18,.10),fl,.72)*(.86+.28*m);fl*=.9+.2*c.g;vec2 e=min(fract(g),1.-fract(g))*vec2(430.,210.);fl*=1.-.35*smoothstep(7.+f,1.,min(e.x,e.y))*smoothstep(.12,.03,fg);
    fl=mix(fl,vec3(.215,.195,.105)*(.75+.5*b.r),smoothstep(.5,2.2,fg));float ag=smoothstep(.36,.58,a.r+.10);col=mix(dry,fl,ag*(ter.y*.92+ter.w*.75+ter.x*.4));
    // dağ: eğim gölgelemesi
    if(ter.z>.01){float k=110.+f;vec2 s2=vec2(-sun.x,sun.z);s2/=max(length(s2),.01);float z0=nz(P,24576.,k).a*.66+nz(P,6144.,k).a*.26+nz(P,1536.,k).a*.08,z1=nz(P+s2*k,24576.,k).a*.66+nz(P+s2*k,6144.,k).a*.26+nz(P+s2*k,1536.,k).a*.08;float li=clamp(1.+(z0-z1)*mix(11.,1.5,smoothstep(60.,1500.,f)),.35,1.75);float fn=(b.r-.5)*.34+(b.a-.5)*.16+(c.g-.5)*.16;li*=1.+(b.a-nz(P+s2*(22.+f),3072.,f).a)*mix(3.4,.4,smoothstep(20.,300.,f));vec3 mt=mix(mix(vec3(.082,.098,.045),vec3(.215,.185,.125),smoothstep(.40,.54,z0+fn)),vec3(.275,.25,.22),smoothstep(.62,.74,z0+fn));mt=mix(mt,vec3(.66,.70,.76),smoothstep(.77,.84,z0+fn*.8)*.9);col=mix(col,mt*clamp(li,.3,1.9)*(.80+.40*c.r),ter.z*.92);}
    // yerleşim: ana yollar + yapı adaları
    float tw=smoothstep(.60-.24*ter.w,.74-.2*ter.w,a.g*.75+b.a*.25);town=tw;if(tw>.01){vec2 u=mat2(.86,.51,-.51,.86)*P,i=floor(u/vec2(96.,62.)),v=u-(i+.5)*vec2(96.,62.);float st=smoothstep(3.5+f,3.5-f,min(48.-abs(v.x),31.-abs(v.y)));vec2 w=u/vec2(24.,20.7),j=floor(w),o=h2(j)-.5,z=(fract(w)-.5)*vec2(24.,20.7)-o*5.;float hh=h1(j+9.1),bd=smoothstep(1.+f*.7,-1.-f*.7,max(abs(z.x)-5.-4.*o.y,abs(z.y)-4.2-3.*o.x))*step(hh,.74);vec3 rf=hh<.32?vec3(.245,.165,.130):hh<.55?vec3(.285,.275,.255):vec3(.20,.195,.19);vec3 ct=mix(vec3(.155,.155,.10),vec3(.12,.145,.07),b.g)*(.7+.6*c.g);ct=mix(ct,rf*(.85+.3*o.x),bd);ct=mix(ct,vec3(.155,.155,.155),st);ct=mix(ct,vec3(.195,.185,.155)*(.75+.5*c.r),smoothstep(6.,34.,f));col=mix(col,ct,tw*(.55+.3*ter.w));}
    // yol: uzun, kıvrımlı
    float rd=P.y+1500.+1150.*sin(P.x*2.8762e-4)+430.*sin(P.x*7.3504e-4+1.3)+120.*sin(P.x*1.8216e-3+.4);col=mix(col,vec3(.165,.16,.155),bx(rd,-6.5,6.5,max(F.y*1.5,f*1.2))*.85*step(f,120.)*(1.-ter.z*.6));
    if(ter.x>.01){ // deniz: meydan çevresinde kıyı şeridi, ötesi su; uzakta adalar
      float s0=P.x,inl=rw.z>.02?smoothstep(-2600.,-900.,rw.x+(P.x-S.x))*smoothstep(rw.y+5200.,rw.y+2600.,rw.x+(P.x-S.x)):0.;float cst=P.y-520.-(b.r-.5)*900.-(a.r-.5)*700.,isl=smoothstep(.735,.75,a.r+(b.r-.5)*.10);sea=mix(1.-isl,smoothstep(-10.-f,10.+f,cst),inl)*smoothstep(.3,.7,ter.x);vec3 sd=vec3(.50,.43,.31);col=mix(col,sd,inl*smoothstep(-34.-f,-6.,cst)*.8);}
    return col;}

  void main(){
    vec3 d=normalize(M*vec3(q,1.));float H=C.y,wet=mx.x,snow=mx.y;vec2 dh=normalize(d.xz+vec2(1e-5,0.));
    float cov=cld.z,vis=mix(mix(46000.,15000.,cov*cov),4200.,wet);vis=mix(vis,vis*.42,snow*.6);vec3 dl=sc*max(sun.y,.06),gray=mix(cd,cl,.42);
    float ovc=smoothstep(.55,.95,max(cov,wet));float under=smoothstep(cld.x+60.,cld.x-200.,H),dim=mix(1.,.10,ovc*under); // kapalı havada doğrudan güneş kesilir
    vec3 fogc=sky(normalize(vec3(d.x,.004,d.z)));fogc=mix(fogc,gray*1.02,ovc*under*.92);vec3 col;float T=1e9;bool gnd=d.y<-1e-4;
    col=sky(d);
    /* bulut tabanı: alttan bakış */
    if(d.y>.004&&H<cld.x&&cov>.02){float r=(cld.x-H)/d.y;vec2 P=vec2(S.x-(C.x+d.x*r),C.z+d.z*r);float f=r*px/sqrt(max(d.y,.02));float n=cn(P,f),a=mix(dens(n,cov),1.,ovc*ovc*.96),n2=cn(P+vec2(-sun.x,sun.z)*420.,f*1.5);vec3 b=mix(cl*.96,cd,clamp(a*.55+(n-n2)*1.6+.18,0.,1.));b=mix(b,mix(cd*.75,cl*.62,smoothstep(.35,.75,n)),ovc);b+=sc*glow*pow(max(dot(d,sun),0.),12.)*.35*(1.-a*.6);col=mix(col,mix(b,fogc,1.-exp(-r/(vis*.75))),a*(1.-.35*(1.-ovc)*(1.-a)));}
    else if(d.y>.02&&cld.w<.93){float r=9000./d.y;vec2 P=vec2(S.x*.4-d.x*r,d.z*r);float a=smoothstep(.52,.95,nz(P*vec2(.35,1.4),26000.,r*px*2.).r*.6+nz(P*vec2(.5,1.),9000.,r*px*2.).g*.4);col=mix(col,cl*.9+col*.2,a*.38*(1.-ovc)*smoothstep(.02,.2,d.y));} // tüy bulut
    /* dağ silueti: iki sıra, yükseldikçe ufkun altında kalır */
    {float az=atan(d.z,-d.x),e=d.y/max(length(d.xz),.05);for(float i=0.;i<2.;i++){float D=i<1.?42000.:17000.,am=(i<1.?1500.:620.)*(ter.z*1.5+ter.y*.42+ter.w*.4+ter.x*.22);float r=TL(N,vec2(az*(i<1.?.62:.95)+i*.37,.21+i*.4),0.).a*.7+TL(N,vec2(az*2.2,.63+i*.2),0.).r*.3;float y=H+D*e,hm=am*(.18+.95*r*r);if(gnd&&-H/d.y*length(d.xz)<D)continue;float a=smoothstep(-D*px*1.2,D*px*1.2,hm-y)*step(.001,am);
      vec3 m=mix(vec3(.13,.125,.10),vec3(.62,.66,.72),clamp(snow*.8+ter.z*smoothstep(700.,1500.,y)*.8,0.,1.))*(dl*dim*.8+amb);m*=.72+.5*TL(N,vec2(az*3.1,y/2600.),1.).r;col=mix(col,mix(m,fogc,1.-exp(-D/(vis*.8))),a);if(a>.99)T=D;}}
    /* yer */
    if(gnd){float r=-H/d.y;vec2 g=C.xz+d.xz*r;float R=length(d.xz)*r;if(R<(H>3000.?9e5:42000.)){
      vec2 P=vec2(S.x-g.x,g.y);float al=r*px/max(-d.y,.002),ac=r*px;vec2 F=vec2(abs(dh.x)*al+abs(dh.y)*ac,abs(dh.y)*al+abs(dh.x)*ac)+1e-4;DR=vec4(-dh.x,dh.y,al,ac);float f=sqrt(al*ac),mb=vb*.016;vec2 B=F+vec2(mb,0.);float fb2=f+mb*.35;float sea,town;vec3 a=land(P,F,f,H,sea,town);
      float u=rw.x-g.x,L=g.y,aL=abs(L),pm=0.,ge=0.;float rf=.0;float field=0.;
      /* yakın doku: hızla boyuna uzar, titreşmez */
      vec2 Pn=vec2(P.x/(1.+vb*.35),P.y);float g0=nz(Pn,5.3,f).b,g1=nz(Pn,46.,f).b*.45+g0*.55,g2=nz(Pn.yx,170.,f).r,g3=nz(P,640.,fb2).g;
      if(rw.z>.01||wt.x+wt.y>.01){float mow=.5+.5*pt(P.x*.5+P.y,60.,30.,B.x+B.y);vec3 gs2=mix(vec3(.20,.185,.095),vec3(.125,.155,.055),clamp(g3*.8+.25*ter.x+.15*ter.w,0.,1.))*(.72+.30*g1+.32*g2)*(.95+.08*mow);
        float in1=smoothstep(-900.,-500.,u)*smoothstep(rw.y+900.,rw.y+500.,u)*rw.z,ex=max(in1,wt.x+wt.y);field=ex*smoothstep(430.+g3*160.,300.+g3*120.,aL);a=mix(a,gs2,field);sea*=1.-field;town*=1.-field;}
      vec3 pav=vec3(0.);float pc=0.,wh=0.,ye=0.;
      if(rw.z*wt.z>.005){ // pist
        float hv=22.5,ip=bx(u,-60.,rw.y+60.,B.x),run=bx(u,0.,rw.y,B.x);float w=rw.z*wt.z;float c0=bx(L,-hv-1.,hv+1.,F.y)*ip,shd=bx(L,-30.,30.,F.y)*bx(u,-75.,rw.y+75.,B.x);
        float um=u<rw.y*.5?u:rw.y-u,Lm=u<rw.y*.5?L:-L; // iki uç simetrik
        vec3 as=vec3(.076,.078,.082)*(.80+.24*g1+.36*g2+.18*(nz(vec2(P.x*.06,P.y*3.),60.,F.y*3.).g));as=mix(as,as*1.16,pt(L+3.75,7.5,.16,F.y)*.8);
        float rub=smoothstep(60.,330.,um)*smoothstep(1050.,520.,um)*(exp(-sq((aL-3.4)/2.3))*.9+exp(-sq(aL/8.))*.35)*(.7+.6*nz(vec2(P.x*.05,P.y*5.),40.,F.y*5.).r);as*=1.-.62*clamp(rub,0.,1.);
        wh+=pt(um-78.,50.,30.,B.x)*bx(L,-.45,.45,F.y)*step(70.,um);wh+=(bx(aL,21.1,22.0,F.y))*run;wh+=bx(um,6.,36.,B.x)*pt(aL-1.2,3.4,1.75,F.y)*bx(aL,1.2,20.7,F.y);wh+=bx(um,0.,1.8,B.x)*bx(aL,0.,22.,F.y);wh+=bx(um,400.,455.,B.x)*bx(aL,5.4,14.4,F.y);
        for(float k=1.;k<5.;k++){if(k>2.5&&k<3.5)continue;float n3=k<1.5?3.:k<2.5?2.:1.;wh+=bx(um,150.*k,150.*k+22.5,B.x)*pt(aL-9.,3.,1.8,F.y)*bx(aL,9.,9.+3.*n3-1.1,F.y);}
        vec2 tn=vec2(.5-Lm/13.,(um-46.)/15.);if(tn.x>0.&&tn.x<1.&&tn.y>0.&&tn.y<1.)wh+=texture2DGradEXT(G,tn,vec2(F.y/13.,0.),vec2(0.,F.x/15.)).r;
        wh*=(1.-.35*clamp(rub,0.,1.))*(.80+.25*g2);pav=mix(pav,mix(vec3(.105,.10,.088)*(.8+.4*g2),as,c0),1.);pc=max(pc,max(c0*1.,shd*.92)*w);wh*=w*ip;}
      if(wt.y>.005){ // taksi yolu
        vec3 as=vec3(.092,.093,.095)*(.80+.24*g1+.38*g2);as*=1.-.18*exp(-sq((aL-2.9)/1.3));as=mix(as,as*.6,pt(P.x,40.,.06,B.x)*.6);float c0=bx(L,-12.,12.,F.y),s2=bx(L,-19.,19.,F.y),ap2=smoothstep(-66.,-64.5,-abs(L+90.)+24.);pav=mix(pav,mix(mix(vec3(.115,.108,.09)*(.8+.4*g2),vec3(.30,.295,.28)*(.84+.3*g2),ap2),as,c0),wt.y);pc=max(pc,max(max(c0,s2*.9),ap2)*wt.y);ye+=(bx(L,-.09,.09,F.y)*1.+bx(aL,11.2,11.35,F.y)+bx(aL,11.5,11.65,F.y))*wt.y;}
      if(wt.x>.005){ // apron: beton plak, derz, yağ izi, yer çizgileri
        vec3 cc=vec3(.305,.300,.285)*(.80+.20*g1+.34*g2);float sl=h1(floor(P/7.5));cc*=.93+.12*sl*step(f,3.);float jn=max(pt(P.x+.02,7.5,.045,B.x),pt(P.y+.02,7.5,.045,F.y));cc*=1.-.6*jn;cc*=1.-.42*smoothstep(.60,.86,nz(P,34.,f).r)*smoothstep(9.,2.,abs(aL-3.))*step(-40.,g.x);float x0=S.y-g.x; // x0: park noktasına göre
        pav=mix(pav,cc,wt.x/(wt.x+wt.y+wt.z*rw.z+1e-3));pc=max(pc,wt.x*bx(L,-120.,78.,F.y));float bay=pt(L+27.,54.,.16,F.y),in2=bx(aL,0.,27.,F.y);
        ye+=(bx(L,-.09,.09,F.y)*bx(x0,-60.,10.,B.x)+bx(L,-1.4,1.4,F.y)*bx(x0,9.9,10.2,B.x))*wt.x;float rx=max(abs(x0+6.)-23.5,aL-20.5);wh+=0.;ge=(bx(rx,-.12,.12,max(F.x,F.y))*step(.35,fract((x0+L)*.25)))*wt.x;wh+=(bx(L,-46.,-45.8,F.y)+bx(L,-38.2,-38.,F.y)+pt(P.x,6.,3.,B.x)*bx(L,-42.1,-41.95,F.y))*wt.x;}
      a=mix(a,pav,pc);
      if(wt.x>.01){float s1=bx(L,112.,135.,F.y),s2=bx(L,300.,345.,F.y);a=mix(a,vec3(.095)*(.8+.4*g2),max(s1,s2)*wt.x);ye+=bx(L,123.3,123.7,F.y)*wt.x;wh+=(bx(L,301.,302.,F.y)+bx(L,343.,344.,F.y)+pt(P.x,50.,30.,B.x)*bx(L,322.,323.,F.y))*wt.x;} // karşıda taksi yolu ve pist
      float pk=smoothstep(.62,.40,nz(vec2(P.x*.35,P.y),70.,fb2).r+.16*nz(P,9.,f).b)*wet; // su birikintisi
      if(snow>.01){float n4=nz(P,300.,fb2).r*.5+nz(vec2(Pn.x*.4,P.y),40.,f).g*.5;float cv=snow*mix(1.,smoothstep(.50,.72,n4+.22*smoothstep(8.,24.,aL)+.1*(1.-wt.z))*.85,pc);vec3 sw=vec3(.74,.78,.84)*(.90+.10*g2+.06*g1);sw*=1.-.5*town;a=mix(a,sw,cv*(1.-sea));wh*=1.-cv*.8;ye*=1.-cv*.8;ge*=1.-cv*.8;}
      a=mix(a,vec3(.70,.70,.68)*(.9+.12*g1),min(wh,1.)*.92);a=mix(a,vec3(.62,.42,.05),min(ye,1.)*.95);a=mix(a,vec3(.50,.055,.03),min(ge,1.)*.85);a*=1.-(.34*wet*(1.-sea)+.22*pk);
      /* ışık ve gölge */
      float cs=1.;if(cov>.05&&H<cld.x+50.){vec2 k=vec2(-sun.x,sun.z)*cld.x/max(sun.y,.25);cs=1.-.72*dens(cn(P+k,f+90.),cov)*(1.-ovc);}else if(cov>.05)cs=1.-.5*cov;float ao=0.,ds=0.;if(H<900.&&R<70.+H*3.&&wt.x+wt.y+wt.z>.5)ds=shade(vec2(g.x,g.y),max(0.,sh.x),ao)*(1.-.85*ovc*under);
      vec3 li=dl*dim*cs*(1.-.93*ds)+amb*mix(1.,1.7,ovc*under)*(1.-.75*ao);
      if(nite>.05){ // apron ve pist çevresi ışığı, iniş farı
        li+=vec3(1.,.80,.55)*nite*wt.x*(.20+.34*exp(-sq((L+62.)/40.)))*(1.-.7*ao)*(1.-.35*ds);float lx=-(g.x+4.),lo=mx.z*exp(-sq(aL/(5.+max(lx,0.)*.17)))*smoothstep(4.,26.,lx)*exp(-max(lx,0.)/85.)*smoothstep(170.,20.,sh.x)*(wt.z*1.25+wt.y*.45)*mx.w;li+=vec3(1.,.93,.80)*lo*1.1*nite;}
      vec3 c=a*li;
      /* deniz ve ıslak zemin yansıması */
      if(sea>.01||wet>.01){vec2 Q=mat2(.8,.6,-.6,.8)*P,q3=mat2(.36,.93,-.93,.36)*P;vec2 k1=(nz(Q+t*vec2(5.,2.),233.,f).rg-.5)*.7*smoothstep(3.,.8,f)+(nz(q3-t*vec2(2.,4.),61.,f).gr-.5)*.6*smoothstep(.7,.16,f)+(nz(P,1730.,f).rg-.5)*.55+(nz(q3,787.,f).gr-.5)*.55;float far=smoothstep(2.,60.,f);
        if(sea>.01){vec3 n=normalize(vec3(k1.x*.30,1.,k1.y*.30)),rd=reflect(d,n);rd=normalize(vec3(rd.x,abs(rd.y)+.02,rd.z));float fr=.02+.98*pow(1.-clamp(dot(-d,n),0.,1.),5.);fr=min(fr,.62);vec3 w=mix(vec3(.010,.040,.062),vec3(.02,.085,.095),smoothstep(.55,.9,nz(P,5200.,f).r)*.5)*(dl*dim+amb*1.6);vec3 rs=mix(sky(rd),gray,ovc*under*.9);w=mix(w,rs,fr);float sp=pow(max(dot(rd,sun),0.),mix(260.,26.,far));w+=sc*dim*sp*mix(2.6,.55,far)*(1.-nite*.5);w+=vec3(.24)*smoothstep(.70,.86,nz(Q*vec2(1.,2.2)+t*vec2(3.,1.),43.,f).a*.72+nz(q3,19.,f).g*.34)*smoothstep(.45,.75,nz(q3,787.,f).r)*smoothstep(.3,.08,f)*(dl*dim+amb);c=mix(c,w,sea);}
        if(wet>.01){float fr=mix(.05,.55,pow(1.-clamp(-d.y,0.,1.),4.))*wet*pc*(.35+.65*pk);vec3 rd=normalize(vec3(d.x+k1.x*.05,-d.y+.02,d.z+k1.y*.05)),rs=min(sky(rd),vec3(1.1,.85,.62));c=mix(c,mix(rs,gray,.8*ovc)*(1.-.8*max(ao,ds*.6)),fr*(1.-sea));}}
      /* gece ışıkları */
      if(nite>.05){vec3 gl=vec3(0.);if(rw.z*wt.z>.02){float w=rw.z*wt.z;float i=clamp(floor(u/60.+.5),0.,floor(rw.y/60.)),du=u-i*60.;vec3 wc=u>rw.y-600.?vec3(1.,.72,.25):vec3(1.,.93,.80);gl+=wc*dots(vec2(du,(aL-23.7)*sign(L)),.12)*3.2*w;float j=clamp(floor(u/15.+.5),0.,floor(rw.y/15.));gl+=vec3(1.,.95,.85)*dots(vec2(u-j*15.,L),.06)*1.7*w;gl+=vec3(.12,1.,.35)*dots(vec2(u,fract(L/3.+.5)*3.-1.5),.12)*bx(aL,0.,22.6,F.y)*3.*w;gl+=vec3(1.,.08,.04)*dots(vec2(u-rw.y,fract(L/3.+.5)*3.-1.5),.12)*bx(aL,0.,22.6,F.y)*3.*w;
            float k=clamp(floor(u/30.+.5),-28.,-1.);gl+=vec3(1.,.95,.85)*dots(vec2(u-k*30.,max(abs(L)-1.6,0.)*sign(L)),.25)*4.*w;gl+=vec3(1.,.95,.85)*dots(vec2(u+300.,max(abs(L)-14.,0.)*sign(L)),.3)*4.*w;for(float m=0.;m<4.;m++){float pa=atan(H,-(300.-rw.x)+C.x*0.+0.001);float an=atan(max(0.,H-0.),max(1.,300.-rw.x));float lim=(2.5+m*.333)*.01745;gl+=mix(vec3(1.,.07,.04),vec3(1.,.97,.9),smoothstep(lim-.0006,lim+.0006,an))*dots(vec2(u-300.,L-36.-(3.-m)*9.),.4)*5.*w;}}
        if(wt.y>.02){float j=floor(P.x/15.+.5);gl+=vec3(.15,1.,.35)*dots(vec2(P.x-j*15.,L),.07)*1.8*wt.y;float i=floor(P.x/45.+.5);gl+=vec3(.12,.28,1.)*dots(vec2(P.x-i*45.,(aL-14.)*sign(L)),.12)*2.6*wt.y;}
        {vec2 q2=mat2(.86,.51,-.51,.86)*P/62.,i=floor(q2),o=h2(i)-.5,v=mat2(.86,-.51,.51,.86)*(fract(q2)-.5-o*.7)*62.;float n=h1(i+5.3),dn=mix(.05,1.,town)*(1.-sea)*(1.-field);float on=step(1.-dn*.85,n);float tw=.8+.2*sin(t*3.+n*90.);vec3 lc=n>.93?vec3(.8,.9,1.):vec3(1.,.66,.30);float near2=smoothstep(26.,9.,f);gl+=lc*(dots(v,.9)*on*2.6*tw*near2+(1.-near2)*town*(1.-sea)*(1.-field)*.075*(.2+2.2*pow(nz(P,2600.,f*.5).b,3.)));}
        gl*=smoothstep(.05,.7,nite)*exp(-R/(vis*.6));c+=gl/(1.+.55*max(gl.r,max(gl.g,gl.b)));}
      float tau=r/vis*(1.-exp(-H/1800.))*1800./max(H,1.);c=mix(c,fogc,1.-exp(-tau*1.15));col=c;T=r;}
      else if(T>1e8)col=fogc;}
    /* bulut tepesi: üstten bakış, yükseklik alanı üç adımda bulunur */
    if(d.y<-.002&&H>cld.y-30.&&cov>.02){float Dt=max(H-cld.y,2.),g=min(1.,-d.y*2.2),th=min(cld.y-cld.x,900.)*g,q0=.80-cov*.74,h=.6,n=0.,r=0.,f=1.;vec2 P;for(float i=0.;i<3.;i++){r=(Dt+th*(1.-h))/-d.y;P=vec2(S.x-(C.x+d.x*r),C.z+d.z*r);f=r*px/sqrt(max(-d.y,.01));n=cn(P,i<2.?f+190.:f);h=mix(h,smoothstep(q0-.04,q0+.42,n),.7);} // yükseklik yumuşak gürültüden: yüzey kendi üstüne katlanmaz
      float a=smoothstep(q0-.02,q0+.10,n);if(a>.002){vec2 s2=vec2(-sun.x,sun.z);s2/=max(length(s2),.05);float e=110.+f*2.,b=cn(P+s2*e,f+10.),bb=cn(P+s2*e*5.,f+60.),lo=smoothstep(700.,90.,f);float lt=clamp(.24+(n-b)*mix(2.2,4.2,lo)+(n-bb)*1.25+h*.42,0.,1.);vec3 c=mix(cd,cl,lt);c+=sc*glow*pow(max(dot(d,sun),0.),6.)*.25;col=mix(col,mix(c,fogc,1.-exp(-r/(vis*2.4))),a);}}
    /* bulutun içi */
    float in3=smoothstep(cld.x-70.,cld.x+60.,H)*smoothstep(cld.y+60.,cld.y-60.,H)*smoothstep(.08,.5,cov);if(in3>.001){vec2 m=vec2(S.x/900.,.0);float br=TL(N,vec2(S.x/5200.,.31),2.).r;float th=in3*smoothstep(.62-cov*.9,.86-cov*.75,br+.10);float w=TL(N,vec2(atan(d.z,-d.x)*.5+S.x*.0008,d.y*.8),1.).r;vec3 c=mix(cd,cl,.50+.32*d.y+.16*w);c+=sc*glow*pow(max(dot(d,sun),0.),4.)*.12;col=mix(col,c,th*(.93+.07*w));}
    gl_FragColor=vec4(col*.92,1.);
  }`;

  /* Hız çizgileri: her parçacık gaz yolunda gerçek eksenel hızla (ağır çekim oranında) ilerler */
  class Flow {
    constructor(scene, n) {
      this.n = n; this.p = new Float32Array(n * 6); this.c = new Float32Array(n * 6); this.s = [];
      for (let i = 0; i < n; i++) { const core = i % 20 < 9; this.s.push({ core, x: -1.7 + Math.random() * 6.4, u: Math.sqrt(Math.random()) * .92 + .04, f: Math.random() * TAU, rv: Math.random(), rx: 0, j: Math.random() }); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage));
      this.m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false })); this.m.frustumCulled = false; scene.add(this.m);
      this.N = 70; this.x0 = -1.7; this.x1 = 5.2; this.tab = { cv: new Float32Array(this.N), bv: new Float32Array(this.N), ct: [], bt: [] }; for (let i = 0; i < this.N; i++) { this.tab.ct.push(new THREE.Color()); this.tab.bt.push(new THREE.Color()); }
      this.col = new THREE.Color(); this.density = 1;
    }
    tables(e, eng) { // v = ṁ R T / (P A)
      const R = 287, N = this.N, wc = e.W3, w4 = Math.max(0, e._o.W4) + .14 * Math.max(0, e.W3), K = [[-1.7, e.Pa], [0, e.P2], [.66, e.P25], [1.02, e.P25], [1.5, e.P3], [1.85, e.P4], [2.03, e.P45], [2.5, e.P5], [2.95, Math.max(e.Pa, e._o.nc.pe)], [5.2, e.Pa]];
      const P = x => { let i = 0; while (i < K.length - 2 && x > K[i + 1][0]) i++; return lerp(K[i][1], K[i + 1][1], clamp((x - K[i][0]) / (K[i + 1][0] - K[i][0]), 0, 1)); };
      for (let i = 0; i < N; i++) {
        const x = lerp(this.x0, this.x1, i / (N - 1)), c = path(CORE, x), b = path(BYP, x), Ac = Math.PI * (c[1] ** 2 - c[0] ** 2), Ab = Math.PI * (b[1] ** 2 - b[0] ** 2);
        const T = x < 0 ? lerp(e.Ta, e.T2, sm(-1.7, -.8, x)) : x > 3 ? lerp(e.T5, e.Ta, sm(3, 6.5, x)) : eng.tempAt(x, e), W = x < .34 ? e.W25 : x < 1.6 ? wc : w4;
        let v = W * R * T / (P(x) * Math.max(.02, Ac)); if (x > 2.95) v = lerp(e.a.v8, e.V0, sm(3, 7, x)); if (x < -1) v = lerp(Math.max(e.V0, v * .5), v, sm(-1.7, -1, x)); this.tab.cv[i] = clamp(v, -250, 700);
        const Tb = x < .02 ? (x < 0 ? lerp(e.Ta, e.T2, sm(-1.7, -.8, x)) : e.T2) : x > 2.4 ? lerp(e.T13, e.Ta, sm(2.4, 5, x)) : lerp(e.T2, e.T13, sm(0, .2, x)), Pb = x < 0 ? e.P2 : x < 2.27 ? e.P13 : e.Pa;
        let vb = e.Wb * R * Tb / (Pb * Ab); if (x > 2.27) vb = lerp(e.a.v18, e.V0, sm(2.4, 6.5, x)); if (x < -1) vb = lerp(Math.max(e.V0, vb * .5), vb, sm(-1.7, -1, x)); this.tab.bv[i] = clamp(vb, -200, 600);
        heat(T, this.tab.ct[i]); heat(Tb, this.tab.bt[i]);
      }
    }
    update(e, eng, dt, slow, t) {
      const vis = eng.explode < .02 && this.density > 0; this.m.visible = vis; if (!vis) return; this.tables(e, eng);
      const { p, c, tab, N } = this, k = 1 / Math.max(slow, 60), nr = Math.floor(this.n * this.density), ks = Math.max(slow, 60), sw = -e.n1 * 140 / ks, open = !eng.nacelle; this.m.geometry.setDrawRange(0, nr * 2);
      for (let i = 0; i < nr; i++) {
        const s = this.s[i], V = s.core ? tab.cv : tab.bv, C = s.core ? tab.ct : tab.bt, T = s.core ? CORE : BYP;
        const q = clamp((s.x - this.x0) / (this.x1 - this.x0) * (N - 1), 0, N - 1.001), i0 = q | 0; let v = lerp(V[i0], V[i0 + 1], q - i0), dx = v * k * dt;
        const inRev = !s.core && e.rev > .05 && s.rv < e.rev && (s.rx > 0 || (s.x > 1.12 && s.x < 1.4));
        let x, r, x2, r2;
        if (inRev) { // kaskatlardan öne sapma
          s.rx += Math.abs(dx) * .9; const a = Math.min(s.rx, 3), a2 = a + .08, h = z => [1.2 + .16 * Math.sin(Math.min(z * 3, 2.2)) - .85 * Math.max(0, z - .3), .84 + .62 * Math.pow(z, .75)]; [x, r] = h(a); [x2, r2] = h(a2); v = 180; if (a > 1.9) { s.rx = 0; s.x = this.x0; }
        } else {
          s.rx = 0; s.x += dx; if (s.x > this.x1 || s.x < this.x0 - .1) { s.x = dx < 0 ? this.x0 : this.x0 + Math.random() * .3; s.f = Math.random() * TAU; if (dx < 0) s.x = .9 + Math.random() * .8; }
          x = s.x; const len = clamp(v * .00042, -.12, .22) + .004; x2 = x - len; const a = path(T, x), b = path(T, x2); r = lerp(a[0], a[1], s.u); r2 = lerp(b[0], b[1], s.u);
          if (x > .02 && x < (s.core ? 1.5 : .62)) s.f += sw * dt * (s.core ? 1.2 : 1); else if (s.core && x > 1.62 && x < 1.86) s.f += Math.sin(t * 9 + s.j * 40) * dt * 1.1; else if (s.core && x > 2.95) r += Math.sin(t * 6 + s.j * 60) * .02 * (x - 2.95);
        }
        const o = i * 6, cf = Math.cos(s.f), sf = Math.sin(s.f); p[o] = x; p[o + 1] = r * cf; p[o + 2] = r * sf; p[o + 3] = x2; p[o + 4] = r2 * cf; p[o + 5] = r2 * sf;
        const cc = C[i0], fade = Math.min(1, Math.abs(v) / 40) * (inRev ? 1 - s.rx / 1.95 : sm(-1.7, -1.3, x) * (1 - sm(3.4, 5.1, x))) * (.35 + .65 * s.j) * (open && !s.core && x > .9 && x < 2.9 ? .3 : 1), hot = s.core && x > 1.6 ? 1.35 : 1; for (let j = 0; j < 2; j++) { const f = (j ? .12 : 1) * fade * hot; c[o + j * 3] = cc.r * f; c[o + j * 3 + 1] = cc.g * f; c[o + j * 3 + 2] = cc.b * f; }
      }
      this.m.geometry.attributes.position.needsUpdate = true; this.m.geometry.attributes.color.needsUpdate = true;
    }
  }

  /* Yanma odası alevi, egzoz ve surge patlaması: gürültü tabanlı eklemeli kabuklar */
  class Flame {
    constructor(root, eng) {
      this.eng = eng; this.shells = []; const V = 'varying vec2 u;varying vec3 vn,vv;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);vn=normalMatrix*normal;vv=-m.xyz;gl_Position=projectionMatrix*m;}';
      const mk = (pts, frag, U, parent) => { const m = new THREE.ShaderMaterial({ uniforms: Object.assign({ t: { value: 0 }, a: { value: 0 }, b: { value: 0 } }, U), vertexShader: V, fragmentShader: NOISE + 'varying vec2 u;varying vec3 vn,vv;uniform float t,a,b,s;' + frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), me = new THREE.Mesh(revolve(pts, { seg: 80 }), m); me.frustumCulled = false; parent.add(me); this.shells.push(m); return me; };
      this.comb = new THREE.Group(); eng.mods.comb.add(this.comb);
      const F = `void main(){float x=clamp(u.y/.2,0.,1.),wb=(fb(vec2(floor(u.x*20.)*7.3+s*3.,t*2.6))-.45)*.5*x,c=abs(fract(u.x*20.+wb)-.5)*2.;float n=fb(vec2(u.x*64.+s*9.,x*3.2-t*5.)),n2=fb(vec2(u.x*150.,x*7.-t*9.+s));
        float wd=.30+.62*smoothstep(0.,.45,x),core=smoothstep(wd,wd*.15,c)*smoothstep(.0,.05,x);float f=core*(.95-.35*x)+(n-.5)*1.5*smoothstep(.05,.4,x)+(n2-.5)*.5-.12-x*.28;f=clamp(f,0.,1.)*smoothstep(1.,.62,x);f*=f*(3.-2.*f);
        vec3 col=mix(vec3(.10,.30,1.1),mix(vec3(1.25,.20,.02),vec3(1.5,.82,.26),f*f),smoothstep(.04,.26,x));gl_FragColor=vec4(col*f*a*.46,1.);}`;
      [.285, .31, .335].forEach((r, i) => mk([[1.64, r], [1.84, lerp(r, .33, .5)]], F, { s: { value: i } }, this.comb));
      // türbin çıkışı parıltısı ve egzoz jeti
      this.jet = new THREE.Group(); root.add(this.jet);
      const J = `void main(){float x=clamp(u.y/2.4,0.,1.);float n=fb(vec2(u.x*22.+s*3.,x*7.-t*3.4));float rim=pow(clamp(abs(dot(normalize(vn),normalize(vv))),0.,1.),1.6);float f=(n*1.3-.32)*pow(1.-x,1.8)*rim;gl_FragColor=vec4(mix(vec3(.55,.22,.10),vec3(.75,.55,.45),x)*max(f,0.)*a,1.);}`;
      [[.42, .5], [.33, .36], [.2, .22]].forEach(([r, r2], i) => mk([[2.94, r], [3.7, lerp(r, r2, .4)], [5.3, r2]], J, { s: { value: i } }, this.jet));
      const G = `void main(){float x=clamp(u.y/1.9,0.,1.);float n=fb(vec2(u.x*14.+s*4.,x*5.-t*7.));float rim=.35+.65*abs(dot(normalize(vn),normalize(vv)));float f=clamp(n*1.9-.35-x*1.1+a*.35,0.,1.)*rim*smoothstep(1.,.6,x);vec3 c=mix(vec3(1.2,.18,.02),vec3(1.8,1.2,.5),f);gl_FragColor=vec4(c*f*a*1.6,1.);}`;
      this.back = new THREE.Group(); root.add(this.back); [[.4, .62], [.24, .4]].forEach(([r, q], i) => mk([[2.9, r], [3.8, lerp(r, q, .8)], [4.8, q * .7]], G, { s: { value: i } }, this.back));
      this.front = new THREE.Group(); root.add(this.front); [[.44, .7], [.3, .42]].forEach(([r, q], i) => mk([[-.15, r], [-1.1, lerp(r, q, .8)], [-2.0, q * .5]], G, { s: { value: i + 5 } }, this.front));
      this.light = new THREE.PointLight('#ff8a3c', 0, 1.5, 2); this.light.position.set(1.72, .16, .3); eng.mods.comb.add(this.light);
      this.boom = new THREE.PointLight('#ff9a4a', 0, 9, 2); root.add(this.boom);
    }
    update(e, t, dt) {
      for (const m of this.shells) m.uniforms.t.value = t % 500;
      const set = (g, a) => { g.visible = a > .004; for (const c of g.children) if (c.material) c.material.uniforms.a.value = a; };
      const p = clamp(e.wf / .9, 0, 1.2); this.pw = e.flame * (.55 + .75 * Math.sqrt(p)); set(this.comb, this.pw); this.light.intensity = this.pw * (.5 + .1 * Math.sin(t * 31) * Math.sin(t * 17));
      const ex = this.eng.explode < .02; set(this.jet, ex ? clamp(e.a.v8 / 450, 0, 1.2) * .5 * sm(450, 900, e.T5) : 0);
      const s = ex ? e.surge ** 2 : 0; set(this.back, Math.max(s * 1.3, (this.tg || 0) * .95, ex ? sm(1400, 1900, e.T5) * .6 : 0)); set(this.front, s * .9); this.boom.intensity = Math.max(s * 14, (this.tg || 0) * 5); this.boom.position.x = s > .02 && Math.sin(t * 40) > 0 ? -.9 : 3.4;
    }
  }

  /* Yağış: uçuşta motorun çevresinden geçen çizgiler, hücrede girişe püskürtülen su. Konumlar gölgelendiricide hesaplanır. */
  class Rain {
    constructor(scene, n) {
      const s = new Float32Array(n * 8); for (let i = 0; i < n; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); s.set([a, b, c, 0, a, b, c, 1], i * 8); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('sd', new THREE.BufferAttribute(s, 4)); this.u = { o: { value: 0 }, m: { value: 0 }, f: { value: 0 }, a: { value: 0 } };
      this.me = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 sd;uniform float o,m,f;varying float c;void main(){vec3 p;
        if(f>.5){float w=1.-m;p=vec3(mix(-6.,8.,fract(sd.x+o*(4.+13.*m)/14.)),mix(-3.2,3.4,fract(sd.y-o*(.25+.9*w)*.6)),mix(-4.,4.2,sd.z));float r=length(p.yz);c=(p.x>-1.12&&r<1.08&&(r>.74||p.x>.0))?0.:smoothstep(-6.,-4.5,p.x)*smoothstep(8.,5.,p.x);if(p.x>2.&&r<1.2)c=0.;p-=sd.w*vec3(.16+.34*m,-.13*w-.01,0.);}
        else{float q=fract(sd.x+o*(.42+.3*sd.y)),u=q-sd.w*.034,R=sqrt(sd.y)*mix(1.25,.7,smoothstep(.1,.74,u)),a=sd.z*6.2832;p=vec3(mix(-3.3,-.02,u),R*cos(a)+.12*(1.-u),R*sin(a));c=smoothstep(.02,.2,q)*smoothstep(1.,.86,q)*.85;}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`, fragmentShader: 'uniform float a;varying float c;void main(){gl_FragColor=vec4(vec3(.52,.66,.72)*c*a,1.);}' }));
      this.me.frustumCulled = false; this.me.visible = false; scene.add(this.me);
    }
    update(e, dt, k) { const u = this.u; u.a.value += ((e.wet ? .5 : 0) - u.a.value) * Math.min(1, dt * 1.5); this.me.visible = u.a.value > .01; u.o.value = (u.o.value + dt) % 1000; u.m.value = clamp(e.mach / .8, 0, 1); u.f.value = k > .35 ? 1 : 0; }
  }

  /* Genel amaçlı duman / ateş / tüy parçacıkları */
  class Puffs {
    constructor(scene) {
      const n = this.n = 900; this.d = []; for (let i = 0; i < n; i++) this.d.push({ l: 0 });
      const g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3).fill(999); this.c = new Float32Array(n * 4); this.z = new Float32Array(n);
      g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.z, 1));
      this.u = { h: { value: 800 } };
      const mk = blend => new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'attribute vec4 col;attribute float sz;varying vec4 c;uniform float h;void main(){c=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(400.,sz*h/-m.z);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec4 c;void main(){vec2 q=gl_PointCoord-.5;float a=smoothstep(.5,.0,length(q));a*=a;gl_FragColor=vec4(c.rgb*a,abs(c.a)*a);}' }));
      this.m = mk(); this.m.frustumCulled = false; this.m.renderOrder = 5; scene.add(this.m); this.i = 0;
    }
    add(o) { const q = this.d[this.i = (this.i + 1) % this.n]; Object.assign(q, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: .1, g: .2, l: 1, m: 1, r: 1, gr: 1, b: 1, k: 1, buoy: 0, fire: 0 }, o); q.m = q.l; }
    update(dt) {
      this.d.forEach((q, i) => {
        if (q.l <= 0) { this.z[i] = 0; return; } q.l -= dt; const a = clamp(q.l / q.m, 0, 1); q.vy += q.buoy * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.g * dt; const j = i * 3, w = i * 4, p = this.p, c = this.c; p[j] = q.x; p[j + 1] = q.y; p[j + 2] = q.z; this.z[i] = q.s;
        const f = q.k * Math.min(1, a * 1.6) * Math.min(1, (1 - a) * 8 + .1); if (q.fire) { c[w] = 1.8 * f; c[w + 1] = (.25 + .75 * a * a) * f; c[w + 2] = .12 * a * a * f; c[w + 3] = .12 * f; } else { c[w] = q.r * f; c[w + 1] = q.gr * f; c[w + 2] = q.b * f; c[w + 3] = f; }
      });
      const A = this.m.geometry.attributes; A.position.needsUpdate = A.col.needsUpdate = A.sz.needsUpdate = true;
    }
  }

  /* Kıvılcım: hız yönünde uzayan kısa parlak çizgiler */
  class Sparks {
    constructor(scene, n) {
      this.n = n; this.d = Array.from({ length: n }, () => ({ l: 0 })); this.i = 0; this.p = new Float32Array(n * 6); this.c = new Float32Array(n * 6);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage));
      this.m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m);
    }
    add(x, y, z, vx, vy, vz, l) { const q = this.d[this.i = (this.i + 1) % this.n]; Object.assign(q, { x, y, z, vx, vy, vz, l, m: l }); this.m.visible = true; }
    update(dt) {
      if (!this.m.visible) return; let k = 0; const { p, c } = this;
      for (const q of this.d) { if (q.l <= 0) continue; q.l -= dt; q.vy -= 5 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const a = clamp(q.l / q.m, 0, 1), o = k++ * 6, L = .022; p[o] = q.x; p[o + 1] = q.y; p[o + 2] = q.z; p[o + 3] = q.x - q.vx * L; p[o + 4] = q.y - q.vy * L; p[o + 5] = q.z - q.vz * L; c[o] = 4 * a; c[o + 1] = 2.6 * a * a; c[o + 2] = 1.1 * a * a * a; c[o + 3] = 1.1 * a; c[o + 4] = .25 * a; c[o + 5] = 0; }
      const g = this.m.geometry; g.setDrawRange(0, k * 2); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; if (!k) this.m.visible = false;
    }
  }

  class Effects {
    constructor(scene, eng) { this.scene = scene; this.eng = eng; this.flow = new Flow(scene, 5200); this.flame = new Flame(eng.root, eng); this.puffs = new Puffs(scene); this.sky = new Sky(scene); this.sky.buildCell(scene, eng.env, eng); this.world = null; this.wld = null; this.air = null; this.wasOn = false; this.rain = new Rain(scene, 700); this.spk = new Sparks(scene, 480); this.pk = 0; this.fl = 0; this.tg = 0; this.rubT = 0; this.t = 0; this.shake = 0; this.acc = 0;
      const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#e8e8e2', roughness: .8, side: THREE.DoubleSide }), d = new THREE.MeshStandardMaterial({ color: '#454c50', roughness: .8, side: THREE.DoubleSide }), b = new THREE.Mesh(new THREE.SphereGeometry(.075, 12, 8), m); b.scale.set(2, 1, 1); g.add(b);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(.022, .08, 6), new THREE.MeshStandardMaterial({ color: '#e0a21a' })); beak.rotation.z = -Math.PI / 2; beak.position.x = .18; g.add(beak); this.wings = [1, -1].map(s => { const w = new THREE.Group(), q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([.07, 0, 0, -.09, 0, 0, .02, .02, s * .2, -.1, .02, s * .22, -.12, 0, s * .42], 3)); q.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); q.computeVertexNormals(); w.add(new THREE.Mesh(q, d)); g.add(w); return w; }); g.visible = false; scene.add(g); this.bird = g; this.bt = -1; }
    /* Işıklar: L = {sun, fill, head, hemi, R, scene}. Hücredeki ilk değerler saklanır, hücreye dönünce aynen geri yüklenir. */
    setLights(L) { this.L = L; const c = x => x.color.clone(), s = L.sun, k = s.shadow.camera; this.L0 = { sun: [c(s), s.intensity, s.position.clone(), s.target.position.clone()], fill: [c(L.fill), L.fill.intensity], head: c(L.head), hemi: [c(L.hemi), L.hemi.groundColor.clone(), L.hemi.intensity], cam: [k.left, k.right, k.top, k.bottom, k.near, k.far], bias: [s.shadow.bias, s.shadow.normalBias] }; this.envs = {}; this.envNow = this.eng.env; }
    light(on, dt) {
      const L = this.L; if (!L || (!on && !this.wasOn)) return; const s = L.sun, O = this.L0, sh = s.shadow; let env = this.eng.env, far = false;
      if (!on) { s.color.copy(O.sun[0]); s.intensity = O.sun[1]; s.position.copy(O.sun[2]); s.target.position.copy(O.sun[3]); L.fill.color.copy(O.fill[0]); L.fill.intensity = O.fill[1]; L.head.color.copy(O.head); L.hemi.color.copy(O.hemi[0]); L.hemi.groundColor.copy(O.hemi[1]); L.hemi.intensity = O.hemi[2]; }
      else {
        const W = this.wld, T = TOD[W.tod] || TOD.gun, l = T.L, k = this.wasOn ? Math.min(1, dt * 1.6) : 1, C = this._c || (this._c = new THREE.Color()), mix = (c, h) => c.lerp(C.set(h), k), to = (o, p, v) => { o[p] += (v - o[p]) * k; }, u = W.u, H = this.world.agl || 0, ovc = u.cld.value.z > .5 || u.mx.value.x > .4 ? clamp(Math.max((u.cld.value.z - .5) * 2, u.mx.value.x), 0, 1) * clamp((u.cld.value.y - H) / 200, 0, 1) : 0;
        mix(s.color, l[0]); to(s, 'intensity', l[1] * (1 - .72 * ovc)); mix(L.fill.color, l[2]); to(L.fill, 'intensity', l[3]); mix(L.head.color, '#f1f4f8'); L.head.color.multiplyScalar(1); mix(L.hemi.color, l[4]); mix(L.hemi.groundColor, l[5]); to(L.hemi, 'intensity', l[6] * (1 + .5 * ovc));
        const d = this._d || (this._d = new THREE.Vector3()); d.copy(W.sd).transformDirection(W.Ri); far = !!(this.air && this.air.far); s.target.position.set(far ? 5.5 : .9, far ? 1.5 : 0, far ? -4.8 : 0); s.position.copy(d).multiplyScalar(far ? 40 : 7).add(s.target.position); const gr = T.night > .9 && /apron|taxi/.test(this.world.place), key = W.tod + (gr ? 1 : 0); if (T.night > .9 && !gr) { to(L.fill, 'intensity', l[3] * .3); to(L.hemi, 'intensity', l[6] * .6); } env = this.envs[key] || (this.envs[key] = makeSkyEnv(L.R, T.env, new THREE.Vector3(...T.sun).normalize(), l[0], gr));
      }
      const c = sh.camera, v = far ? [-24, 24, 20, -20, 4, 80] : O.cam; if (c.left !== v[0]) { [c.left, c.right, c.top, c.bottom, c.near, c.far] = v; c.updateProjectionMatrix(); sh.bias = far ? -.0009 : O.bias[0]; sh.normalBias = far ? .05 : O.bias[1]; L.R.shadowMap.needsUpdate = true; }
      if (env !== this.envNow) { const a = this.envNow; this.scene.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) if (m.envMap === a) m.envMap = env; }); if (L.scene.environment === a || !on) L.scene.environment = env; this.envNow = env; }
      this.wasOn = on;
    }
    launchBird(cb) { this.bt = 0; this.birdCb = cb; }
    feathers() { for (let i = 0; i < 46; i++) { const a = Math.random() * TAU, r = .3 + Math.random() * .35; this.puffs.add({ x: -.1, y: .25 + r * .5 * Math.cos(a), z: .2 + r * .5 * Math.sin(a), vx: i % 3 ? 2 + Math.random() * 3 : -1 - Math.random(), vy: Math.cos(a), vz: Math.sin(a), s: .03 + Math.random() * .05, g: .02, l: 1.4, k: .9, r: .9, gr: .88, b: .84, buoy: -.6 }); } this.shake = 1; }
    sparks(n) { for (let i = 0; i < n; i++) { const a = (62 + (Math.random() - .5) * 200) / 180 * Math.PI, r = .72; this.spk.add(.1 + Math.random() * .1, r * Math.cos(a), r * Math.sin(a), 1 + Math.random() * 5, Math.sin(a) * 3 * Math.random(), -Math.cos(a) * 3 * Math.random(), .25 + Math.random() * .5); } }
    bang() { this.shake = 1; for (let i = 0; i < 14; i++) { const f = i % 2; this.puffs.add({ x: f ? 3 : -.4, y: (Math.random() - .5) * .6, z: (Math.random() - .5) * .6, vx: f ? 4 + Math.random() * 3 : -2 - Math.random() * 2, s: .25, g: .8, l: .5 + Math.random() * .3, k: .5, fire: 1 }); this.puffs.add({ x: f ? 3.3 : -1, y: (Math.random() - .5) * .5, z: (Math.random() - .5) * .5, vx: f ? 2.4 : -1, vy: .3, s: .35, g: .7, l: 1.5, k: .22, r: .16, gr: .15, b: .14 }); } }
    rub() { this.rubT = .9; this.shake = Math.max(this.shake, .35); } // HPT kanat ucu gövdeye sürtüyor
    iceShed() { // dudak, spinner ve kökten kopan buz
      this.shake = Math.max(this.shake, .5); for (let i = 0; i < 70; i++) { const a = Math.random() * TAU, h = i % 3, r = h ? .72 + Math.random() * .1 : .05 + Math.random() * .2; this.puffs.add({ x: h ? -1.0 + Math.random() * .15 : -.36 + r * .9, y: r * Math.cos(a), z: r * Math.sin(a), vx: 1.6 + Math.random() * 3, vy: Math.cos(a) * (h ? -.7 : 1.3), vz: Math.sin(a) * (h ? -.7 : 1.3), s: .022 + Math.random() * .05, g: 0, l: .3 + Math.random() * .4, k: 1.1, r: 1.1, gr: 1.25, b: 1.35, buoy: -1.5 }); }
      for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, r = Math.random() * .7; this.puffs.add({ x: -.4 + Math.random() * .3, y: r * Math.cos(a), z: r * Math.sin(a), vx: 1.5, s: .2, g: .5, l: .7, k: .13, r: .9, gr: .97, b: 1 }); } }
    smokePuff(n, k) { for (let i = 0; i < n; i++) this.puffs.add({ x: 3 + Math.random() * .4, y: (Math.random() - .5) * .5, z: (Math.random() - .5) * .5, vx: 1.2 + Math.random(), vy: .1, s: .3, g: .5, l: 2, k, r: .7, gr: .72, b: .72 }); }
    extinguish() { for (let i = 0; i < 80; i++) { const a = (62 + (Math.random() - .5) * 150) / 180 * Math.PI, r = .62; this.puffs.add({ x: .9 + Math.random() * 1.1, y: r * Math.cos(a), z: r * Math.sin(a), vx: (Math.random() - .3) * 1.6, vy: Math.cos(a) * .7, vz: Math.sin(a) * .7, s: .15, g: .45, l: 1.2 + Math.random() * 1.2, k: .4, r: .93, gr: .97, b: .98 }); } }
    update(e, dt, slow, rate) {
      this.t += dt; const t = this.t, W = this.world, on = !!(W && W.on); if (on && !this.wld) this.wld = new World(this.scene, this.eng); if (on) this.wld.update(W, e, dt, rate); else if (this.wld) { this.wld.tod = this.wld.ls = null; if (this.wld.props) this.wld.props.visible = false; } if (this.wld) this.wld.me.visible = on; this.light(on, dt); this.sky.update(e, dt, rate, on); this.eng.flying = this.sky.k > .35; this.flow.update(e, this.eng, dt, slow, t); if (on && this.air && this.air.far) this.flow.m.visible = false;
      const S = e.sys || {}, pool = S.pool || 0, inside = this.eng.explode < .02; // sıcak marş: birikmiş yakıt alev tutunca kısa dil çıkar
      this.pk = Math.max(pool, this.pk - dt * .5); if (e.flame > this.fl + 1e-4 && e.flame > .03 && this.pk > .05) this.tg = Math.max(this.tg, Math.min(1, .3 + this.pk * 1.1)); this.fl = e.flame; this.tg = Math.max(0, this.tg - dt * 1.5); this.flame.tg = inside ? this.tg * (.8 + .2 * Math.sin(t * 43) * Math.sin(t * 27)) : 0;
      this.flame.update(e, t, dt); this.rain.update(e, dt, this.sky.k); { const f = on && this.air && this.air.far; this.rain.me.scale.setScalar(f ? 6 : 1); this.rain.me.position.set(f ? 6 : 0, f ? 4 : 0, f ? -2 : 0); if (on && (+W.alt || 0) > (W.top == null ? 1e9 : +W.top)) this.rain.me.visible = false; /* bulutun üstünde yağmur yok */ } this.rubT = Math.max(0, this.rubT - dt); this.shake = Math.max(0, this.shake - dt * 2.4);
      this.acc += dt; if (this.acc > .03 && this.eng.explode < .02) { this.acc = 0; const wind = .2 + e.mach * 4;
        if (e.fireT > .03) for (let i = 0; i < 4; i++) { const a = (75 + (Math.random() - .5) * 60) / 180 * Math.PI, r = this.eng.cut > 60 || !this.eng.nacelle ? .5 : 1.02; const o = { x: 1.05 + Math.random() * .5, y: r * Math.cos(a), z: r * Math.sin(a), vx: wind + Math.random() * .3, vy: .5, vz: Math.sin(a) * .15, buoy: 1.4 }; this.puffs.add(Object.assign({ s: .1 + .14 * e.fireT, g: .12, l: .5 + Math.random() * .3, k: .6 * e.fireT, fire: 1 }, o)); if (i === 0) this.puffs.add(Object.assign({}, o, { y: o.y + .3, s: .22, g: .5, l: 1.8, k: .3 * e.fireT, r: .05, gr: .05, b: .05 })); }
        if (e.Ta < 236 && e.flame > .5 && e.mach > .3) for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, r = Math.random() * .4; this.puffs.add({ x: 4.9 + Math.random() * 1.6, y: r * Math.cos(a), z: r * Math.sin(a), vx: 5.5, vy: Math.cos(a) * .12, vz: Math.sin(a) * .12, s: .8, g: .55, l: 2.2, k: .13, r: 1.9, gr: 1.95, b: 2 }); }
        if (e.f.oil && e.oilQ > 0 && e.n2 > .1) this.puffs.add({ x: 3.0, y: -.2, z: .15, vx: 2.5, vy: 0, s: .15, g: .45, l: 1.3, k: .16, r: .55, gr: .58, b: .62 });
        if (e.f.damage > .7 && e.n1 > .12) this.sparks(3);
        if (e.f.seized && e.t % 1 < .5) this.smokePuff(1, .15);
        if (inside && e.flame < .05 && (S.pool == null ? e.wf > .02 && e.n2 > .05 : pool > .02)) { const q = Math.min(1, pool * 2.5 + .3), v = .5 + 2.6 * e.n2; for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, r = .28 + Math.random() * .12; this.puffs.add({ x: 2.9 + Math.random() * .3, y: r * Math.cos(a), z: r * Math.sin(a), vx: v * (1.1 + Math.random() * .7), vy: -.03 + Math.random() * .1, vz: (Math.random() - .5) * .12, s: .26, g: .46, l: 1.5 + Math.random() * 1.1, k: .15 * q, r: .86, gr: .92, b: .94, buoy: .07 }); } }
        if (this.tg > .15 && inside) for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, r = Math.random() * .36; this.puffs.add({ x: 3 + Math.random() * .3, y: r * Math.cos(a), z: r * Math.sin(a), vx: 2.5 + Math.random() * 2, vy: .3, s: .14, g: .5, l: .25 + Math.random() * .25, k: .55 * this.tg, fire: 1, buoy: 1 }); if (i === 0) this.puffs.add({ x: 4, y: .2, z: 0, vx: 1.6, vy: .4, s: .3, g: .6, l: 1.4, k: .14 * this.tg, r: .12, gr: .11, b: .1, buoy: .4 }); }
        // sürtme kıvılcımı: teğet yönde savrulur; çoğu kesit penceresinin iki kenarından çıkar ki görünsün, dörtte biri egzozdan gelir
        if (this.rubT > 0 && inside) for (let i = 0; i < 30; i++) { const cu = this.eng.cut, o = i % 4 === 0, up = i % 4 === 1, h = Math.random(), a = o || cu < 20 ? h * TAU : up ? (62 - cu / 2) / 180 * Math.PI - h * .12 : (62 + cu / 2) / 180 * Math.PI + h * .3, u = o ? .6 : up ? -.6 + h * 1.4 : 1.6 + Math.random() * 3, w = up ? -.4 - Math.random() * 1.6 : .1 + Math.random() * .8, r = .366; this.spk.add(o ? 2.9 : 1.95 + Math.random() * .035, r * Math.cos(a), r * Math.sin(a), o ? 3 + Math.random() * 4 : .3 + Math.random() * 1.8, Math.sin(a) * u + Math.cos(a) * w, -Math.cos(a) * u + Math.sin(a) * w + (up ? 1.2 : 0), .15 + Math.random() * .35); }
        if (e.wet && inside && !this.eng.flying && Math.random() < .35) { const a = Math.random() * TAU, r = Math.random() * .8; this.puffs.add({ x: -3, y: r * Math.cos(a), z: r * Math.sin(a), vx: 1.1 + Math.random() * .6, vy: 0, s: .5, g: .3, l: 1.7, k: .035, r: .8, gr: .9, b: .95 }); } }
      if (this.bt >= 0) { this.bt += dt; const q = this.bt / .95; this.bird.visible = q < 1; this.bird.position.set(lerp(-4.6, -.2, q * q * .5 + q * .5), lerp(1.0, .42, q), lerp(1.5, .3, q)); this.bird.rotation.set(0, .28, 0); const f = Math.sin(t * 24) * .7; this.wings[0].rotation.x = -f; this.wings[1].rotation.x = f; if (q >= 1) { this.bt = -1; this.bird.visible = false; this.feathers(); this.birdCb && this.birdCb(); } }
      this.puffs.update(dt); this.spk.update(dt);
    }
  }

  const FinalShader = { uniforms: { tDiffuse: { value: null }, ex: { value: .8 }, t: { value: 0 }, vg: { value: .28 }, ca: { value: 0 }, hz: { value: new THREE.Vector4() }, hr: { value: new THREE.Vector4(0, 0, 1, 0) } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 u;uniform sampler2D tDiffuse;uniform float ex,t,vg,ca;uniform vec4 hz,hr;' + NOISE + `vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){vec2 d=u-.5,q=u;
      if(hr.w>.01){vec2 as=vec2(hr.z,1.),a=hz.xy*as,b=hz.zw*as-a,p=u*as-a;float k=dot(p,b)/max(dot(b,b),1e-5),ds=length(p-b*clamp(k,0.,1.)),rd=mix(hr.x,hr.y,clamp(k,0.,1.));float m=smoothstep(rd*1.25,rd*.4,ds)*smoothstep(-.03,.06,k)*smoothstep(1.15,.35,k)*hr.w;
        if(m>.003){vec2 e=normalize(b);vec2 n=vec2(dot(p,e),dot(p,vec2(-e.y,e.x)))/max(hr.x,.01);q+=(vec2(fb(vec2(n.x*1.6-t*9.,n.y*3.)),fb(vec2(n.x*1.6-t*9.+31.,n.y*3.+7.)))-.47)*m*hr.x*.16;}}
      vec3 c;if(ca>.001){c=vec3(texture2D(tDiffuse,q+d*ca).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q-d*ca).b);}else c=texture2D(tDiffuse,q).rgb;c=aces(c*ex);c*=1.-vg*smoothstep(.35,.85,length(d));c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(c,1.);}` };
  window.JetFX = { makeEnv, TOD, Effects, FinalShader };
})();
