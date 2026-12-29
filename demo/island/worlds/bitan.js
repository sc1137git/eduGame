/* Bitan, Xindian. The suspension bridge, cliff, riverside neighbourhood and
   swan boats are built at a compressed scale so either bank is within reach. */
(function (I, T) {
  'use strict';
  const { TAU, Batch, color, clamp, mix, rand, smooth, v } = I;
  const { cos, sin, abs, max, min, hypot } = Math;
  const HALF = 6.86, BRIDGE_Z = -12.55, SKEW = .142;
  const bridgeZ = x => BRIDGE_Z + SKEW * x;
  const deckY = x => 2.38 + .24 * Math.min(1, (x / HALF) ** 2);
  const cableY = x => 2.86 + 1.92 * (x / HALF) ** 2;
  const box = (batch, x, y, z, w, h, d, tint) =>
    batch.add(new T.BoxGeometry(w, h, d), tint, v(x, y, z));
  const rod = (batch, p, q, radius, tint, sides = 6) =>
    batch.beam(p, q, radius, radius, tint, sides);

  // Longitudinal terraces on the east bank face jointed cliffs to the west.
  function banks(seed) {
    const phase = (seed % 197) * .1;
    const bend = z => smooth(18, 48, abs(z)) * (4 * sin(.116 * z) + 2 * sin(.24 * z));
    const west = z => -7.91 + bend(z) + .47 * sin(.4 * z) + .56 * cos(.24 * z)
      + 2.83 * Math.exp(-.116 * (z + 6.8) ** 2) + .15 * sin(1.27 * z);
    const east = z => 7.6 + bend(z);
    function height(x, z) {
      const a = west(z) - x, b = x - east(z);
      const ridges = 1.08 * sin(.34 * z + .31 * x) + .57 * cos(.57 * x - .08 * z)
        + .27 * sin(.72 * z - .96 * x) + .21 * cos(1.35 * z + phase);
      const back = smooth(28, 55, abs(z)) * smooth(-4, 2, max(a, b));
      if (a < 0 && b < 0) return max(-2.9, max(a, b) * 1.22 + .03);
      if (a >= 0) {
        const notch = .93 * Math.exp(-.17 * (z + 14) ** 2);
        const ledge = min(1, a / .62) * (.8 + .61 * (.5 + .5 * sin(1.85 * z)));
        const massif = (4.9 + ridges + 1.27 * sin(z * .27)) * (1 - Math.exp(-.18 * a));
        return .03 + max(0, ledge + massif - notch * 2 * smooth(.35, 3.8, a)) + back * 2;
      }
      return min(.96, b * .45) + .03 + (3.9 + ridges) * smooth(9, 19, b) + back * 3;
    }
    // The reflected and transmitted light see the same channel as flight does.
    function depthMap() {
      const n = 512, data = new Uint8Array(n * n * 4);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = i / 8 - 32, z = j / 8 - 32, k = (i + j * n) * 4;
        data[k] = clamp(128 + 40 * height(x, z), 0, 255);
        data[k + 1] = 133 + 18 * sin(3 * z + x);
        data[k + 2] = 124 + 34 * sin(6 * x - 3 * z);
        data[k + 3] = 255;
      }
      const map = new T.DataTexture(data, n, n);
      map.magFilter = map.minFilter = T.LinearFilter;
      map.needsUpdate = true;
      return map;
    }
    return { west, east, height, depthMap };
  }

  function valley(scene, land, random) {
    const near = new Batch(), hills = new Batch();
    const moss = color(0x638136), sunlit = color(0xaac856), limestone = color(0x878375);
    const axis = n => n <= 68 ? .42 * n : 28.56 + .54 * (n - 68) ** 1.6;
    for (const side of [-1, 1]) {
      let last;
      for (let j = -88; j <= 88; j++) {
        const z = Math.sign(j) * axis(abs(j)), row = [];
        const start = side < 0 ? land.west(z) : land.east(z);
        for (let i = -1; i <= 41; i++) {
          const t = i < 0 ? -.9 : i < 9 ? .22 * i : 1.76 + .21 * (i - 8) ** 1.66;
          const x = start + side * t, y = land.height(x, z);
          const p = v(x, y, z);
          row.push(p);
          if (!last || i < 0) continue;
          const a = last[i], b = row[i], c = last[i + 1];
          const steep = abs(y - b.y) / max(.1, abs(x - b.x));
          const tint = moss.clone().lerp(sunlit, .13 + .33 * random() + .12 * sin(y * 4.3 + z));
          tint.lerp(limestone, smooth(.45, 1.24, steep)).multiplyScalar(.74 + random() * .26);
          if (side > 0) near.quad(a,b,p,c,tint);
          else near.quad(a,c,p,b,tint);
        }
        last = row;
      }
    }
    const slopes = near.mesh('Hemei mountain and Xindian embankment', scene);
    slopes.receiveShadow = true;
    // Several full rings with graded aerial perspective, including behind takeoff.
    for (let ring = 0; ring < 3; ring++) {
      const count = 223, r = 43 + ring * 22;
      const tone = color([0x1b573f,0x21625a,0x327785][ring]);
      let last;
      for (let i = 0; i <= count; i++) {
        const a = TAU * i / count, row = [];
        const peak = 5.29 + 4.68 * ring + 1.6 * sin(6 * a + ring * 3.12)
          + 1.39 * cos(11 * a - ring * 2.1) + .72 * sin(20 * a) + .39 * cos(45 * a)
          + .27 * sin(73*a) + .18 * cos(91*a);
        for (let j = 0; j <= 7; j++) {
          const f = j / 7, rad = r + 5 - (1 - f) * (11 + 4 * sin(13 * a)) + f * 3 * cos(a * 8 + ring);
          const p = v(rad * cos(a), -2 + (peak + 2) * f + .56 * sin(a * 23 + f * 6), rad * sin(a));
          row.push(p);
          if (!j || !last) continue;
          const tint = tone.clone().multiplyScalar(.67 + f * .38 + random() * .12);
          hills.quad(last[j-1], row[j-1], p, last[j], tint);
        }
        last = row;
      }
    }
    hills.mesh('Foothills of the Xindian valley',scene);
  }

  function suspensionBridge(scene) {
    const frame = new Batch(), cables = new Batch(), gold = new Batch();
    const chalk = 0xf4eddc, steel = 0x37444b, trim = 0xb14026, blue = 0x68838c;
    const beam = (p, q, size, tint) => rod(cables,p,q,size,tint,size < .024 ? 4 : 6);
    const point = (x,y,dz = 0) => v(x, y, bridgeZ(x) + dz);
    const n = 40, step = HALF * 2 / n;
    for (let i = -10; i <= n + 10; i++) {
      const x = (i - n / 2) * step, end = x + step;
      const h = deckY(x), h1 = deckY(end), z = bridgeZ(x);
      if (i < n + 10) {
        const deck = new T.BoxGeometry(step * 1.014,.085,.676);
        deck.rotateZ(Math.atan((h1 - h) / step)).rotateY(-Math.atan(SKEW));
        frame.add(deck, i % 2 ? 0xb1a591 : 0xc1b8a3, point(x + .5 * step, (h + h1) * .5));
      }
      if (i < 0 || i > n) continue;
      box(frame,x,h-.066,z,.05,.054,1.08,blue);
      for (const side of [-1,1]) {
        const dz = .318 * side;
        beam(point(x,h,dz),point(x,h+.284,dz),.009,trim);
        if (i < n) {
          for (const rise of [.12,.255]) beam(point(x,h+rise,dz),point(end,h1+rise,dz),.012,trim);
          beam(point(x,h-.047,dz),point(end,h1-.047,dz),.043,blue);
          beam(point(x,cableY(x),dz),point(end,cableY(end),dz),.027,steel);
          beam(point(x,h-.055,.5*side),point(end,h1-.055,.5*side),.009,steel);
        }
        if (i > 0 && i < n) {
          beam(point(x,h,dz),point(x,cableY(x),dz),.0095,steel);
          if (i % 3 === 0) {
            gold.add(new T.IcosahedronGeometry(.029,0),0xffce6c,point(x,h+.29,dz));
          }
        }
      }
    }
    // Portal towers: the hollow upper bays, cross braces, saddles and anchor stays
    // share the cable end positions so all seams meet from either river bank.
    for (const dir of [-1, 1]) {
      const x = HALF * dir, z = bridgeZ(x);
      box(frame,x,.17,z,.78,1.28,1.57,0x847c70);
      box(frame,x,.787,z,.85,.13,1.64,0xd4cbb6);
      box(frame,x,2.36,z,.56,.29,1.33,chalk);
      box(frame,x,3.62,z,.37,.14,1.41,chalk);
      box(frame,x,4.62,z,.39,.183,1.54,chalk);
      for (const s of [-1, 1]) {
        const dz = .578 * s;
        box(frame,x,2.72,z+dz,.31,4.18,.216,chalk);
        box(frame,x,4.8,z+dz,.36,.16,.27,0xb7c1b9);
        box(frame,x,4.96,z+dz,.124,.29,.111,steel);
        for (const [y0,y1] of [[.8,2.32],[3.64,4.6]]) {
          beam(point(x+.064*s,y0,-dz), point(x+.064*s,y1,dz),.075,chalk);
        }
        beam(point(x,cableY(x),s*.318),point(x+2.98*dir,2.64,s*.39),.027,steel);
        box(frame,x+2.84*dir,1.27,bridgeZ(x+2.84*dir)+s*.39,.35,2.86,.28,chalk);
      }
    }
    for (const mesh of [frame.mesh('Bitan • bridge deck and towers',scene),
      cables.mesh('Bitan • cables, suspenders and rails',scene)]) {
      mesh.castShadow = mesh.receiveShadow = true;
    }
    gold.mesh('Bridge guide lights',scene,new T.MeshBasicMaterial({vertexColors:true}));
  }


  function woodland(scene, land, random, block) {
    // Divide the tree cover along the river so both the main and reflection
    // frusta can reject entire groups of trees behind the pilot.
    const groves = new Map(), stone = new Batch();
    let canopy;
    function grove(x,z) {
      const cell = Math.floor(z/11)*8 + Math.floor(x/12);
      if (!groves.has(cell)) groves.set(cell,new Batch());
      canopy = groves.get(cell);
    }
    const leaves = [0x569547,0x4e8037,0x24684a,0x48783a,0x708e35,0x83ad3f].map(color);
    // Crowns grow above radial forks. Two crinkled rings with a lighter top and
    // a dark underside keep individual trees legible in the reflections.
    function foliage(at, w, h, tint, count) {
      const upper = [], lower = [];
      const tip = at.clone().add(v(w * .11, h * .86, 0));
      const foot = at.clone().add(v(0,-h * .48, 0));
      const hi = tint.clone().multiplyScalar(1.32), lo = tint.clone().multiplyScalar(.52);
      for (let i = 0; i < count; i++) {
        const a = i * TAU / count, r = w * (.67 + random() * .42);
        lower.push(at.clone().add(v(cos(a)*r, (-.27 + .36*random())*h, sin(a)*r)));
        upper.push(at.clone().add(v(cos(a+.18)*r*.72,(.18+.46*random())*h,sin(a+.18)*r*.72)));
      }
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        canopy.tri(lower[i],upper[i],upper[j],lo,tint,tint);
        canopy.tri(lower[i],upper[j],lower[j],lo,tint,lo);
        canopy.tri(upper[i],tip,upper[j],tint,hi,tint);
        canopy.tri(foot,lower[i],lower[j],lo);
      }
    }
    function tree(x,y,z,h,near) {
      grove(x,z);
      const trunk = v(x+.07*h,y+.54*h,z);
      const tint = leaves[Math.floor(random()*leaves.length)];
      const base = v(x,y-.18,z);
      canopy.beam(base,trunk,h*.056,h*.03,0x574336,5);
      const nodes = near ? 4 : 2;
      for (let j = 0; j < nodes; j++) {
        const a = j * 2.4 + x;
        const top = trunk.clone().add(v(h*.21*cos(a),(.06+j/nodes*.32)*h,h*.21*sin(a)));
        if (near) canopy.beam(trunk, top, .021*h, .012*h, 0x574336, 4);
        foliage(top,(near ? .296 : .44)*h, .39*h,tint.clone().multiplyScalar(.73+.39*random()),near ? 7 : 5);
      }
      if (hypot(x,z)<30) block(x,z,h*.6,y+h*1.37+.25);
    }
    for (let k=0;k<495;k++) {
      const z = random()*72-36, x = land.west(z)-.15-(random()**1.47)*14;
      if (abs(z-bridgeZ(x)) < 1 && x > -12 || (abs(z+6.75)<1.7 && x>-7.4)) continue;
      const y = land.height(x,z), h = .57 + 1.26*random();
      tree(x,y,z,h, x>-12 && abs(z)<23);
    }
    for (let i=0; i<104; i++) {
      const z= -32+64*random(), x=land.east(z)+2.74+random()*.89;
      if (abs(z-bridgeZ(x))>1 && abs(z+3)>2) tree(x,.98,z,.75+random()*.77,true);
    }
    for (let i = 0; i < 112; i++) {
      const z = random()*51-25, x = land.west(z) - .12;
      if (abs(z+6.8)<.98) continue;
      const w = .19 + random()*.53, h = .16 + random()*.52;
      const cliff = color(0x887e6a).lerp(color(0xb2ab93),random());
      stone.add(new T.DodecahedronGeometry(1).scale(w,h,.8*w).rotateY(i).rotateZ(.23*random()),cliff,v(x,.1,z));
      block(x,z,w,h+.38);
    }
    // A striated stone face carries the riverside place name. Align the exposed
    // facets, leaving an uncluttered, oblique surface toward the flight course.
    const face = v(-5.32,.81,-6.98);
    const patches = rand(284);
    for (let i=0; i<25; i++) {
      const d = .13+patches()*.23;
      const point = v((i%2 ? -1:1)*(1.23+patches()*.14),-.59+patches()*1.39,.88)
        .applyAxisAngle(I.Y,.64).add(face);
      stone.add(new T.DodecahedronGeometry(d).scale(.92,1.52,1.29).rotateZ(.53*i),0x878171,point);
    }
    const turn = .64;
    stone.housing(face,[[-1.37,3.18,2.51,.54],[-.28,3.04,2.52,.36],[.93,2.42,2.43,.34],[1.12,2.17,2.1,.42]],0x968f78,turn);
    if (typeof document !== 'undefined') {
      const plaque = document.createElement('canvas');
      plaque.width=512; plaque.height=256;
      const pen = plaque.getContext('2d');
      pen.textBaseline='middle';pen.textAlign='center';
      pen.font='900 195px BiauKai, DFKai-SB, KaiTi, serif';
      pen.fillStyle='#b32d1a';
      pen.fillText('碧潭',256,129);
      const texture = new T.CanvasTexture(plaque);
      texture.encoding = T.sRGBEncoding;
      const engraving = new T.Mesh(new T.PlaneGeometry(1.69,.845),new T.MeshBasicMaterial({
        map:texture, transparent:true, depthWrite:false
      }));
      engraving.rotation.set(.037,turn,0,'YXZ');
      engraving.position.copy(v(0,.265,1.254).applyAxisAngle(I.Y,turn).add(face));
      engraving.name='Bitan • inscription on the west bank';
      scene.add(engraving);
    }
    block(face.x,face.z,1.93,2.36);
    grove(face.x,face.z);
    for (let i=0; i<12; i++) {
      const a = TAU*i/12;
      const loc = face.clone().add(v(.8*cos(a),1.18,.68*sin(a)));
      foliage(loc,.52,.47,leaves[i%leaves.length],7);
    }
    block(face.x,face.z,1.43,2.71);
    const leafShader = new T.MeshPhongMaterial({vertexColors:true, specular:0x030502});
    for (const trees of groves.values()) {
      const forest=trees.mesh('Subtropical broadleaf forest',scene,leafShader);
      forest.receiveShadow = forest.castShadow = true;
    }
    const rocks=stone.mesh('Bitan • west-bank cliffs and river stones',scene,shale());
    rocks.castShadow = rocks.receiveShadow = true;
  }

  // Repeated balcony slabs, shutters and recessed panes distinguish the four
  // faces of each waterside building, even when viewed from a high orbit.
  function neighbourhood(scene, random, block) {
    const district = new Batch(), pier = new Batch();
    const masonry = [0xd0aa8a,0xf8e9d6,0xd4b6a9,0xedc392,0xc6d2d6,0xe4cdba,0xc4bfb0];
    const glass = [0x315164,0x4d7380,0x3d637a,0x86adad,0xd8cdb2];
    const flat = (x,y,z,w,h,d,c) => box(district,x,y,z,w,h,d,c);
    // Windowglass is a single outward-facing pane slightly proud of the
    // masonry. Its five hidden box faces would cost thousands of triangles.
    function pane(x,y,z,dx,dz,h,tint) {
      const a = v(x-dx,y-h,z-dz), b = v(x+dx,y-h,z+dz);
      district.quad(a,b,v(b.x,y+h,b.z),v(a.x,y+h,a.z),color(tint));
    }
    function house(x,z,w,d,floors,close) {
      const y = close ? .97 : .32, unit = close ? .415 : .49, h = unit * floors + .12;
      const facade = masonry[Math.floor(random()*masonry.length)];
      const glassTint = glass[Math.floor(random()*4)];
      flat(x,(y+h-.38)*.5,z,w,y+h+.38,d,facade);
      flat(x,y+h,z,w+.09,.09,d+.09,0xe0d0af);
      flat(x+.12,y+h+.177,z,w*.49,.34,d*.54,0xc1b8a9);
      district.add(new T.CylinderGeometry(.16,.16,.32,9),0xafbdc3,v(x-.19*w,y+h+.49,z+.07));
      const panes = Math.max(2,Math.ceil(d/.51));
      const spacing = d/panes, span = w*.72;
      for(let j=0; j<floors; j++) {
        const level=y+unit*(j+.64);
        for(const s of [-1,1]){
          pane(x,level,z+s*(.5*d+.015),s*span*.5,0,.1075,glassTint);
          if (!close && s>0) continue;
          if (!close) {
            pane(x+s*(w*.5+.017),level,z,0,-s*d*.4,.1,glassTint);
            continue;
          }
          for(let k=0;k<panes;k++){
            const tint = random()<.27 ? glass[Math.floor(random()*5)] : glassTint;
            pane(x+s*(.5*w+.018),level,z+(k+.5-panes/2)*spacing,0,-s*spacing*.335,.12,tint);
          }
          if(s<0) {
            flat(x-w*.5-.058,level-.151,z,.16,.045,d*.94,0xebe1ca);
            if(j%3===1) flat(x-w*.5-.11,level-.032,z+d*.22,.152,.11,.21,0xc9c1b4);
          }
        }
      }
      if(close) block(x,z,hypot(w,d)*.53,y+h+.98);
    }
    // Stone steps climb from the water to the overlook and shops.
    for(let step=0;step<11;step++){
      const x=7.38+step*.203,y=.106+step*.092;
      box(pier,x,(y-.3)/2,0,.227,y+.3,49,step%2 ? 0xe5d8bc:0xcfc0a6);
    }
    box(pier,10.5,.62,0,2.103,.92,48,0xcfc5b5);
    for(let i=0;i<15;i++) {
      const z = i * 2.93-20.8;
      const h = 4 + Math.floor(random()*5);
      house(12.6,z,1.93,1.84+random()*.87,h,true);
      house(15.74,z+.24,2.17,2.29,h+2+Math.floor(2*random()),true);
    }
    for (let k=0;k<34;k++) {
      const x=19.6+random()*7,z=random()*55-27;
      house(x,z,1.25+random(),1.26+random()*.49,5+Math.floor(random()*10),false);
      block(x,z,1.65,9.85);
    }
    for (let i=0;i<17;i++) {
      const z = 2.22*i-17.75;
      if(abs(z-bridgeZ(10))<1.65)continue;
      const accent=[0xf97e45,0x3290aa,0xffab32,0xda4741][i%4];
      for(const s of [-1,1]){
        box(pier,9.71,1.415,z+.76*s,.049,.71,.048,0x6e695b);
      }
      for(let j=0;j<7;j++){
        pier.add(new T.BoxGeometry(.921,.052,.26).rotateZ(.225),j%2?0xfff0d1:accent,v(10.05,1.79,z+(j-3)*.26));
      }
      block(10,z,1.05,2.21);
    }
    for (let j=0;j<2;j++) {
      const z=j?9.36:-4.8;
      for (let i=0;i<49;i++) {
        box(pier,6.67,.083,z+(i-24)*.184,1.29,.13,.179,i%4 ? 0xa0673c:0xb67b4b);
      }
      for (let i=0;i<10;i++) {
        const at=v(6.12,0,z+(i-4.5)*.98);
        pier.turn(at,[[-.22,0],[-.22,.044],[.41,.047],[.41,0]],0x463c33,7);
        pier.turn(at,[[.338,.048],[.39,.051]],0xfcdf9c,7);
        block(at.x,at.z,.19,.66);
      }
    }
    // Distant concrete crossing in the river bend.
    for(const z of [-32.8,34.4]) {
      box(pier,0,1.18,z,26,.23,1.56,0xced5cd);
      for(const x of [-9,-3,3,9]) {
        box(pier,x,.14,z,.32,1.45,.76,0xa4b0ac);
        for (const s of [-1,1]) rod(pier,v(x,.23,z),v(x+s*1.9,1.13,z),.154,0xc4cbc2,5);
      }
    }
    for (const m of [district.mesh('Xindian • riverside neighbourhood',scene),
      pier.mesh('Bitan • steps, café awnings, timber moorings',scene)]) {
      m.castShadow = m.receiveShadow = true;
    }
  }


  function pedalBoats(scene, block) {
    const moored = new Batch(), movers = [];
    const wakes = [new T.Vector2(),new T.Vector2()];
    const paint = [0xf24a35,0x2499d4,0xffb619,0x3aba95];
    const pearl = 0xfffaf0;
    function build(b, tone, distant=false) {
      // Twin moulded hulls, raised seat back, and a bent two-tone canopy.
      for (const s of [-1, 1]) {
        b.housing(v(0,0,.258*s),[[-.07,1.06,.141,.054],[.09,1.29,.219,.093],[.13,1.28,.2,.085]],tone);
        b.housing(v(0,0,.258*s),[[.115,1.34,.222,.087],[.22,1.28,.215,.095],[.27,1.19,.161,.078]],pearl);
        for(const x of [-.49,.15]) rod(b,v(x,.207,s*.249),v(x,.672,s*.29),.015,0x314248,5);
        rod(b,v(-.51,.287,s*.305),v(.05,.287,s*.305),.015,0xb1bbb9,5);
      }
      box(b,0,.105,0,1.07,.101,.423,pearl);
      box(b,-.29,.222,0,.25,.098,.446,tone);
      box(b,-.39,.31,0,.066,.217,.453,tone);
      for(let i=0;i<7;i++){
        const x = (i-3)*.119-.17;
        b.add(new T.BoxGeometry(.125,.043,.797).rotateZ(-.135*(i-3)),i%2 ? pearl : tone,
          v(x,.738-.0085*(i-3)**2,0));
      }
      // The swan's curved neck is part of the bow, including bill and eye patches.
      const curve = new T.CatmullRomCurve3([v(.35,.148,0),v(.48,.345,0),v(.481,.53,0),v(.53,.703,0),v(.63,.735,0)]);
      b.add(new T.TubeGeometry(curve,distant ? 6 : 11,.058,distant ? 5 : 7,false),pearl);
      b.add(new T.SphereGeometry(.1,distant ? 7 : 10,distant ? 5 : 8).scale(1.22,1,.94),pearl,v(.62,.731,0));
      b.add(new T.SphereGeometry(.061,distant ? 6 : 8,distant ? 4 : 6).scale(1.36,.62,.94),0xff8015,v(.744,.701,0));
      for (const s of [-1,1]) b.add(new T.SphereGeometry(.019,distant ? 4 : 7,distant ? 3 : 5),0x0e2332,v(.653,.75,.086*s));
    }
    for (let j=0; j<2; j++) {
      const b = new Batch();
      build(b,paint[j*2]);
      const boat=b.mesh(j?'Marigold swan boat':'Poppy swan boat',scene);
      movers.push(boat);
    }
    // Reuse each solid silhouette in the row at the dock without duplicating
    // separate scene nodes or materials.
    const point=v(), norm=v();
    const models = paint.map(tint=>{
      const model = new Batch();
      build(model,tint,true);
      return model;
    });
    for (const center of [-4.8,9.36]) {
      for(let i=-4;i<=4;i++){
        if (i===2 || i===-2)continue;
        const z = center + .94*i;
        const model = models[(i+5)%4];
        const scale=.85;
        const offset=v(5.42,.015,z);
        for (let k=0; k<model.positions.length; k+=3) {
          point.fromArray(model.positions,k).multiplyScalar(scale);
          point.x*=-1; point.z*=-1;
          norm.fromArray(model.normals,k);
          norm.x*=-1; norm.z*=-1;
          moored.vertex(point.add(offset),norm,new T.Color().fromArray(model.colors,k));
        }
        block(offset.x,z,.79,.94);
      }
    }
    moored.mesh('Striped swan boats at the pier',scene);
    const waveScale = .21;
    const wave = (x,z,t) => I.waveHeight(x,z,t) * waveScale;
    function update(t) {
      for(let i=0;i<2;i++){
        const boat=movers[i],a=t*.115 + i*3.2;
        const x = i ? 2.78+.76*sin(a) : -3.05+.49*sin(a);
        const z = i ? -6.93+.82*cos(a) : -5.07+.48*cos(a);
        boat.position.set(x, .038 + wave(x,z,t), z);
        boat.rotation.set(.038*sin(t*.77+i),i ? Math.PI+.27+.22*sin(a):-.38+.21*sin(a),
          .019*cos(1.9*t+a),'YXZ');
        wakes[i].set(x,z);
      }
    }
    update(0);
    return { wave, update, water: {boats:wakes, waveScale} };
  }

  // The west cliff keeps its own vertical bedding and a wet band at the
  // waterline. This is in mesh space so the projected pattern never swims.
  function shale() {
    const material = new T.MeshPhongMaterial({vertexColors:true, shininess:6, specular:0x080806});
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 strata;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nstrata = position;');
      shader.fragmentShader = 'varying vec3 strata;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
          vec3 p = strata;
          float u = p.x-.6*p.z;
          float y = p.y-.19*u + .044*sin(2.*u) + .009*cos(16.*u);
          float seams = sin(y*18.) + .32*sin(y*71.) + .15*sin(y*159.);
          float patches = sin(u*4.+y*2.) * (.6+.31*cos(p.z*7.-5.*p.x)) + .32*sin(u*18.);
          float rift = abs(sin(u*2.7+.56*sin(y*7.)+.21*sin(14.*y+u)));
          diffuseColor.rgb *= .85+.10*seams+.14*patches;
          diffuseColor.rgb *= .79+.21*smoothstep(.006,.04,rift);
          diffuseColor.rgb *= mix(vec3(.32,.49,.31),vec3(1.),smoothstep(.05,.24,p.y+.05*patches));`);
    };
    return material;
  }

  function riverLife(scene, random) {
    const colony = [], stone = new Batch(), birds = [];
    const z = -32.8;
    for (const sign of [-1,1]) {
      for (let k=-11;k<=11;k++){
        const x=k*1.1;
        box(stone,x,1.399,z+sign*.747,.041,.289,.041,0x667d84);
      }
      box(stone,0,1.529,z+sign*.747,24.67,.043,.061,0xb3bfba);
      for(let j=0;j<25;j++){
        const x=(7.2+random()*10)*sign;
        const h=1.15+3*random(), cz=-35.6-5*random();
        box(stone,x,(h-1)/2,cz,1.03,h+1,1.32,0xbcb19e);
        for(let k=0;k<h-.62;k+=.49)box(stone,x,h-.27-k,cz+.662,.84,.224,.035,0x607a81);
      }
    }
    stone.mesh('New Taipei • highway railing and distant shore',scene);
    for(let j=0;j<4;j++){
      const car = new Batch(), bus = j===0;
      box(car,0,.085,0,bus?1.2:.5,.15,.242,[0x1d9488,0xffb536,0xdedbcf,0xb8593c][j]);
      box(car,0,.202,0,bus?1.11:.32,bus?.148:.105,.211,0x344e5d);
      box(car,0,bus?.29:.26,0,bus?1.1:.315,.031,.221,bus?0xe4eff4:0xb7a091);
      const mesh = car.mesh('Traffic on the Xindian crossing',scene);
      colony.push(mesh);
    }
    const wing = new Batch(), c = color(0xe3edec);
    wing.tri(v(0,.016,.049),v(.097,.01,-.09),v(.218,.108,0),c);
    wing.tri(v(.097,.01,-.09),v(.218,.108,0),v(.23,.116,-.105),c);
    wing.tri(v(.23,.116,-.105),v(.218,.108,0),v(.466,.026,.116),c);
    const bird = new T.Group();
    const right = wing.mesh('Wing',bird,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
    const left = right.clone();
    left.scale.x=-1;
    bird.add(left);
    const body = new Batch();
    body.add(new T.SphereGeometry(.043,6,5).scale(.68,.74,3.81),0xffffff,v());
    body.beam(v(0,0,-.09),v(0,.056,-.19),.025,.016,0xf2f6fd,5);
    body.beam(v(0,.056,-.19),v(0,.05,-.27),.02,.003,0xffb741,5);
    body.mesh('Egret',bird);
    for(let j=0;j<3;j++) {
      const egret=bird.clone();
      birds.push(egret);
      scene.add(egret);
    }
    return time => {
      colony.forEach((car,i)=>{
        const side = i%2 ? 1 : -1;
        const x = ((time*(i===0?1.07:1.74)+i*8.4+3)%26-13)*side;
        car.position.set(x,1.31,z+.32*side);
        car.visible=abs(x)<11.9;
      });
      birds.forEach((egret,i)=>{
        const angle=time*.134 + i*.108 - .98;
        egret.position.set(6.2*sin(angle),4.91+.26*i+.19*sin(angle*3),-20.1-5.4*cos(angle));
        egret.rotation.set(0,angle-Math.PI/2,-.12*cos(angle));
        const phase=.15+.57*sin(time*5.8+i)*(.5+.5*cos(angle*9));
        egret.children[0].rotation.z=phase;
        egret.children[1].rotation.z=-phase;
      });
    };
  }


  I.worlds.bitan = function ({scene, renderer, sun, key, fill, seed}) {
    const random = rand(seed), land = banks(seed);
    scene.fog = new T.FogExp2(0xc1dedf,.0185);
    sun.set(-.52,.694,.32).normalize();
    key.position.copy(sun).multiplyScalar(45);
    key.color.setHex(0xffefd2);
    key.intensity = 1.14;
    fill.color.setHex(0xcff8ff);
    fill.groundColor.setHex(0xc8dabc);
    fill.intensity = .73;
    const obstacles = [];
    const block = (x,z,r,h)=>obstacles.push([x,z,r,h]);
    valley(scene,land,random);
    suspensionBridge(scene);
    woodland(scene,land,random,block);
    neighbourhood(scene,random,block);
    const boats=pedalBoats(scene,block), animate=riverLife(scene, random);
    const river=I.makeLagoon(scene,renderer,sun,land.depthMap(),seed,boats.water);

    // Spatial buckets keep the 90 Hz flight solver independent of tree count.
    const cells = new Map();
    const bucket=(x,z)=> Math.floor(x/3) + 64 * Math.floor(z/3);
    for (const obj of obstacles) {
      const [x,z,r,h] = obj;
      const range = r + h / 1.49;
      for (let a=Math.floor((x-range)/3);a<=Math.floor((x+range)/3);a++) {
        for (let b=Math.floor((z-range)/3);b<=Math.floor((z+range)/3);b++) {
          const key = a+64*b;
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(obj);
        }
      }
    }
    const below = (x, y) => abs(x) < HALF-1.48 && y < deckY(x)-.08;
    function ceiling(x,z,y) {
      if (!below(x,y)) return 12;
      const d = abs(z-bridgeZ(x));
      return min(12, deckY(x)-.35 + 1.45 * max(0,d-.9));
    }
    function clearance(x,z,y=12) {
      let limit = max(.14,land.height(x,z)+.52);
      for(const [px,pz,r,h] of cells.get(bucket(x,z)) || []) {
        limit = max(limit,h-1.49*max(0,hypot(x-px,z-pz)-r));
      }
      for(const boat of boats.water.boats) {
        limit = max(limit,1.12-1.41*max(0,hypot(x-boat.x,z-boat.y)-.86));
      }
      const edge = abs(x), span = abs(z - bridgeZ(x));
      if (edge < 10.53 && !below(x,y)) {
        const over = edge <= HALF ? cableY(x)+.4 : max(3.05,5.36-(edge-HALF)*.75);
        limit = max(limit, over-1.34*max(0,span-.83));
      }
      const tower = hypot(edge-HALF,span*.8);
      limit = max(limit,5.47 - 2.67*max(0,tower-.77));
      if (below(x,y)) limit=min(limit,ceiling(x,z,y));
      return min(limit,11.97);
    }
    return { ...river, clearance, ceiling, minWidth:.605, maxFov:108, wave:boats.wave,
      update(t) { boats.update(t); animate(t); } };
  };
})(Island,THREE);
