/* Xinyi at dusk. A miniature flight deck above a procedural city, not a map. */
(function (I, T) {
  'use strict';
  const { Batch, TAU, color, rand, v } = I;
  const { sin, cos, abs, hypot, max, min, floor, round } = Math;
  const STREET = -1.72;
  const TOWER = { x: 4.62, z: -14.25, angle: .395, top: 5.57 };
  const SUN = v(-.307, .114, -1).normalize();

  function texture(bytes, size) {
    const map = new T.DataTexture(bytes, size, size, T.RGBAFormat);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.generateMipmaps = map.needsUpdate = true;
    return map;
  }

  // Chunky low cloud fragments catch the orange light below the blue hour.
  // The two cloud layers share a periodic texture, drifting at different rates.
  function sunset(scene, random, clock) {
    const noise = new Uint8Array(128 * 128 * 4);
    for (let i = 0; i < noise.length; i++) noise[i] = floor(random() * 256);
    const mat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      uniforms: { wind: clock, sun: { value: SUN }, grain: { value: texture(noise, 128) } },
      vertexShader: `
        varying vec3 ray;
        void main(){
          ray = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
          gl_Position.z = gl_Position.w;
        }`,
      fragmentShader: `
        varying vec3 ray;
        uniform vec3 sun;
        uniform float wind;
        uniform sampler2D grain;
        float clouds(vec2 q) {
          return dot(vec4(texture2D(grain,q).r, texture2D(grain,q*2.03).g,
              texture2D(grain,q*4.18).b, texture2D(grain,q*9.34).a),vec4(.51,.28,.15,.06));
        }
        void main() {
          vec3 d = normalize(ray);
          float y = max(d.y,0.);
          float facing = max(0.,dot(d, sun));
          float dist = distance(d, sun);
          float dusk = pow(facing, 4.);
          float t = exp(-y*6.);
          vec3 col = mix(vec3(.062,.12,.37),vec3(.49,.58,.932),exp(-y*3.2));
          col = mix(col, vec3(.995,.34,.48), (1.-smoothstep(.02,.296,y))*(.12+.77*dusk));
          col = mix(col, mix(vec3(.71,.52,.85), vec3(1.,.805,.415),dusk), t*t);
          col += vec3(.54,.211,.089)*exp(-6.*dist)+vec3(.45,.27,.045)*exp(-15.*dist);
          float disk = 1.-smoothstep(.030,.032,dist);
          col = mix(col, vec3(1.,1.,.895),disk);
          vec2 uv = d.xz * vec2(.015,.028) / (.053+y);
          float high = clouds(uv*2.4 + vec2(-wind*.00025, .61));
          float low = clouds(uv + vec2(wind*.00045, .32)) + .25*(high-.5);
          float mask = smoothstep(.037,.124,y) * (1.-smoothstep(.37,.89,y));
          vec3 rim = mix(vec3(.83,.536,.79),vec3(1.,.755,.521),dusk);
          col = mix(col, rim, .43*smoothstep(.50,.78,high)*mask);
          vec3 cloud = mix(rim, vec3(.314,.28,.565), smoothstep(.567,.80,low));
          col = mix(col, cloud, mask*smoothstep(.51,.67,low) * (.94-.44*disk));
          gl_FragColor = vec4(col,1.);
        }`
    });
    const sky = new T.Mesh(new T.SphereGeometry(160, 24, 12), mat);
    sky.name = 'Xinyi · apricot sky';
    sky.frustumCulled = false;
    sky.renderOrder = 2;
    scene.add(sky);

    const ridges = new Batch();
    for (let layer = 0; layer < 3; layer++) {
      const radius = [56, 77, 108][layer], phase = random() * TAU;
      const count = 852;
      const levels = [];
      for (let j = 0; j < count; j++) {
        const a = j / count * TAU, x = sin(a), z = -cos(a);
        const rise = .017 * cos(7*a+phase) + .011 * sin(15*a+2*phase)
          + .006 * sin(a*35+1.55)+.0025*sin(a*85+phase)+.005*random();
        const bright = max(0, x * SUN.x + z * SUN.z) ** 4;
        const h = .034 + layer*.024 + rise + .045 * sin(2*a+.75)**2;
        const tint = color([0x393461,0x62578f,0x8e77ae][layer])
          .lerp(color([0x69446f,0xb35979,0xf9857e][layer]), bright);
        const bottom = tint.clone().lerp(color(0xffad96),.31);
        levels.push([v(x*radius,radius*h,z*radius), v(x*(radius-16),-2.22,z*(radius-16)), tint, bottom]);
      }
      for (let j = 0; j < count; j++) {
        const [a,b,c,d] = levels[j], [A,B,C,D] = levels[(j+1)%count];
        ridges.tri(a,b,B,c,d,D);
        ridges.tri(a,B,A,c,D,C);
      }
    }
    ridges.mesh('Taipei basin · mountain layers',scene,new T.MeshBasicMaterial({vertexColors:true,fog:false}));
    return sky;
  }

  // Texels carry window light, curtain-wall reflectivity and spandrel coverage.
  // Mipmapping integrates whole floors as the city recedes behind the landmark.
  function windows(random) {
    const size = 512, bytes = new Uint8Array(size*size*4);
    for (let row = 0; row < 32; row++) {
      const chance = .13 + .57 * random();
      for (let col = 0; col < 32; col++) {
        const lit = random() < chance, amber = random() < .68;
        const bright = 24 + 227*random()**1.6, glass = .49 + .44*random();
        const shade = random() * 12;
        for (let j = 0; j < 16; j++) {
          for (let i = 0; i < 16; i++) {
            const t = ((16*row+j)*size+col*16+i)*4;
            const pane = i>0 && i<15 && j>2 && j<15;
            let lamp = lit && pane ? bright*(j<shade ? .5 : 1) : 0;
            if (j === 13) lamp = min(255,lamp*1.6);
            bytes[t] = amber ? lamp : 0;
            bytes[t+1] = amber ? 0 : lamp;
            bytes[t+2] = 255 * (pane ? glass : j===1 ? .71 : .19);
            bytes[t+3] = pane ? 255 : 0;
          }
        }
      }
    }
    return texture(bytes,size);
  }

  function glassMaterial(random) {
    return new T.ShaderMaterial({
      vertexColors: true,
      uniforms: { glazing:{ value:windows(random) },sun:{value:SUN} },
      vertexShader: `
        attribute float family;
        varying vec3 wallPos, wallN, albedo;
        varying vec2 pane;
        varying float building;
        void main() {
          wallPos = position;
          wallN = normal;
          albedo = color;
          building = family;
          pane = uv;
          gl_Position = projectionMatrix * viewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec3 wallPos, wallN, albedo;
        varying vec2 pane;
        varying float building;
        uniform vec3 sun;
        uniform sampler2D glazing;
        void main(){
          vec3 view = cameraPosition - wallPos;
          float dist = length(view);
          vec3 ray = reflect(-normalize(view),wallN);
          float jade = step(3.5,building);
          vec4 bay = texture2D(glazing,pane/32.);
          vec4 blinds = texture2D(glazing,vec2(pane.x*.4,pane.y)/32.);
          float facing = max(dot(ray,sun),0.);
          float top = smoothstep(-.12,.22,ray.y);
          float edge = max(dot(wallN, sun),0.);
          float dusk = max(dot(ray.xz,sun.xz),0.);
          vec3 reflection = mix(vec3(.012,.022,.05),vec3(.169,.19,.465),top)
             + vec3(1.29,.29,.13)*pow(dusk,6.)*smoothstep(-.21,.16,ray.y);
          reflection += vec3(1.,.61,.27)*pow(facing,48.);
          float orientation = abs(wallN.z);
          vec3 c = albedo*(.33+.41*bay.b + .55*edge + .19*orientation);
          c += (reflection*(.13 + .56*bay.b)*(.31+.69*bay.a)) * (1.-.73*jade);
          c *= .45+.55*bay.b;
          c *= .27+.73*smoothstep(-1.75, 1.69,wallPos.y);
          vec3 windows = vec3(1.,.493,.154)*bay.r + vec3(.506,.846,1.)*bay.g;
          if(building<.5){
            c += 1.1*windows;
          }else if(building<1.5){
            c += mix(vec3(.057,.055,.098),vec3(.102,.118,.174),orientation)*(1.-blinds.a);
            c += .66*vec3(.8,.97,1.)*(blinds.r+blinds.g)*bay.a;
          }else if(building<2.5){
            c += .61*windows*vec3(1.,.81,.58)+vec3(.88,.25,.077)*bay.a*blinds.r;
            c *= .74+.32*blinds.b;
          }else if(building<3.5){
            c += .38*windows;
            c += reflection*.25*bay.a;
          }else{
            c += .27*windows + .13*blinds.r*vec3(1.,.743,.47);
            c += vec3(.002,.059,.045)*bay.a*orientation;
          }
          c = mix(c, vec3(.298,.17,.315),1.-exp(-.00053*dist*dist*(1.-.81*jade)));
          gl_FragColor = vec4(c,1.);
          #include <encodings_fragment>
        }`
    });
  }

  // Slots share corner positions. One façade draw covers all tiers, with bays
  // quantised to leave the same mullion at each corner of a tapering wall.
  function blocks(random) {
    const solid = new Batch(), glass = new Batch(), light = new Batch();
    const uv = [], family = [], obstacles = [];
    function corners(x,z,y,w,d,angle = 0) {
      const c = cos(angle), s = sin(angle);
      return [[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j]) =>
        v(x+.5*(i*w*c+j*d*s), y, z+.5*(j*d*c-i*w*s)));
    }
    function story(low,high,tint,floors,hero=false) {
      const highTint = color(tint), vents = color(0x34334d);
      const kind=hero ? 4 : floor(abs(low[0].x*7.38+low[0].z*1.33))%4;
      const bay = [.067,.094,.132,.062,.054][kind];
      for(let j=0;j<4;j++){
        const next = (j+1)%4;
        const a=low[j],b=high[j],c=high[next],d=low[next];
        const start = floor(random()*32), bottom = floor(random()*32);
        const end = start + max(2, round(c.distanceTo(b)/bay));
        const top = bottom + floors;
        glass.quad(a,b,c,d,highTint);
        uv.push(start,bottom, start,top, end,top, start,bottom, end,top, end,bottom);
        for (let k=0;k<6;k++) family.push(kind);
      }
      solid.quad(low[0],low[1],low[2],low[3],vents);
      solid.quad(high[3],high[2],high[1],high[0],color(0x777489));
    }
    function box(slot,x,z,y,w,d,h,tint,angle=0) {
      const low=corners(x,z,y,w,d,angle), high=corners(x,z,y+h,w,d,angle);
      const c = color(tint);
      slot.quad(high[3],high[2],high[1],high[0],c);
      slot.quad(low[0],low[1],low[2],low[3],c);
      for (let j=0;j<4;j++) slot.quad(low[j],high[j],high[(j+1)%4],low[(j+1)%4],c);
    }
    function obstacle(x,z,r,top) {
      if (hypot(x,z)<33) obstacles.push([x,z,r,top]);
    }
    function clearance(x,z) {
      // Random neighbours vary in height. Their outer climb ramps can meet
      // the roof edge, but must not encroach on the level 4 by 6 metre court.
      const outside=hypot(max(0,abs(x)-2),max(0,abs(z)-3));
      if (!outside) return .14;
      let minimum = .14;
      for (const [a,b,r,h] of obstacles) {
        const dx = x-a, dz = z-b;
        if (abs(dx)>r+h || abs(dz)>r+h) continue;
        minimum = max(minimum,h-max(0,hypot(dx,dz)-r)*1.35);
      }
      return min(minimum,.14+1.9*outside);
    }
    function compile(scene) {
      const facades = glass.mesh('Xinyi · illuminated curtain walls',scene,glassMaterial(random));
      facades.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      facades.geometry.setAttribute('family',new T.Float32BufferAttribute(family,1));
      facades.castShadow = true;
      const architecture = solid.mesh('Xinyi · balconies, decks and structure',scene);
      architecture.castShadow = architecture.receiveShadow = true;
      light.mesh('Xinyi · cornice lighting',scene,new T.MeshBasicMaterial({vertexColors:true}));
      // Buffer attributes now own compact copies. Release the large JS staging
      // arrays so the collision closure never retains them on mobile browsers.
      for(const batch of [solid,glass,light]) {
        batch.positions.length=batch.normals.length=batch.colors.length=0;
      }
      uv.length=family.length=0;
    }
    return { solid, light, corners, story, box, obstacle, clearance, compile };
  }

  function taipei101(city) {
    const { x,z,angle,top } = TOWER;
    const { solid,light,corners,story,box,obstacle } = city;
    const square = (y,w) => corners(x,z,y,w,w,angle);
    function course(slot,y,width,h,tint) { box(slot,x,z,y,width,width,h,tint,angle); }
    function shaft(y0,y1,bottom,width,tint,floors) {
      const low = square(y0,bottom), high = square(y1,width);
      story(low,high,tint,floors,true);
      for (let side=0;side<4;side++) {
        solid.beam(low[side],high[side],.023,.025,0x12283d,6);
        const shift = low[side].clone().sub(v(x,y0,z)).normalize().multiplyScalar(.026);
        light.beam(low[side].clone().add(shift),high[side].clone().add(shift),.007,.01,0x8ffde7,6);
      }
    }
    // The tapered foot and eight outward-flaring sections are separate solids.
    // Four large gold coins face outward below the first bamboo section.
    shaft(STREET, .05, 1.42, .91, 0x328599, 25);
    course(solid,-.41,1.135,.065,0x394455);
    course(light,-.365,1.143,.028,0xffdb70);
    for(let i=0;i<4;i++) {
      const theta = angle + i*TAU/4;
      const center = v(x+.514*sin(theta),-.163,z+.514*cos(theta));
      const q = new T.Quaternion().setFromAxisAngle(I.Y,theta);
      light.add(new T.TorusGeometry(.127,.022,6,24),0xffc059,center,q);
      light.add(new T.TorusGeometry(.062,.011,5,4).rotateZ(Math.PI*.25),0xffe798,center,q);
    }
    let y=.04;
    for (let n=0;n<8;n++) {
      const cap = y+.532;
      shaft(y,cap-.052,.863,1.124, n % 2 ? 0x068780 : 0x088986, 8);
      course(solid,cap-.069,1.16,.07,0x17364b);
      course(light,cap-.042,1.173,.028,0x73ffdf);
      const brim = square(cap-.02,1.14);
      // Upturned corners and projecting paired fins break the square profile.
      for(let i=0;i<4;i++) {
        const tip = brim[i], p = tip.clone().sub(v(x,cap-.02,z)).multiplyScalar(.083);
        const end = tip.clone().add(p);
        end.y += .091;
        solid.beam(tip,end,.042,.018,0x092e39,5);
        light.beam(tip.clone().add(v(0,.021,0)),end,.017,.009,0xfad985,5);
        const a = brim[(i+1)%4], b = brim[(i+3)%4];
        for (const side of [a,b]) {
          const up = v().lerpVectors(tip,side,.109).add(v(0,.039,0));
          solid.beam(tip,up,.038,.024,0x0e3f4f,5);
        }
      }
      y = cap;
    }
    shaft(y,y+.24,.775,.655,0x39af95,7);
    course(light,y+.225,.67,.018,0xc0ffe8);
    shaft(y+.242,y+.42,.481,.419,0x458991,5);
    course(solid,y+.42,.435,.025,0x1d3549);
    const antenna=v(x,y+.445,z);
    solid.turn(antenna,[[0,0],[0,.151],[.127,.092],[.19,.073],[.43,.052],[.53,.027],[.751,.016],[.751,0]],0x465262,10);
    for (const [h,r] of [[.034,.151],[.116,.115],[.201,.101],[.361,.073],[.52,.039]]) {
      light.beam(v(x,antenna.y+h,z),v(x,antenna.y+h+.028,z),r,r,0xffe294,10);
    }
    light.beam(v(x,antenna.y+.229,z),v(x,top,z),.052,.014,0xffba61,8);
    light.add(new T.IcosahedronGeometry(.046,1),0xff4c53,v(x,top,z));
    obstacle(x,z,1.04,top+.28);
  }

  const facadeColors=[0x123953,0x4c4097,0x6d8fa2,0x353063,0x193042,0x415883,0x145878,0x33598a,0x783746];
  const trimColors=[0x7cc8ff,0xffb46d,0xffda88,0x78f7eb,0xff7ba3,0xa89afb];
  // Dividing street blocks first leaves continuous avenues for the train,
  // and reserves sightlines from the deck to the tower and setting sun.
  function district(city, random) {
    const { box, solid, light, corners, story, obstacle } = city;
    const choose = list=>list[floor(random()*list.length)];
    function tower(x,z,w,d,height,detail,bevel=0) {
      const y = STREET+.021, tint = choose(facadeColors), trim = choose(trimColors);
      const h = height - y;
      let end = height;
      const main = corners(x,z,height,w,d);
      if (bevel) {
        for (const p of main) p.y-=bevel*(p.x-x+w*.5)/w;
      }
      story(corners(x,z,y,w,d),main,tint,max(4,round(h/.082)));
      if (detail && h>1.75) {
        for (const corner of main) {
          solid.beam(v(corner.x,y-.011,corner.z),v(corner.x,corner.y-.015,corner.z),
            .021,.021,0x7e869a,4);
        }
        if (!bevel) {
          box(solid,x,z,height-.048,w+.055,d+.055,.074,0x546281);
          const h2 = min(.31,h*.061+.024);
          box(solid,x,z,height+.025,w*.65,d*.65,h2,0x53657e);
          end += .025+h2;
          if (Math.sin(z*6)>0) {
            for (const s of [-1,1]) {
              const cx=x+w*.135*s;
              box(solid,cx,z,end-.001,w*.203,d*.358,.06,0x31344c);
              for(let h=-1;h<=1;h++){
                box(solid,cx,z+d*h*.081,end+.054,w*.205,d*.032,.011,0x75839b);
              }
            }
            end+=.06;
          } else {
            const r=min(w,d)*.127;
            solid.turn(v(x,0,z),[[end-.004,0],[end-.004,r],[end+.13,r],[end+.158,r*.68],[end+.158,0]],0x7f96a8,9);
            end+=.158;
          }
          if (random() < .42) {
            solid.beam(v(x,end-.16,z),v(x,end+.34,z),.023,.013,0x596582,6);
            end += .34;
            light.add(new T.IcosahedronGeometry(.021,0),0xff5240,v(x,end,z));
          }
        }
        if (bevel) {
          // The canted office roof has steel diagonals on the outward wall.
          for(let i=0;i<3;i++){
            const a=v().lerpVectors(main[0],main[1],i/3), b=v().lerpVectors(main[0],main[1],(i+1)/3);
            solid.beam(a,v(b.x,y+.23,b.z),.028,.028,0xe9d5c6,6);
            solid.beam(b,v(a.x,y+.23,a.z),.028,.028,0xe9d5c6,6);
          }
        } else if (sin(3*x+z)>.48) {
          for (let h=height-.354;h>y+.2;h-=.414) {
            box(solid,x,z,h,w+.026,d+.026,.031,0x8a8a96);
          }
        }
        if (h>2.25 && random()<.68) {
          // Sink the luminous handrail just into the roof lip. Its two inset
          // end caps must not land on the intersecting panes of the next wall.
          const rail=main.map(p=>v(p.x,p.y+(bevel ? .013 : .04),p.z));
          for(let i=0;i<4;i++) {
            const a=rail[i], b=rail[(i+1)%4];
            const inset=v().subVectors(b,a).normalize().multiplyScalar(.009);
            light.beam(a.clone().add(inset),b.clone().sub(inset),.021,.021,trim,4);
          }
          if (random()<.62) {
            for(let i=0;i<2;i++){
              const p = rail[i].clone();
              p.z+=.017;
              p.y-=.009;
              light.beam(p,v(p.x,p.y-h*.76,p.z),.015,.015,trim,4);
            }
          }
        }
      } else if (random()<.6) {
        box(solid,x,z,height-.002,w*.69,d*.54,.074,0x575977);
        end += .072;
      }
      if (end>-.12) obstacle(x,z,hypot(w,d)*.5+.1,end+.28);
    }
    const loc=(j,across)=> Math.sign(j)*((across ? 3.5 : 4.4)+(abs(j)-.5)*(across ? 3.5 : 3.9));
    for(let i=-11;i<=11;i++) for(let j=-10;j<=10;j++) {
      if (!i && !j) continue;
      const x=loc(i,true), z=loc(j,false);
      const r=hypot(x,z);
      if (r>41) continue;
      const near = r<22;
      const w=i ? 2.99 : 6.49, d=j ? 3.39 : 8.29;
      box(solid,x,z,STREET-.015,w,d,.041,near ? 0x4d5269 : 0x424559);
      if (i===1 && j===-3) {
        // Connected shopping podium of the landmark.
        tower(x+.9,z,1.01,2.91,-1.075,true);
        continue;
      }
      if (!i && j===-1) continue;
      const nx=i && !near ? 1 : i ? 2 : 4, nz=j && !near ? 1 : j ? 2 : 5;
      for(let u=0;u<nx;u++) for(let s=0;s<nz;s++){
        const a=x+w*((u+.5)/nx-.5), b=z+d*((s+.5)/nz-.5);
        if (i===-1 && j===-1 && !u && !s) continue;
        if (i===-2 && j===-3 && u && !s) continue;
        if (i===1 && j===-1 && u && s) continue;
        if (i===1 && j===-2 && u && !s) continue;
        const skyline = near ? 2.53 : 2.83;
        let roof = -.92 + random()**1.91*skyline;
        if(r>32) roof+=random()*.32;
        if (!i && j<0) roof = min(roof, j===-2 ? -.48 : .63);
        if ((j===-1 || j===-2) && i===1 && u===0) roof = min(roof,-.54);
        if (j<0 && abs(a/(3.25-b)+.308)<.14) roof = min(roof,1.25);
        if (j<0 && abs(a/(3.25-b)-.268)<.125) roof=min(roof,j>=-3?-.6:1.89);
        const bw=w/nx*(.54+random()*.32), bd=d/nz*(.5+random()*.37);
        tower(a,b,bw,bd,roof,near && roof>.25);
      }
    }
    tower(-5.97,-7.14,1.07,1.27,2.23,true);
    tower(-8.05,-14.94,1.14,1.39,3.31,true,.59);
    tower(5.98,-5.51,1.12,1.4,1.86,true);
    tower(6.02,-11.1,1.18,1.2,2.49,true,.44);
    tower(2.19,-7.14,1.7,.91,-.85,true);
  }

  function civicPlaza(city, random) {
    const {solid,light,box,obstacle} = city;
    const x=-1.69, z=-6.19;
    // Ribbed elliptical arena, a small stadium park and a planted promenade
    // occupy the block between the flight deck and the railway.
    const base=-.47;
    const ring=(slot,y,rTop,rBot,h,tint)=>{
      slot.add(new T.CylinderGeometry(rTop,rBot,h,46).scale(1,1,.875),tint,v(x,y+h*.5,z));
    };
    ring(solid,STREET,1.377,1.167,base-STREET,0x495370);
    ring(light,base-.228,1.362,1.358,.107,0xffb961);
    ring(solid,base-.11,1.451,1.391,.129,0x233654);
    ring(light,base+.004,1.444,1.444,.049,0x64dbef);
    const p=(a,h)=>v(x+1.44*cos(a)*cos(h),base+.053+.761*sin(h),z+1.26*sin(a)*cos(h));
    const sectors=64;
    for(let i=0;i<sectors;i++){
      const a=i*TAU/sectors, b=(i+1)*TAU/sectors;
      const anchor=p(a,0);
      solid.beam(v(anchor.x,STREET,anchor.z),anchor.clone().add(v(0,-.022,0)),.022,.021,0xc9b9a8,6);
      const shell=color(i%2 ? 0xb2c4d5 : 0xbfcfdb);
      for(let j=0;j<9;j++) {
        const low=j*.163, high=(j+1)*.163;
        const stripe=j===3 && i%4!==0 ? color(0x385983) : shell;
        solid.quad(p(a,low),p(a,high),p(b,high),p(b,low),stripe);
        if(j===3 || j===4) {
          light.beam(p(a,low),p(b,low),.007,.007,0x76eeff,4);
        }
      }
      solid.tri(p(a,1.467),v(x,base+.814,z),p(b,1.467),shell);
    }
    obstacle(x,z,1.48,.55);
    box(solid,1.546,-5.537,STREET+.022,3.153,1.883,.032,0x194948);
    for(let j=0;j<2;j++) {
      const offset=1.71+j*.68;
      box(solid,offset,-5.49,STREET+.046,.213,1.761,.018,0xc1987f);
    }
    for (let i=0;i<42;i++){
      const a=.146+(i%6)*.24+random()*.071,b=-4.76-floor(i/6)*.248-random()*.077;
      const r=.152+random()*.109;
      solid.add(new T.IcosahedronGeometry(r).rotateY(2.4*i),
        random()>.43?0x275b57:0x36766b,v(a,STREET+r*.89,b));
    }
    for(let i=0;i<13;i++){
      const a=2.94+(random()-.5)*.16,b=-4.79-i*.129;
      const r=.22+random()*.217;
      solid.add(new T.IcosahedronGeometry(r).rotateY(2.4*i),0x2b5d55,v(a,STREET+r*.7,b));
    }
  }

  // Only the silhouette, glass and ends of the cars resolve from this height.
  // Share a single two-level coachwork mesh across the traffic instances.
  function carBody() {
    const car=new Batch();
    const section=(w,d,y)=>[v(w,y,d),v(-w,y,d),v(-w,y,-d),v(w,y,-d)];
    const base=section(.037,.083,.004), waist=section(.037,.083,.045);
    const roof=section(.029,.045,.073);
    const steel=color(0xafbdc6), windshield=color(0x182332);
    const ends=[color(0xfffbe0),steel,color(0xff3e15),steel];
    car.quad(...base,steel);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      car.quad(base[i],waist[i],waist[j],base[j],ends[i]);
      car.quad(waist[i],roof[i],roof[j],waist[j],windshield);
    }
    car.quad(roof[3],roof[2],roof[1],roof[0],color(0xfcf9ee));
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(car.positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(car.normals,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(car.colors,3));
    return geometry;
  }

  function transit(scene,city,random) {
    const { box, solid, light }=city;
    box(solid,0,0,STREET-.32,107,107,.32,0x211d37);
    const track = -8.3;
    // One of the longer sightlines follows a Y-shaped concrete viaduct.
    box(solid,0,track,-.111,78,.35,.187,0x686881);
    box(solid,0,track,.072,77.9,.24,.024,0x212638);
    for(const sign of [-1,1]) {
      const z=track+sign*.175;
      box(solid,0,z,.07,77.98,.04,.081,0x697091);
      box(light,0,z,.024,77.95,.044,.018,0xffac60);
      box(solid,0,track+sign*.073,.095,77.88,.018,.025,0x47475e);
    }
    for(let i=-10;i<=10;i++){
      const x=i*3.5;
      box(solid,x,track,STREET,.157,.131,1.3,0x72748d);
      for(const k of [-1,1]){
        solid.beam(v(x,-.46,track),v(x+.23*k,-.126,track),.083,.09,0x8588a0,6);
      }
    }

    const train = new T.Group();
    const coach = new Batch(), lit = new Batch();
    for(let j=-2;j<=2;j++) {
      const x=j*.834;
      coach.housing(v(x,0,track), [[.124,.78,.193,.04],[.16,.809,.216,.042],
        [.308,.805,.216,.04],[.35,.753,.187,.029]],0xf7eff0);
      box(coach,x,track,.349,.524,.135,.022,0x9bafc4);
      if (j<2) box(coach,x+.417,track,.164,.061,.164,.153,0x282838);
      for (const sign of [-1,1]){
        box(coach,x,track+sign*.108,.174,.7,.01,.039,0x1e86ff);
        box(coach,x,track+sign*.108,.215,.704,.008,.082,0x152e43);
        for(let i=-4;i<=4;i++) {
          box(lit,x+i*.077,track+sign*.112,.227,.066,.006,.061,
            i%3 ? 0xffe0a1 : 0xbde9ff);
        }
      }
    }
    box(coach,2.066,track,.22,.021,.14,.081,0x18384a);
    for (const k of [-1,1]) box(lit,2.072,track+k*.061,.177,.02,.032,.025,0xfff7aa);
    coach.mesh('Metro · silver coaches',train);
    lit.mesh('Metro · lit carriages',train,new T.MeshBasicMaterial({vertexColors:true}));
    const trains = [train, train.clone(), train.clone()];
    scene.add(...trains);

    // Road markings, crossings and amber lane edges viewed from above.
    const roadPaint = new Batch();
    for(const across of [false,true]) for(const side of [-1,1]) {
      const onStreet=(x,z)=>across ? v(x,STREET+.004,z) : v(z,STREET+.004,-x);
      for(let j=0;j<6;j++){
        const y=side*(across ? 4.4+3.9*j : 3.5+3.5*j);
        const spacing=across ? 3.5 : 3.9, first=across ? 3.5 : 4.4;
        for(const sign of [-1,1]) for(let k=1;k<=6;k++){
          const middle=sign*(first+(k-1)*spacing);
          const start=middle+.323*sign,end=middle+(spacing-.32)*sign;
          const mark=(left,right,a,b,tint)=>{
            roadPaint.quad(onStreet(left,b),onStreet(right,b),onStreet(right,a),onStreet(left,a),color(tint));
          };
          mark(min(start,end)+.066,max(start,end)-.066,y-.013,y+.013,0xdb9441);
          for (let line=-2;line<=2;line++) {
            mark(start-.046,start+.046,y+line*.082-.023,y+line*.082+.023,0x9a9bac);
          }
        }
        for(let k=-14;k<=14;k++) {
          const x=k*1.74;
          const block=(abs(x)-first)/spacing;
          if(abs(block-round(block))*spacing<.395) continue;
          const r=roadPaint,amber=color(0xffad69);
          for(const s of [-1,1]){
            const p=y+s*.216;
            r.quad(onStreet(x-.068,p+.024),onStreet(x+.068,p+.024),
              onStreet(x+.068,p-.024),onStreet(x-.068,p-.024),amber);
          }
        }
      }
    }
    roadPaint.mesh('Xinyi · avenue crossings',scene,new T.MeshBasicMaterial({vertexColors:true}));
    // Two alternating cars in each repeating cell. Wrapping the lane by one
    // cell resets only the hidden end of the avenue.
    const lanes = [], vehicle=carBody(), material=new T.MeshBasicMaterial({vertexColors:true});
    for (const across of [false,true]) for (const sign of [-1,1]) {
      const group=new T.InstancedMesh(vehicle,material,12*24);
      const period=across ? 7 : 7.8, matrix=new T.Matrix4();
      matrix.makeRotationY(sign<0 ? Math.PI : 0);
      if (across) group.rotation.y=Math.PI*.5;
      let index=0;
      for(const side of [-1,1]) for(let i=0;i<6;i++){
        const road = (across ? 4.4+3.9*i : 3.5+3.5*i)*side, x=road-sign*.097;
        for (let k=0;k<2;k++){
          const paint=color(random()>.66 ? 0xffbf33 : random()>.42 ? 0xa0bde6 : 0xf7e8d5);
          const phase=period*.5*(k+.16+.7*random());
          for(let j=-6;j<6;j++){
            group.setMatrixAt(index,matrix.setPosition(x,STREET,period*j+phase));
            group.setColorAt(index++,paint);
          }
        }
      }
      group.name='Xinyi · moving traffic';
      group.frustumCulled=false;
      scene.add(group);
      lanes.push({group,across,sign,period});
    }

    // A soft clearance ridge keeps both chase camera and craft above the cars
    // regardless of train position, without changing the central arena.
    const floorHeight=city.clearance;
    city.clearance=(x,z)=>max(floorHeight(x,z),.645-abs(z-track)*.73);
    return t=>{
      trains.forEach((train,i)=>{
        train.position.x=((t*.74 + i*20+25.5)%60)-30;
      });
      for (const {group,across,sign,period} of lanes) {
        group.position[across?'x':'z']=sign*((t*(across ? .56 : .445))%period);
      }
    };
  }

  // A matte, segmented roof with inset painted rings and inset anti-slip panels.
  // Screen-space line coverage prevents the seams flickering at flight height.
  function landingDeck(scene,city,random) {
    const { solid, light, story, corners, box, obstacle } = city;
    story(corners(0,0,STREET,5.78,7.5),corners(0,0,-.31,5.78,7.5),0x2c5167,16);
    solid.housing(v(),[[-.36,5.81,7.53,.04],[-.16,6.43,7.99,.49],[-.028,6.43,7.99,.49]],0x435168);
    light.housing(v(),[[-.137,6.45,8.01,.49],[-.093,6.45,8.01,.49]],0xffb955);
    solid.housing(v(),[[-.07,6.439,8,.49],[-.005,6.439,8,.49]],0x667795);
    for (const k of [-1,1]) for(let i=-3;i<=3;i++){
      const x=k*3.065, z=i*1.052;
      box(solid,x,z,-.02,.136,.23,.071,0x343451);
      box(light,x,z,.05,.069,.164,.014,i%3?0x4dfcfa:0xff955b);
    }
    for (const side of [-1,1]) for(const dz of [-1,1]){
      const x=side*2.815,z=dz*3.526;
      solid.turn(v(x,0,z),[[0,0],[0,.145],[.104,.145],[.146,.082],[.266,.072],[.266,0]],0x273243,10);
      light.turn(v(x,0,z),[[.136,.103],[.189,.086],[.189,0]],0xffb24c,10);
      light.turn(v(x,0,z),[[.254,.089],[.341,.075],[.368,.051],[.386,0]],0xff5f47,10);
      obstacle(x,z,.22,.57);
    }
    const base = [];
    for(const [x,z] of [[2.73,4],[-2.73,4],[-3.219,3.51],[-3.219,-3.51],[-2.73,-4],[2.73,-4],[3.219,-3.51],[3.219,3.51]]) {
      base.push(v(x,0,z));
    }
    const floorMesh = new Batch();
    for(let j=0;j<8;j++) floorMesh.tri(v(),base[(j+1)%8],base[j],color(0x26345b));
    const grain = new Uint8Array(4*128*128);
    for (let i=0;i<grain.length;i++) grain[i]=floor(random()*256);
    const eye = v();
    const paint = new T.ShaderMaterial({
      extensions:{derivatives:true},
      uniforms:{ sun:{value:SUN}, noiseMap:{value:texture(grain,128)}, craft:{value:eye} },
      vertexShader:`
        varying vec3 p;
        void main(){
          p=position;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }
      `,
      fragmentShader:`
        varying vec3 p;
        uniform vec3 sun;
        uniform vec3 craft;
        uniform sampler2D noiseMap;
        float edge;
        float stripe(float d, float halfWidth){
          return 1.-smoothstep(halfWidth-edge,halfWidth+edge,abs(d));
        }
        void main(){
          vec2 q=abs(p.xz);
          edge=max(.0001,.6*length(fwidth(p.xz)));
          vec3 noise=texture2D(noiseMap,p.xz*1.8).rgb-.5;
          vec2 tile=abs(fract(p.xz*1.75+.5)-.5);
          float groove=1.-smoothstep(.48-1.75*edge,.48+1.75*edge,max(tile.x,tile.y));
          vec3 col=vec3(.087,.138,.245)+vec3(.022,.023,.047)*groove
            + .026*noise.r + .072*texture2D(noiseMap,p.xz*.026).r;
          vec3 view=normalize(cameraPosition-p);
          float shine=pow(max(0.,dot(reflect(-view,vec3(0,1,0)),sun)),13.);
          col += vec3(1.,.45,.27)*shine*(.36+.08*noise.g);
          col += vec3(.09,.12,.195)*pow(1.-max(view.y,0.),2.);
          float corner=max(q.x-2.,q.y-3.);
          float r=length(q);
          float track=max(stripe(corner,.019), stripe(r-.84,.015));
          track=max(track, stripe(q.y,.014)*(1.-smoothstep(0.,.01,corner)));
          col=mix(col,vec3(.66,.92,.955),track*.81);
          float lane=max(q.x-2.77,q.y-3.6);
          float led=stripe(lane,.025);
          col += vec3(.01,.52,.69)*(led+.24*exp(-11.*abs(lane)));
          float outside=smoothstep(.23,.24,corner)*(1.-smoothstep(.43,.45,corner));
          float dash=1.-smoothstep(.28-edge,.28+edge,abs(fract((q.y+q.x*.76)*2.6)-.5));
          col=mix(col,vec3(.99,.595,.212),outside*dash);
          float t=length(p.xz-vec2(0.,2.246));
          float h=max(stripe(q.x-.162,.046)*stripe(p.z-2.246,.248),
             stripe(q.x,.162)*stripe(p.z-2.246,.042));
          float spots=max(stripe(t-.53,.034),h);
          float chevron=stripe(abs(p.x)*.55-(p.z+1.66),.035)*stripe(p.x,.227);
          col=mix(col,vec3(1.,.749,.18),max(spots,chevron));
          vec2 flag=q-vec2(1.03,0.);
          vec2 goal=vec2(q.x-.44,p.z+2.5);
          float ao=max(max(1.-smoothstep(.05,.29,length(flag)),1.-smoothstep(.1,.32,length(goal))),
            1.-smoothstep(.1,.31,length(q-vec2(2.,3.))));
          float shadow=(1.-smoothstep(.024,.158+.095*craft.y,length(p.xz-craft.xz)))
              *max(0.,1.-.53*craft.y);
          col *= 1.-.59*max(shadow,ao);
          gl_FragColor=vec4(col,1.);
        }
      `
    });
    floorMesh.mesh('Xinyi · rooftop practice deck',scene,paint);
    return (t,camera,drone)=>eye.copy(drone.position);
  }

  // World-space additive particles. Each shell is a spherical distribution of
  // sparks with drag, a gravitational arc and a tapered trail of older samples.
  function festival(scene,random,clock) {
    const origins=[], velocity=[], colors=[], flight=[];
    const height={value:720};
    const prefersStill=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function point(origin,direction,tint,start,delay,size) {
      origins.push(origin.x,origin.y,origin.z);
      velocity.push(direction.x,direction.y,direction.z);
      colors.push(tint.r,tint.g,tint.b);
      flight.push(start,delay,size);
    }
    function burst(origin,radius,start,count,palette){
      for(let i=0;i<count;i++){
        const polar=(i+.5)/count*2-1, r=Math.sqrt(1-polar*polar);
        const a=i*2.39996;
        const direction=v(cos(a)*r,polar,sin(a)*r);
        direction.multiplyScalar(radius*(.72+random()*.28));
        const tint=color(palette[i%palette.length]);
        const t=start+.034*random();
        const size=.048+.028*random();
        for(let j=0;j<18;j++){
          point(origin,direction,tint,t,j*.015,size);
        }
      }
    }
    const {x,z,top}=TOWER;
    if (!prefersStill) {
      burst(v(x+2.35,4.23,z-1.29),1.63,1.87,106,[0xffeb74,0xffae51,0xff7a45,0xffebba]);
      burst(v(x-2.19,3.49,z-.38),.992,2.016,65,[0xffceaf,0xff638d,0xffaf79]);
      for(const side of [-1,1]){
        for(let k=0;k<5;k++) {
          const origin=v(x+side*.5,1.587+.532*k,z+.21);
          for(let i=0;i<5;i++){
            const d=v(side*(1.25+random()*.44),.516+i*.151,(random()-.5)*.25);
            for(let j=0;j<18;j++) point(origin,d,color(0xffb443),.51+k*.137,j*.015,.053);
          }
        }
      }
    }
    point(v(x,top,z),v(),new T.Color(0xff1a1a),0,-1,.735);
    for(const side of [-1,1]) for(const back of [-1,1]){
      point(v(side*2.815,.35,back*3.526),v(),new T.Color(0xff372a),0,-1,.57);
      point(v(side*3.065,.067,back*2.104),v(),new T.Color(0x1cfff1),0,-2,.49);
    }
    const rays=new T.BufferGeometry();
    rays.setAttribute('position',new T.Float32BufferAttribute(origins,3));
    rays.setAttribute('velocity',new T.Float32BufferAttribute(velocity,3));
    rays.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    rays.setAttribute('flight',new T.Float32BufferAttribute(flight,3));
    const glow=new T.ShaderMaterial({
      vertexColors:true, depthWrite:false, transparent:true, blending:T.AdditiveBlending,
      uniforms:{clock,height},
      vertexShader:`
        attribute vec3 velocity, flight;
        uniform float clock,height;
        varying vec3 lamp;
        void main(){
          float delay=flight.y;
          float age=mod(clock,10.2)-flight.x-delay;
          vec3 p=position;
          float brightness;
          if(delay<0.){
            brightness= delay < -1. ? .52 : .46+.42*sin(5.3*clock);
          } else {
            if(age<0. || age>1.04) {
              gl_Position=vec4(0.,0.,2.,1.);
              gl_PointSize=1.;
              lamp=vec3(0.);
              return;
            }
            p+=velocity*(1.-exp(-3.31*age));
            p.y-=.634*age*age;
            brightness=.72*(1.-smoothstep(.42,1.04,age))*exp(-7.3*delay);
          }
          vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
          float size=height*projectionMatrix[1][1]*flight.z/max(.01,2.*clip.w);
          gl_PointSize=clamp(size,1.5,96.);
          lamp=color*brightness*min(1.,size*.51);
          gl_Position=clip;
        }`,
      fragmentShader:`
        varying vec3 lamp;
        void main(){
          vec2 p=gl_PointCoord*2.-1.;
          float falloff=max(0.,1.-dot(p,p));
          gl_FragColor=vec4(lamp*falloff*falloff*falloff,1.);
        }`
    });
    const fireworks=new T.Points(rays,glow);
    fireworks.name='Xinyi · festival fireworks and rooftop beacons';
    fireworks.frustumCulled=false;
    fireworks.renderOrder=3;
    scene.add(fireworks);
    return height;
  }

  I.worlds.taipei=function({scene,renderer,sun,key,fill,seed}) {
    const random=rand(seed ^ 101), clock={value:0};
    sun.copy(SUN);
    key.position.copy(sun).multiplyScalar(45);
    key.color.setHex(0xffb390);
    key.intensity=1.56;
    fill.color.setHex(0xb9ddff);
    fill.groundColor.setHex(0xc188a7);
    fill.intensity=.87;
    scene.fog=new T.FogExp2(0x705579,.0165);
    const sky=sunset(scene,random,clock), city=blocks(random);
    taipei101(city);
    district(city,random);
    civicPlaza(city,random);
    const travel=transit(scene,city,random);
    const draw=landingDeck(scene,city,random);
    city.compile(scene);
    const height=festival(scene,random,clock);
    return { sky, draw, clearance:city.clearance,
      resize() { height.value=renderer?.domElement?.height || 720; },
      update(t) { clock.value=t; travel(t); }
    };
  };
})(Island,THREE);
