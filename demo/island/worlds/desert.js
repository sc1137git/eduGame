/* Golden dunes. Geometry, collision heights and the sun all share world space. */
(function (I, T) {
  'use strict';
  const { Batch, TAU, color, mix, rand, smooth, v } = I;
  const { abs, cos, floor, hypot, max, min, sin, sqrt } = Math;
  const lakeX = 6.8, lakeZ = -2.65, lakeRX = 3.56, lakeRZ = 2.08, level = -.02;
  const archX = 5.9, archZ = -13;

  // Three tileable frequency bands plus grain, mip-filtered even on WebGL 1.
  function dustMap(seed) {
    const random = rand(seed), size = 256;
    const data = new Uint8Array(size * size * 4);
    [8, 32, 96, size].forEach((n, channel) => {
      const lattice = Float32Array.from({ length: n * n }, random);
      const pick = (a, b) => lattice[a % n + (b % n) * n];
      for (let j = 0; j < size; j++) {
        const y = j * n / size, b = floor(y), dy = smooth(0, 1, y - b);
        for (let i = 0; i < size; i++) {
          const x = i * n / size, a = floor(x), dx = smooth(0, 1, x - a);
          const u = mix(pick(a, b), pick(a + 1, b), dx);
          const w = mix(pick(a, b + 1), pick(a + 1, b + 1), dx);
          data[(j * size + i) * 4 + channel] = 255 * mix(u, w, dy);
        }
      }
    });
    const texture = new T.DataTexture(data, size, size);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = T.LinearMipMapLinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  function skyDome(scene, uniforms) {
    const sky = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms,
      vertexShader: `
        varying vec3 ray;
        void main() {
          ray = position;
          vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
          gl_Position = p.xyww;
        }`,
      fragmentShader: `
        uniform vec3 sun;
        uniform sampler2D dust;
        uniform float seconds;
        varying vec3 ray;
        void main() {
          vec3 d = normalize(ray);
          float y = max(d.y, 0.);
          float light = max(dot(d,sun), 0.);
          vec3 zenith = mix(vec3(.21,.66,.87), vec3(.022,.18,.48), smoothstep(.08,.59,y));
          vec3 haze = mix(vec3(1.,.83,.65), vec3(1.,.94,.77), pow(light, 5.));
          vec3 blue = mix(haze, zenith, 1.-exp(-9.*y));
          vec2 p = (d.xz / (.09+y) - seconds * vec2(.015,.004)) * vec2(.187,.26);
          vec4 fleck = texture2D(dust, p);
          vec4 swirl = texture2D(dust, p*2.26 + .092*fleck.rg);
          float veil = dot(fleck.rgb, vec3(.43,.18,.065)) + dot(swirl.rgb,vec3(.21,.077,.038));
          float wisps = smoothstep(.498,.74,veil)*smoothstep(.05,.15,y);
          blue = mix(blue, vec3(1.,.955,.875), .73 * wisps);
          blue += vec3(.55,.36,.16) * pow(light, 14.) + .6 * pow(light, 260.);
          gl_FragColor = vec4(mix(blue,vec3(1.,1.,.94),smoothstep(.99953,.99963,light)),1.);
        }`
    }));
    sky.frustumCulled = false;
    sky.renderOrder = 5;
    sky.name = 'Dry-season sky';
    scene.add(sky);
    return sky;
  }

  function shore(x, z) {
    return hypot((x - lakeX) / lakeRX, (z - lakeZ) / lakeRZ)
      + .066 * sin(x * 2.28 + z) + .043 * sin(3 * z - x * .73);
  }

  // A long stoss slope and a sharply shorter slip face. Both primary crests
  // and the broader dune system wind across the flanks of the training field.
  function ridge(p) {
    const u = p - floor(p);
    return u < .78 ? Math.pow(u / .78, 1.45) : (1 - u) / .22;
  }
  function ground(x, z) {
    const edge = max(abs(x) - 2.15, abs(z) - 3.16);
    if (edge <= 0) return 0;
    const wind = .78 * x + .62 * z;
    const twist = .83 * sin(.53 * z - .21 * x) + .51 * cos(.41 * x);
    const near = ridge((wind + twist) / 7.65);
    const far = ridge((wind + 2.9 * sin(.15 * x - .21 * z)) / 21.5);
    const scale = smooth(5, 22, hypot(x, z));
    let h = (.46 + .48 * scale) * near + (.46 + 1.67 * scale) * far;
    h += .05 * sin(1.73 * x + 1.22 * z + .42 * twist) + .022 * cos(3 * x + 1.45 * z);
    // A caravan track and the eroded basin under the arch.
    const rest = max(abs(x + 3.61) - 2.4, abs(z + 4.9) - .64);
    h = mix(.095, h, smooth(0, 1.12, rest));
    const canyon = hypot((x - archX) / 4.5, (z - archZ) / 2.4);
    h = mix(.18, h, smooth(.58, 1.78, canyon));
    const terrace = max(abs(x) - 4.97, abs(z - 12.85) - 6.25);
    h = mix(.37, h, smooth(0,2.49,terrace));
    const basin = shore(x, z);
    const bed = mix(-.33,.15,smooth(.73,1.18,basin));
    h = mix(bed, h, smooth(1.13,1.64,basin));
    return h * smooth(0, 1.9, edge);
  }

  // Keep the default Three.js direct/hemisphere lighting and its shadow map.
  function mineral(uniforms, code) {
    const material = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x050302, shininess: 9 });
    material.customProgramCacheKey = () => code;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = 'varying vec3 landPoint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nlandPoint = position;');
      shader.fragmentShader = `
        varying vec3 landPoint;
        uniform sampler2D dust;
        uniform float seconds;
        uniform float detail;
      ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', code);
    };
    return material;
  }

  function dunes(scene, uniforms) {
    // Increasing spacing outside the arena keeps a continuous horizon.
    const count = 206, geo = new T.PlaneGeometry(1, 1, count, count).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, rgb = new Float32Array(pos.count * 3);
    const base = color(0xe8a359), crest = color(0xffd784);
    const coord = a => Math.sign(a) * (.219 * abs(a) + .0027 * Math.pow(max(0, abs(a) - 65), 3));
    for (let index = 0; index < pos.count; index++) {
      const x = coord(index % (count + 1) - count / 2);
      const z = coord(floor(index / (count + 1)) - count / 2);
      const h = ground(x, z);
      pos.setXYZ(index, x, h, z);
      const c = base.clone().lerp(crest, .16 + .52 * smooth(.12, 1.73, h) + .14 * sin(.84*x - .47*z));
      c.multiplyScalar(.54 + .46 * smooth(-.04,.16,h + .16 * smooth(.97, 1.34, shore(x, z))));
      c.toArray(rgb, index * 3);
    }
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3));
    geo.computeVertexNormals();
    const material = mineral(uniforms, `
      vec2 p = landPoint.xz;
      float d = length(vViewPosition);
      vec4 wind = texture2D(dust, p * vec2(.052,.081));
      vec4 flake = texture2D(dust, p * .58);
      float w = dot(p, vec2(.59,.81)) * 32. + 9.*wind.r + 1.93*wind.g + .73*wind.b;
      float sunward = sin(w);
      float shade = .73 * cos(w) + .27 * cos(2.*w - .81);
      float contrast = (1.-smoothstep(3.,13.,d))*(.18 + .79*wind.r);
      float grit = dot(flake.bga - .5, vec3(.33,.25,.42));
      vec3 slope = vec3(.59,0.,.81) * (shade * contrast * .22 + .055 * grit);
      normal = normalize(normal + mat3(viewMatrix) * slope);
      diffuseColor.rgb *= 1. + .105 * sunward * contrast + .48 * grit + .16 * (wind.g - .5);
      if (detail > .5) {
        float bluster = texture2D(dust,p * vec2(.07,.135) - seconds * vec2(.033,.017)).r;
        diffuseColor.rgb += vec3(.047,.031,.018)*smoothstep(.33,.96,bluster)*wind.r;
      }`);
    const sand = new T.Mesh(geo, material);
    sand.name = 'Windward ridges and dune slip faces';
    sand.castShadow = sand.receiveShadow = true;
    scene.add(sand);
  }

  // Weathered sandstone. The irregular ledges change actual silhouettes.
  const strata = [[0,1.15],[.16,1.05],[.18,.99],[.27,.95],[.29,1.04],[.35,1.02],
    [.53,.85],[.55,.89],[.63,.86],[.72,.81],[.745,.73],[.85,.765],[.87,.89],[.94,.85],[1,.65]];

  function pillar(batch, random, x, y, z, width, depth, height, tint, far = false) {
    const sides = far ? 7 : 12;
    const shape = Array.from({ length: sides }, (_, j) => {
      const a = TAU * (j + .28 * random()) / sides;
      return [cos(a) * (.85 + .36 * random()), sin(a) * (.85 + .36 * random()), random() - .5];
    });
    let prev;
    const skew = (random() - .5) * .31;
    const profile = far ? [[0,1.34],[.34,.9],[.92,.75],[1,.53]] : strata;
    for (const [h, size] of profile) {
      const ring = shape.map(([a,b,n]) => {
        const rough = size * (1 + .038 * cos(19*h + 2*a));
        return v(x + width * (a * rough + skew * h),
          y + height * (h + .045 * n + .022 * sin(2*b + h)), z + depth * b * rough);
      });
      const main = tint.clone().multiplyScalar(.87 + .18 * random() + .19 * h);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        if (prev) batch.quad(prev[i], ring[i], ring[j], prev[j], main);
        if (h === 1) batch.tri(v(x + skew * width, y + height * 1.018, z), ring[j], ring[i], main);
        if (h === 0) batch.tri(v(x,y,z), ring[i], ring[j], main);
      }
      prev = ring;
    }
  }

  function stoneBridge(batch) {
    // Sections run from the soffit over the sunlit crown to the far face.
    const section = [[0,.51],[.13,.88],[.29,.85],[.36,1.01],[.63,.96],[.78,.8],[.83,.89],
      [.94,.74],[1,.26],[.985,-.53],[.74,-.91],[.21,-1],[.04,-.74],[0,-.28]];
    const main = color(0xc45a2f), highlight = color(0xe17e43);
    let previous;
    for (let i = 0; i <= 40; i++) {
      const u = i / 20 - 1;
      const radius = .87 + .47 * abs(u) + .048 * sin(23*u);
      const top = 4.21 + .18 * sin(7*u + 3) + .055 * sin(27*u) + .23 * abs(u);
      const bottom = 3.74 * sqrt(max(0,1 - 2.13*u*u)) - .59 + .105 * sin(16*u);
      const center = v(archX + 3.07 * u, 0, archZ + .24 * sin(5*u));
      const ring = section.map(([h,w]) => v(center.x, mix(bottom,top,h) + .05 * sin(10*h+18*u),
        center.z + radius * (w + .046 * sin(20*u+6*h))));
      center.y = (top + bottom) * .5;
      for (let j = 0; j < ring.length; j++) {
        const k = (j + 1) % ring.length;
        const tint = main.clone().lerp(highlight, section[j][0]);
        if (i > 0) batch.quad(previous[j],ring[j],ring[k],previous[k],tint);
        if (i === 0) batch.tri(center,ring[j],ring[k],tint);
        if (i === 40) batch.tri(center,ring[k],ring[j],tint);
      }
      previous = ring;
    }
  }

  function canyon(scene, uniforms, random, block) {
    const rock = new Batch();
    stoneBridge(rock);
    block(archX, archZ, 3.31, 1.61, 4.94);
    const formations = [
      [2.91,-13.17,1.16,1.27,4.17],[2.22,-13.62,.61,.74,3.14],
      [3.02,-12.17,.65,.63,2.27],[2.26,-12.53,.55,.49,1.59],
      [9.1,-13.05,1.34,1.46,4.99],[10.21,-13.31,.93,1.53,4.06],
      [9.36,-11.76,.9,.87,2.26],[9.81,-10.86,.63,.74,1.8],
      [13.43,-14.89,1.36,1.81,3.09],[16.1,-17,1.81,2.12,4.8],
      [15.43,8.57,2.6,2.12,5.2],[14.15,11.5,1.33,1.8,4.3],
      [12.64,11.8,.88,1.6,2.63],[-14.81,9.11,1.53,1.9,5.77],
      [-16.3,8.13,1.3,1.11,4.29],[-13.88,7.97,.8,.98,2.62],
      [-16.67,-4.4,2.2,1.8,4.15],[-17.89,-5.9,1.14,1.16,5.76],
      [-16.14,-6.03,.86,.73,2.8],[1.25,26.79,3.08,2.75,5.39],
      [4.62,25.96,1.9,1.8,4.85],[6.1,25.84,.96,1.6,3.05]
    ];
    for (const [x,z,w,d,h] of formations) {
      const bottom = ground(x, z) - 1.04;
      const ink = color(0xb14a30).lerp(color(0xe88a46), random() * .84);
      pillar(rock,random,x,bottom,z,w,d,h + 1.04,ink);
      block(x,z,1.27*w,1.27*d,bottom + 1.1*(h+1.04));
      for (let i = 0; i < 20; i++) {
        const a = TAU * random(), r = 1 + random() * 1.1;
        const bx = x + r * w * cos(a), bz = z + r * d * sin(a);
        const scale = .09 + .63 * random() * (2.21 - r);
        if (abs(bz - archZ) < 3.7 && abs(bx - archX) < 1.41 + 1.3*scale) continue;
        const foot = ground(bx,bz) - .72 * scale;
        pillar(rock,random,bx,foot,bz,scale,.78*scale,1.35*scale,ink,true);
        if (scale > .24) block(bx,bz,scale,scale,foot + 1.48 * scale);
      }
    }
    const material = mineral(uniforms, `
      vec3 p = landPoint;
      vec4 stone = texture2D(dust, vec2(p.x*.145 + p.z*.069, p.y*.57));
      float bed = p.y + p.x * .021 + .042 * sin(p.z*2. + p.x) + stone.r * .026;
      float layer = .5 + .5 * sin(bed * 19. + .85 * sin(bed * 5.));
      float stratum = smoothstep(.52, .8, layer);
      float thin = smoothstep(.86,.98,.5 + .5 * sin(bed * 77.));
      diffuseColor.rgb *= .86 + .18 * stratum + .27 * (stone.g - .5) + .11 * (stone.b - .5);
      diffuseColor.rgb += vec3(.061,.032,.012) * thin * (1. - smoothstep(7.,29.,length(vViewPosition)));`);
    const massif = rock.mesh('Carved sandstone arch and talus', scene, material);
    massif.castShadow = massif.receiveShadow = true;
    massif.layers.enable(1);

    const range = new Batch(), sandstone = color(0xaf5946);
    for (let i = 0; i < 42; i++) {
      const a = i / 42 * TAU;
      const radius = 63 + random() * 21;
      const w = 1.3 + 2.9 * random(), h = 5 + random() * 5;
      const x = radius * cos(a), z = radius * sin(a);
      const tint = sandstone.clone().lerp(color(0xb47857), random());
      pillar(range,random,x,-1,z,w,w*.86,h,tint,true);
      pillar(range,random,x+w*.81,-1,z-w*.28,w*.45,w*.54,h*.81,tint,true);
    }
    // An unbroken succession of wind-cut ridges behind the isolated mesas.
    let first, last;
    for (let i = 0; i <= 384; i++) {
      const a = i * TAU / 384;
      const far = 82 + 5 * sin(9*a) + 3 * sin(19*a);
      const h = 6.7 + 1.77 * cos(7*a) + 1.41 * sin(19*a) + 1.66 * random();
      const row = i === 384 ? first : [[far-20,-1],[far-9,.68*h],[far,h],
        [far+5,.93*h],[far+16,-1]].map(([r,y]) => v(r*cos(a), y, r*sin(a)));
      if (!i) first = row;
      else for (let k = 1; k < row.length; k++) {
        range.quad(last[k-1],row[k-1],row[k],last[k],sandstone);
      }
      last = row;
    }
    range.mesh('Basin rim',scene);
  }

  function pyramid(batch, random, x, z, side, height, angle) {
    const c = cos(angle), s = sin(angle);
    const ring = (r,h) => [[1,1],[-1,1],[-1,-1],[1,-1]]
      .map(([a,b]) => v(x + r*(a*c + b*s), h, z + r*(b*c - a*s)));
    const courses = 30;
    const stone = color(0xe3ab62), gold = color(0xffd766);
    let last = ring(side, -.65);
    for (let i = 0; i <= courses; i++) {
      const u = i / courses;
      const r = side * (1 - u);
      const y = height * u;
      const crown = i >= courses - 2;
      const top = ring(r, y);
      const lip = ring(r * .999, y + .044);
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4;
        const hue = crown ? gold : stone.clone().multiplyScalar(.901 + random() * .165);
        if (i === courses) batch.tri(last[j],top[j],last[k],hue);
        else {
          batch.quad(last[j],top[j],top[k],last[k],hue);
          batch.quad(top[j],lip[j],lip[k],top[k],hue.clone().multiplyScalar(.71));
        }
      }
      last = lip;
    }
  }

  function monuments(scene, uniforms, random, pyramids) {
    const stones = new Batch();
    for (const [x,z,r,h,angle] of pyramids) pyramid(stones,random,x,z,r,h,angle);
    const material = mineral(uniforms, `
      vec3 p = landPoint;
      vec2 lattice = vec2(p.x + .28 * p.z, p.y) * vec2(1.45,4.1);
      lattice.x += .5 * mod(floor(lattice.y),2.);
      float f = abs(fract(lattice.x) - .5);
      vec3 grain = texture2D(dust, vec2(p.x*.11 + p.z*.07, p.y*.17)).rgb;
      diffuseColor.rgb *= .83 + dot(grain,vec3(.17,.1,.07)) -
        .16*smoothstep(.44,.49,f)*(1.-smoothstep(7., 23.,length(vViewPosition)));`);
    const mesh = stones.mesh('Golden pyramid complex',scene,material);
    mesh.castShadow = mesh.receiveShadow = true;
  }

  // The opposite course is a ruined processional avenue. Keep the opening
  // between both pylons unobstructed, right down to the paved terrace.
  function sunCourt(scene, block) {
    const court = new Batch(), blue = 0x1b4b68, gold = 0xffbe38;
    const stone = 0xd39861, lime = 0xedbf82, turquoise = 0x118b8e;
    const box = (x,y,z,w,h,d,tint) => court.add(new T.BoxGeometry(w,h,d), tint, v(x,y,z));
    box(0,.425,12.93,8.96,.29,11.8,stone);
    for (let i = 0; i < 12; i++) {
      for (let j = -1; j <= 1; j++) {
        box(1.14*j,.583,7.54+.97*i,1.133,.042,.962,(i+j)%2 ? 0xe8b478 : 0xe4ae71);
      }
    }
    for (const sign of [-1,1]) {
      const x = 3.28*sign, z = 14.53;
      court.housing(v(x,0,z),[[.53,2.98,2.02,.077],[4.03,2.42,1.43,.072]],stone);
      for (const [y,w,h,d,tint] of [
        [.68,3.05,.26,2.17,lime],[.87,3.04,.11,2.11,blue],
        [3.81,2.5,.087,1.52,turquoise],[3.94,2.47,.089,1.5,gold],
        [4.12,2.64,.19,1.57,blue],[4.41,2.94,.13,1.88,gold]
      ]) box(x,y,z,w,h,d,tint);
      court.housing(v(x,0,z),[[4.2,2.64,1.58,.055],[4.36,2.92,1.86,.055]],lime);
      block(x,z,1.54,1.1,4.48);
      for (const face of [-1,1]) {
        const at = (dx,h) => v(x+dx,h,z+face*(1.031-(h-.53)*.0843));
        const solar = at(0,2.86);
        court.add(new T.CylinderGeometry(.325,.325,.081,28).rotateX(Math.PI/2),gold,solar);
        court.add(new T.TorusGeometry(.396,.052,6,28).rotateX(-face*.084),blue,solar);
        for (const side of [-1,1]) {
          for (let i = 0; i < 4; i++) {
            const y = 3.2 - i*.146;
            court.beam(at(side*.49,y),at(side*(1.07-.083*i),y-.115*i),.062,.061,
              [blue,gold,turquoise,blue][i],6);
          }
          for (let i = 0; i < 3; i++) {
            const y = 2.19-i*.27;
            court.beam(at(0,y-.197),at(side*.5,y),.044,.042,i===1 ? blue : gold,6);
          }
        }
      }
      // Stepped plinths and gilded pyramidions.
      const spire = sign*1.72, axis = 10.38;
      box(spire,.7,axis,.66,.2,.66,lime);
      box(spire,.85,axis,.59,.12,.59,blue);
      court.housing(v(spire,0,axis),[[.91,.434,.434,.018],[3.19,.24,.24,.012]],lime);
      box(spire,3.208,axis,.26,.052,.26,turquoise);
      const corners = [[1,1],[-1,1],[-1,-1],[1,-1]]
        .map(([a,b]) => v(spire+.128*a,3.23,axis+.128*b));
      court.quad(...corners,color(gold));
      for (let i = 0; i < 4; i++) {
        court.tri(corners[i],v(spire,3.58,axis),corners[(i+1)%4],color(gold));
      }
      block(spire,axis,.35,.35,3.59);
      for (const q of [7.63,9.83,12.03,16.88,18.29]) {
        const broken = q === 12.03 || (q === 9.83 && sign === -1) || (q === 16.88 && sign === 1);
        const h = broken ? 1.29 + .22*sign : 2.59;
        const root = v(x,0,q);
        court.turn(root,[[.559,0],[.559,.413],[.64,.407],[.682,.32],[.758,.314],[.758,0]],lime,12);
        court.beam(v(x,.747,q),v(x,h,q),.249,.191,stone,12);
        court.beam(v(x,.826,q),v(x,.905,q),.254,.251,blue,12);
        if (!broken) {
          court.turn(root,[[h-.068,.202],[h+.02,.211],[h+.28,.393],[h+.327,.391]],turquoise,12);
          court.beam(v(x,h+.26,q),v(x,h+.327,q),.404,.412,gold,12);
          box(x,h+.397,q,.846,.14,.846,lime);
        }
        block(x,q,.44,.44,h + (broken ? 0 : .48));
      }
    }
    const mesh = court.mesh('Sun court and processional avenue',scene);
    mesh.castShadow = mesh.receiveShadow = true;
  }

  // One-humped dromedaries at a rest stop. The tapered neck and jaw turn
  // around the shoulder line while the four foot pads stay planted.
  function caravan(scene, block) {
    const herd = [];
    const animals = [
      [-4.71,-4.85,.96,-.24,0xc86830,0xb42d22],
      [-3.42,-4.82,.8,.04,0xdd9950,0x574593],
      [-2.18,-4.72,1.1,-.13,0xc57936,0x087073]
    ];
    for (const [x,z,scale,yaw,fur,rug] of animals) {
      const root = new T.Group();
      root.position.set(x,ground(x,z)-.018,z);
      root.rotation.y = yaw;
      root.scale.setScalar(scale);
      scene.add(root);
      const body = new Batch(), head = new Batch();
      const leather = 0x582e26, cream = 0xffde8b, gold = 0xffac24;
      const dot = (b,px,py,pz,rx,ry,rz,c,a=0) =>
        b.add(new T.SphereGeometry(1,10,6).scale(rx,ry,rz).rotateZ(a),c,v(px,py,pz));
      const cord = (b,points,sizes,c) => {
        for (let j = 1; j < points.length; j++)
          b.beam(v(...points[j-1]),v(...points[j]),sizes[j-1],sizes[j],c,8);
      };
      // Hump, rib cage, belly and chest share a closed, longitudinal loft.
      let prev;
      for (const [a,top,bottom,w] of [
        [-.331,.528,.49,.035],[-.278,.624,.414,.093],[-.145,.658,.38,.122],
        [-.088,.744,.357,.136],[-.024,.786,.351,.132],[.038,.762,.354,.13],
        [.102,.685,.365,.119],[.18,.623,.385,.116],[.258,.592,.43,.1],[.317,.549,.498,.043]
      ]) {
        const ring = Array.from({length:12}, (_,k) => {
          const phi = k * TAU / 12;
          return v(a,mix(bottom,top,.5 + .5*cos(phi)),w*sin(phi));
        });
        for (let j = 0; j < 12; j++) {
          const k = (j + 1) % 12;
          if (prev) body.quad(prev[j],prev[k],ring[k],ring[j],color(fur));
          else body.tri(v(a,(top+bottom)*.5,0),ring[k],ring[j],color(fur));
          if (a > .31) body.tri(v(a,(top+bottom)*.5,0),ring[j],ring[k],color(fur));
        }
        prev = ring;
      }
      for (const side of [-1,1]) {
        const b = side * .068;
        for (const hind of [true,false]) {
          const hip = hind ? -.209 : .199;
          const knee = hip + (hind ? -.083 : .016) - side * .047;
          const ankle = hip - (hind ? .043 : .012) - side * .068;
          dot(body,hip,.459,b,.085,.13,.053,fur,hind ? -.31 : .15);
          cord(body,[[hip,.462,b],[knee,.248,b],[ankle,.067,b]],[.061,.031,.019],fur);
          dot(body,knee,.247,b,.036,.039,.029,fur);
          dot(body,ankle,.064,b,.025,.025,.021,leather);
          body.beam(v(ankle,.064,b),v(ankle+.014,.032,b),.018,.028,fur,7);
          dot(body,ankle+.032,.026,b,.048,.026,.03,leather);
        }
        const flank = side * .119;
        body.add(new T.BoxGeometry(.296,.165,.045),rug,v(-.035,.561,flank));
        for (const h of [.505,.606]) body.add(new T.BoxGeometry(.299,.015,.049),cream,v(-.035,h,flank));
        for (let j = -1; j <= 1; j++) {
          body.add(new T.BoxGeometry(.046,.046,.051).rotateZ(Math.PI/4), gold,v(-.035+j*.08,.555,flank));
          dot(body,-.035+j*.09,.461,flank,.014,.035,.014,0xbc1f2b);
        }
        dot(body,-.196,.618,flank,.064,.083,.041,leather,-.14);
      }
      cord(body,[[-.289,.594,0],[-.375,.437,.008],[-.37,.31,0]],[.017,.011,.012],fur);
      dot(body,-.369,.304,0,.019,.049,.014,leather);
      dot(body,.229,.57,0,.119,.092,.098,fur,.6);
      cord(body,[[.228,.506,0],[.324,.539,0],[.398,.667,0]],[.102,.093,.069],fur);
      dot(body,.334,.546,0,.088,.089,.091,fur,.44);
      dot(body,.399,.673,0,.076,.081,.074,fur);
      const joint = v(.398,.669,0);
      cord(head,[[0,0,0],[.035,.102,0],[.054,.226,0]],[.071,.063,.045],fur);
      dot(head,.025,.086,0,.07,.021,.069,rug,-.25);
      dot(head,.027,.102,0,.068,.008,.068,gold,-.25);
      dot(head,.101,.247,0,.103,.073,.067,fur,-.16);
      dot(head,.175,.22,0,.082,.046,.057,0xe4a35c,-.2);
      dot(head,.2,.205,0,.059,.02,.057,leather,-.13);
      for (const side of [-1,1]) {
        const b = .064 * side;
        dot(head,.04,.308,b*.66,.019,.04,.013,fur,.27);
        dot(head,.116,.263,b,.012,.012,.008,0x180f13);
        dot(head,.218,.233,b*.68,.014,.006,.007,leather);
        cord(head,[[.086,.301,b*.78],[.108,.219,b],[.192,.195,b*.85],[.194,.256,b*.77]],
          [.007,.007,.006,.006],leather);
      }
      const trunk = body.mesh('Caravan saddle and body',root);
      trunk.castShadow = trunk.receiveShadow = true;
      const neck = head.mesh('Articulated camel neck',root);
      neck.position.copy(joint);
      neck.castShadow = neck.receiveShadow = true;
      herd.push(neck);
      block(x,z,.69*scale,.23*scale,root.position.y + 1.15*scale);
    }
    return t => herd.forEach((neck,j) => {
      neck.rotation.z = .084 * sin(1.14*t+j*3) - .6 * Math.pow(.5 + .5 * sin(.44*t+4*j),12);
      neck.rotation.y = .26 * sin(.77*t+j*2.5);
    });
  }

  function palmGrove(scene, random, block) {
    const trunks = new Batch(), leaves = new Batch();
    const palms = [
      [3.95,-4.75,2.15,.22],[4.73,-4.93,1.51,-.15],
      [5.16,-5.53,2.46,-.19],[8.37,-5.53,3.16,.25],
      [10.48,-4.43,2.58,-.26],[9.6,-.47,2.63,-.32],
      [7.09,.3,2.13,.04],[5.13,.07,2.85,.49],
      [4.41,.16,1.74,.15],[-7.37,-6.49,2.12,.47],
      [-6.71,-5.14,2.73,.52],[-7.94,-5.47,1.57,.12]
    ];
    for (const [x,z,h,lean] of palms) {
      const root = ground(x,z) - .22;
      const pivot = u => v(x + lean*u*u, root + h*u, z + .096 * sin(u*3.1));
      for (let j = 0; j < 16; j++) {
        const r = h * (.035 - .015 * j/16);
        trunks.beam(pivot(j/16),pivot((j+1)/16),r*1.16,r*.91,j%2 ? 0x814121 : 0x995a2c,7);
      }
      const top = pivot(1);
      let radius = 0, highest = top.y;
      for (let i = 0; i < 15; i++) {
        const layer = i%3, spread = h * (.39 + .09*random() - .06*layer);
        const angle = i * 2.4 + random() * .45;
        const hue = color(0x136332).lerp(color(0xb4c532),random()*.78);
        const point = (u,d) => {
          const r = spread*u;
          const y = h * ((.31 + .13*layer)*u - .49*u*u);
          return v(top.x + cos(angle)*r - sin(angle)*d, top.y + y - .79 * abs(d),
            top.z + sin(angle)*r + cos(angle)*d);
        };
        for (let k = 0; k < 11; k++) {
          const a = k / 11, b = (k+1) / 11;
          const inner = point(a,0), next = point(b,0);
          highest = max(highest,next.y);
          for (const sign of [-1,1]) {
            const width = spread * (.14+.04*random()) * sign * sqrt(sin(Math.PI*(a+.045)));
            const tip = point(a+.154,width), out = point(b+.032,width*.47);
            const shade = hue.clone().multiplyScalar(.91+.27*random());
            leaves.tri(inner,next,out,shade);
            leaves.tri(inner,out,tip,shade,shade,hue.clone().multiplyScalar(1.42));
          }
        }
        radius = max(radius,spread*1.09);
      }
      block(top.x,top.z,radius,radius,highest+.14,true);
    }
    const bark = trunks.mesh('Date palms',scene);
    bark.castShadow = bark.receiveShadow = true;
    bark.layers.enable(1);
    const canopy = leaves.mesh('Date palm fronds',scene,new T.MeshPhongMaterial({
      side:T.DoubleSide, vertexColors:true, specular:0x050602
    }));
    canopy.castShadow = canopy.receiveShadow = true;
    canopy.layers.enable(1);
  }

  function riverbank(scene, random) {
    const stones = new Batch(), reeds = new Batch();
    for (let i = 0; i < 57; i++) {
      const a = i * TAU / 48, r = 1.09 + random() * .22;
      const oasis = i < 48;
      const x = oasis ? lakeX + lakeRX * r * cos(a) : -6.5 + random()*1.93;
      const z = oasis ? lakeZ + lakeRZ * r * sin(a) : -6.5 + random()*2.92;
      if ((x > 0 && x < 2.8) || shore(x,z) < .96) continue;
      if (random() > .29) {
        const width = .073 + .164*random();
        for (let j = 0; j < 4; j++) {
          const u = x + j*.084, w = z + random()*.16;
          const size = width * (1 - .21*j);
          const tint = color(0x8e4e29).lerp(color(0xd7954d),random());
          const stone = new T.DodecahedronGeometry(size).scale(1.2,.67,.78).rotateY(a+.2*j);
          stones.add(stone,tint,v(u,ground(u,w)-.017,w));
        }
      }
      if (random() < .31) continue;
      const tint = color(oasis ? 0x267447 : 0xa55e2e);
      const height = .095 + random()*.189;
      for (let j = 0; j < 23; j++) {
        const angle = j * 2.4 + .081*random();
        const u = x + .119 * cos(angle), w = z + .119 * sin(angle);
        const y = ground(u,w) - .042;
        const tip = v(u + .118*cos(angle),y + height*(.71+.42*random()),w + .118*sin(angle));
        const side = tint.clone().lerp(color(0xe7d84a),.48 * random());
        const dx = .028 * sin(angle), dz = .028 * cos(angle);
        reeds.tri(v(u-dx,y,w+dz),v(u+dx,y,w-dz),tip,side,side,color(0xf7db53));
      }
    }
    const pebbles = stones.mesh('Spring shore stones',scene);
    const sedges = reeds.mesh('Oasis sedges',scene,new T.MeshLambertMaterial({
      vertexColors:true,side:T.DoubleSide
    }));
    for (const mesh of [pebbles,sedges]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.layers.enable(1);
    }
  }

  function spring(scene, renderer, uniforms) {
    const mirror = new T.PerspectiveCamera();
    mirror.layers.set(1);
    const target = new T.WebGLRenderTarget(1,1,{ minFilter:T.LinearFilter });
    target.texture.encoding = T.sRGBEncoding;
    const reflection = new T.Matrix4();
    const strength = { value:0 };
    const water = new T.Mesh(new T.PlaneGeometry(9,5.45).rotateX(-Math.PI/2),
      new T.ShaderMaterial({
        uniforms: {
          ...uniforms, strength, reflection: { value:reflection }, mirrorMap: { value:target.texture },
          ellipse: { value:new T.Vector4(lakeX,lakeZ,lakeRX,lakeRZ) }
        },
        vertexShader: `
          varying vec3 world;
          void main() {
            world = (modelMatrix*vec4(position,1.)).xyz;
            gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
          }`,
        fragmentShader: `
          varying vec3 world;
          uniform float seconds;
          uniform sampler2D dust;
          uniform vec3 sun;
          uniform vec4 ellipse;
          uniform float strength;
          uniform sampler2D mirrorMap;
          uniform mat4 reflection;
          void main() {
            vec2 p = world.xz;
            float radius = length((p-ellipse.xy)/ellipse.zw) +
              .066*sin(p.x*2.28+p.y) + .043*sin(3.*p.y-p.x*.73);
            if (radius > 1.2) discard;
            vec2 a = texture2D(dust,p*vec2(.13,.39)+seconds*vec2(.03,.01)).rg;
            vec2 b = texture2D(dust,p*vec2(.21,.71)-seconds*vec2(.01,.04)).gb;
            vec3 n = normalize(vec3((a.x+b.x-1.)*.134,1.,(a.y+b.y-1.)*.15));
            vec3 eye = normalize(cameraPosition-world);
            float fresnel = .04 + .96*pow(1.-clamp(dot(n,eye),0.,1.),4.);
            float spec = pow(max(0., dot(n, normalize(eye + sun))), 120.);
            vec3 pool = mix(vec3(.015,.51,.59),vec3(.29,.94,.85),smoothstep(.52,1.06,radius));
            vec3 sky = mix(vec3(.29,.77,.92),vec3(1.,.86,.67),.45);
            if (strength > 0.) {
              vec4 clip = reflection*vec4(world,1.);
              vec2 uv = clip.xy / clip.w * .5 + .5 + n.xz*vec2(.057,.18);
              sky = mix(sky,texture2D(mirrorMap,uv).rgb,.91*strength);
            }
            float shoreLight = smoothstep(.88,1.04,radius + .053*(b.x-.5));
            vec3 water = mix(pool,sky,fresnel)+.6*spec+.08*(a.x-.5);
            gl_FragColor = vec4(mix(water,vec3(.89,.91,.74),.52*shoreLight),1.);
          }`
      }));
    water.position.set(lakeX,level,lakeZ);
    water.name = 'Oasis spring';
    scene.add(water);
    const direction = v(), matrix = new T.Matrix4(), frustum = new T.Frustum();
    // Render only the nearby reflected landmarks, without another shadow pass.
    function draw(t,camera) {
      strength.value = uniforms.detail.value * (1 - smooth(11,20,camera.position.distanceTo(water.position)));
      if (!strength.value) return;
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      if (!frustum.setFromProjectionMatrix(matrix).intersectsObject(water)) return;
      mirror.aspect = camera.aspect;
      mirror.fov = Math.atan(Math.tan(camera.fov*Math.PI/360)*1.18) * 360 / Math.PI;
      mirror.position.copy(camera.position);
      mirror.position.y = 2*level - camera.position.y;
      mirror.up.set(0,-1,0);
      camera.getWorldDirection(direction);
      direction.y *= -1;
      mirror.lookAt(direction.add(mirror.position));
      mirror.updateMatrixWorld();
      mirror.updateProjectionMatrix();
      reflection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
      const shadow = renderer.shadowMap.enabled, previous = renderer.getRenderTarget();
      try {
        renderer.shadowMap.enabled = false;
        renderer.setRenderTarget(target);
        renderer.render(scene,mirror);
      } finally {
        renderer.setRenderTarget(previous);
        renderer.shadowMap.enabled = shadow;
      }
    }
    function resize(high) {
      uniforms.detail.value = high ? 1 : 0;
      const { width, height } = renderer.domElement;
      const scale = min(.4,410/max(width,height));
      target.setSize(high ? Math.ceil(width*scale) : 1,high ? Math.ceil(height*scale) : 1);
    }
    return { water, draw, resize, dispose() { target.dispose(); } };
  }

  function kites(scene) {
    const flock = [];
    const plumage = new T.MeshBasicMaterial({ side:T.DoubleSide, vertexColors:true });
    for (let i = 0; i < 4; i++) {
      const bird = new T.Group();
      const body = new Batch(), ink = color(0x412923);
      body.add(new T.SphereGeometry(1,6,4).scale(.044,.036,.166),ink);
      body.tri(v(0,0,.036),v(-.085,0,.21),v(.085,0,.21),ink);
      body.mesh('Kite',bird,plumage);
      const wings = [-1,1].map(sign => {
        const b = new Batch();
        b.quad(v(0,0,-.08),v(.27*sign,.053,-.12),v(.27*sign,.044,.01),v(0,0,.09),ink);
        b.tri(v(.27*sign,.053,-.12),v(.53*sign,.014,.072),v(.27*sign,.044,.01),ink);
        return b.mesh('Kite wing',bird,plumage);
      });
      scene.add(bird);
      flock.push({ bird, wings });
    }
    return t => flock.forEach(({bird,wings},i) => {
      const phase = t*.14 + i*.45;
      bird.position.set(-4.6 + 5 * sin(phase),5.06 + .33*i + .32*cos(phase),-17.5 - 4.6*cos(phase));
      bird.rotation.set(0,phase-Math.PI/2,.21*sin(phase));
      const flap = .15 + .58*sin(8.1*t+i)*Math.pow(.5+.5*sin(1.4*t+i),6);
      wings[0].rotation.z = -flap;
      wings[1].rotation.z = flap;
    });
  }

  I.worlds.desert = function ({scene, renderer, sun, key, fill, seed}) {
    const random = rand(seed + 919);
    sun.set(-.87,.427,-.296).normalize();
    key.position.copy(sun).multiplyScalar(45);
    key.color.setHex(0xffe3c2);
    key.intensity = 1.91;
    fill.color.setHex(0xc6d4ff);
    fill.groundColor.setHex(0xff9f6b);
    fill.intensity = .48;
    scene.fog = new T.FogExp2(0xffc990, .0165);
    const uniforms = {
      dust: { value:dustMap(seed) }, seconds: { value:0 },
      sun: { value:sun }, detail: { value:1 }
    };
    // The free-flight model samples terrain at 90 Hz. Index the clearance
    // ramps in 4 m cells so distant rocks never enter the inner loop.
    const cells = Array.from({ length:256 }, () => []);
    const cell = q => min(15,max(0,8 + floor(q*.25)));
    function block(x,z,rx,rz,h,round=false) {
      const obstacle = [x,z,rx,rz,h+.22,round];
      const reach = max(0,h+.22-.14)/1.82;
      for (let j = cell(z-rz-reach); j <= cell(z+rz+reach); j++) {
        for (let i = cell(x-rx-reach); i <= cell(x+rx+reach); i++) cells[i+j*16].push(obstacle);
      }
    }
    const pyramids = [
      [-7.94,-21.85,5.11,6.79,-.62],[-20.4,-28.72,4.6,6.11,-.41],
      [-7.06,-37.4,4.34,5.81,-.63],[-8.9,16.87,3.8,5.56,-.56]
    ];
    const sky = skyDome(scene, uniforms);
    for (const object of [key,fill,sky]) object.layers.enable(1);
    dunes(scene, uniforms);
    const pool = spring(scene, renderer, uniforms);
    canyon(scene, uniforms, random, block);
    monuments(scene, uniforms, random, pyramids);
    sunCourt(scene,block);
    palmGrove(scene, random, block);
    riverbank(scene, rand(seed+1425));
    const turn = caravan(scene, block), soar = kites(scene);

    // The arch has two distinct routes. A low approach follows the sandy
    // opening, and a high one clears the rock. Allow more room at either end.
    function underArch(x,z,altitude) {
      const depth = abs(z - archZ);
      return altitude < 3.16 && depth < 5.3 &&
        abs(x - archX) < 1.09 + .46 * max(0, depth - 1.6);
    }
    function ceiling(x,z,altitude) {
      if (!underArch(x,z,altitude)) return 12;
      return 2.56 - .69 * smooth(.17,1.11,abs(x-archX)) + 1.58 * max(0,abs(z-archZ) - 1.72);
    }
    function clearance(x,z,altitude) {
      const passage = underArch(x,z,altitude);
      let y = max(.14,ground(x,z) + .14 + .40*smooth(0,.78,max(abs(x)-2,abs(z)-3)));
      for (const [cx,cz,rx,rz,top,round] of cells[cell(x)+16*cell(z)]) {
        const a = abs(x-cx), b = abs(z-cz);
        if (passage && !round && abs(cz - archZ) < 5.3) continue;
        const gap = round ? max(0,hypot(a,b)-rx) : hypot(max(0,a-rx),max(0,b-rz));
        y = max(y,top - 1.82*gap);
      }
      for (const [cx,cz,side,h,angle] of pyramids) {
        const a = x-cx, b = z-cz;
        const radial = max(abs(a*cos(angle)-b*sin(angle)),abs(a*sin(angle)+b*cos(angle)));
        y = max(y,.42 + h*(1 - radial/side));
      }
      return y;
    }
    return {
      sky, ...pool, clearance, ceiling, minWidth:.56, maxFov:104,
      update(t) { uniforms.seconds.value = t; turn(t); soar(t); }
    };
  };
})(Island, THREE);
