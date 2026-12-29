/* The observatory on a moon of a ringed planet. Sky directions are inertial,
   while the illuminated runway, geology and survey dishes use local metres. */
(function (I, T) {
  'use strict';
  const { Batch, v, TAU, color, rand, smooth, mix, clamp } = I;
  const { cos, sin, hypot, abs, max, min, floor } = Math;
  const planet = v(.236, .144, -1).normalize();
  const right = v().crossVectors(planet, I.Y).normalize();
  const axis = v().crossVectors(right, planet).addScaledVector(right, -.31)
    .addScaledVector(planet, -.312).normalize();
  const planetRadius = .091;
  const moon = v(1, .204, -.273).normalize(), moonRadius=.048;
  const pole = v(.482, .875, -.005).normalize();
  const dishes = [
    [-4.30,-10.3,.95,1.26], [-10.7,-15.1,.66,.84], [12.8,11.9,1.05,-2.0]
  ];
  const cabins = [
    [-7.32,-8.81,.87], [-2.02,-11.77,.64], [10.53,8.67,.92], [14.96,9.3,.84]
  ];
  const arrays = [[18.4,-2.71,1],[18.4,1.03,1],[-8.68,11.42,1],[-8.68,15.22,1]];

  // Periodic, filtered detail at three scales. The same seed controls rock
  // ridges and the mottling in the ice. Mipmaps keep distant details stable.
  function fields(seed) {
    const random = rand(seed + 238), n = 256;
    const table = Float32Array.from({length:n*n}, random);
    const at = (i,j) => table[(i&255) + ((j&255)<<8)];
    function noise(x, z) {
      const i = floor(x), j = floor(z), u = smooth(i, i+1, x), w = smooth(j, j+1, z);
      return mix(mix(at(i,j), at(i+1,j), u), mix(at(i,j+1), at(i+1,j+1), u), w);
    }
    const texels = new Uint8Array(n*n*4);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const idx = 4*(j*n+i);
        // Integer numbers of cells per tile, wrapping at each octave.
        let total = 0;
        for (let level = 0; level < 5; level++) {
          const cells = 16 << level, x = i*cells/n, y = j*cells/n, a = floor(x), b = floor(y);
          const f = smooth(a,a+1,x), g = smooth(b,b+1,y), c = (a+1)%cells, d = (b+1)%cells;
          const value = mix(mix(at(a,b),at(c,b),f), mix(at(a,d),at(c,d),f),g);
          if (level === 0) texels[idx+1] = 255*value;
          if (level === 4) texels[idx+2] = 255*value;
          total += value*(16>>level);
        }
        texels[idx] = 255*total/31;
        texels[idx+3] = 255;
      }
    }
    const map = new T.DataTexture(texels,n,n,T.RGBAFormat);
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.needsUpdate = true;
    return {noise, map};
  }

  function universe(scene, uniform, seed) {
    // The gas giant, both halves of its rings, the clouds and reciprocal
    // shadows share one ray and one planet axis. No sky textures or post pass.
    const sky = new T.Mesh(new T.BoxGeometry(2,2,2), new T.ShaderMaterial({
      uniforms: uniform, side:T.BackSide, depthWrite:false,
      vertexShader: `
        varying vec3 ray;
        void main() {
          ray=position;
          vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_Position=p.xyww;
        }
      `,
      fragmentShader: `
        varying vec3 ray;
        uniform sampler2D field;
        uniform vec3 center, pole, axis, sun, moon;
        uniform float radius, moonRadius, clock, resolution;

        // The thin Cassini division and a softer outer dust belt.
        float belt(float r, float aa) {
          float body=.30*smoothstep(1.20,1.46,r)+.59*smoothstep(1.46-aa,1.54+aa,r);
          body*=1.-smoothstep(1.757-aa,1.79+aa,r);
          body+=.67*smoothstep(1.838-aa,1.87+aa,r)*(1.-smoothstep(2.012-aa,2.046+aa,r));
          body+=.30*smoothstep(2.066-aa,2.08+aa,r)*(1.-smoothstep(2.126-aa,2.155+aa,r));
          body*=1.-.39*(1.-smoothstep(.012,.035+aa,abs(r-1.615)));
          body*=1.-.47*(1.-smoothstep(.002,.018+aa,abs(r-1.944)));
          vec3 grooves=texture2D(field,vec2(r*.48,.24)).rgb;
          return clamp(body*(.57+.51*grooves.b+.25*grooves.r),.0,1.);
        }
        vec3 giant(vec3 bg, vec3 D) {
          float f=dot(D,center);
          if (f<.962) return bg;
          vec3 p=(D*f-center)/radius;
          float rho=length(p);
          float edge=clamp(.70/resolution/radius,.0015,.045);
          vec3 sky=bg+vec3(.13,.060,.14)*exp(-14.*abs(rho-1.));
          float chord=sqrt(max(0.,1.-rho*rho));
          float nearSide=f-radius*chord;
          if (rho<1.+edge) {
            vec3 N=normalize(p-D*chord);
            float latitude=dot(axis,N);
            vec2 u=vec2(dot(N,normalize(cross(center,axis)))*.40+.003*clock,latitude);
            float eddy=texture2D(field,u*vec2(.80,1.30)).r-.5;
            float lat=latitude+eddy*.059;
            vec3 stream=texture2D(field,vec2(.41,lat*.42)).rgb;
            vec3 low=mix(vec3(.18,.045,.12),vec3(.93,.27,.18),stream.r);
            vec3 high=mix(vec3(.95,.42,.24),vec3(1.,.86,.55),stream.g);
            vec3 clouds=mix(low,high,smoothstep(.18,.88,stream.g+eddy*.23));
            clouds+=(stream.b-.5)*.13;
            clouds*=1.-.24*smoothstep(.67,1.,abs(lat));
            float incidence=dot(N,sun);
            float crossAt=-latitude/dot(axis,sun);
            float shade=crossAt>0.?belt(length(N+sun*crossAt),edge):0.;
            float irradiance=pow(max(incidence,0.),.65)*(1.-.78*shade);
            vec3 dark=vec3(.058,.028,.155)*(.58+.69*clouds);
            vec3 lit=clouds*irradiance*1.17+dark;
            float limb=pow(1.-chord,2.4);
            lit+=limb*mix(vec3(.18,.16,.74),vec3(1.,.65,.33),smoothstep(-.28,.28,incidence));
            sky=mix(sky,lit,1.-smoothstep(1.-edge,1.+edge,rho));
          }
          float div=dot(D,axis);
          if (div<-.012) {
            float t=dot(center,axis)/div;
            vec3 hit=(D*t-center)/radius;
            float r=length(hit);
            if (r<2.23 && (t<nearSide || rho>1.)) {
              float lit=dot(hit,sun)<0.?smoothstep(.92,1.04,length(cross(hit,sun))):1.;
              vec3 dust=mix(vec3(.53,.29,.37),vec3(1.,.78,.49),smoothstep(1.26,1.71,r));
              vec3 ring=mix(vec3(.115,.081,.24),dust,lit);
              // Project each pixel onto the ring plane. A grazing limb has a
              // much larger radial footprint than the ansae on either side.
              float aa=min(.069,edge*t*length(hit-axis*dot(hit,D)/div)/max(r,.001));
              sky=mix(sky,ring,belt(r,aa));
            }
          }
          return sky;
        }

        // Face east from the launch court to see the icy companion in phase.
        vec3 satellite(vec3 bg, vec3 d) {
          float f=dot(d,moon);
          if (f<.995) return bg;
          vec3 p=(d*f-moon)/moonRadius;
          float r=length(p);
          float h=sqrt(max(0.,1.-r*r));
          vec3 n=normalize(p-d*h);
          float light=max(0.,dot(n,sun));
          vec2 u=n.yz*.251+.10*n.x;
          float mare=texture2D(field,u).r*.69+texture2D(field,u*4.3).r*.31;
          float a=smoothstep(.30,.73,mare);
          vec3 surface=mix(vec3(.26,.32,.49),vec3(.66,.86,1.),a);
          surface*=vec3(.038,.056,.145)+light;
          surface+=.42*vec3(.41,.78,1.)*pow(1.-h,2.)*light;
          float aa=.84/resolution/moonRadius;
          return mix(surface,bg+vec3(.026,.069,.15)*exp(-8.*abs(r-1.)),smoothstep(1.-aa,1.+aa,r));
        }

        vec3 galaxy(vec3 d) {
          vec2 uv=d.xy+vec2(.22,-.38)*d.z;
          vec2 warp=texture2D(field,uv*.38).rg-.5;
          vec2 band=uv+.066*warp;
          float dust=texture2D(field,.084+band*1.34).r;
          float fine=texture2D(field,band*6.7).r;
          float loc=dot(d,pole)+.058*warp.x+.024*(dust-.5);
          float disc=exp(-abs(loc)*19.);
          float core=pow(max(.0,dot(d,normalize(vec3(-.34,.18,-1.)))),12.);
          float filament=abs(dust+.26*fine-.62);
          float extinction=disc*(.22+1.57*(1.-smoothstep(.0,.18,filament)));
          vec3 arm=mix(vec3(.16,.075,.46),vec3(.71,.31,.48),core*(.55+warp.x));
          vec3 cloud=arm*disc*(.21+core)*(.47+dust+fine*.31);
          vec3 filamentLight=cloud*exp(-extinction*vec3(1.,1.5,2.));
          float horizon=exp(-max(d.y,0.)*14.);
          vec3 zenith=vec3(.0017,.0036,.025)+vec3(.032,.032,.069)*warp.y*warp.y;
          vec3 haze=mix(vec3(.26,.064,.28),vec3(.057,.182,.36),smoothstep(-.35,.15,d.x));
          return zenith+haze*horizon+filamentLight;
        }
        void main() {
          vec3 d=normalize(ray);
          gl_FragColor=vec4(satellite(giant(galaxy(d),d),d),1.);
          #include <encodings_fragment>
        }
      `
    }));
    sky.name = 'Galactic dust and ringed giant';
    sky.frustumCulled = false;
    sky.renderOrder = 50;
    scene.add(sky);

    // Star centres stay at fixed celestial directions. Use finite, filtered
    // point spreads for pinpricks and reserve diffraction spikes for giants.
    const random = rand(seed+343);
    const positions = [], lights = [];
    function star(d, intensity) {
      const f = d.dot(planet);
      if (f>0 && d.clone().multiplyScalar(f).distanceTo(planet)<planetRadius+.0015) return;
      if (d.dot(moon)>Math.sqrt(1-moonRadius*moonRadius)) return;
      const t = planet.dot(axis)/d.dot(axis);
      if (t>0) {
        const r = d.clone().multiplyScalar(t).distanceTo(planet)/planetRadius;
        if (r>1.25 && r<2.08) intensity *= .24;
      }
      const temp = random();
      positions.push(d.x*205, d.y*205, d.z*205);
      lights.push(temp>.8 ? 1 : .69, temp>.8 ? .77 : .87, temp>.8 ? .59 : 1, intensity);
    }
    for (let i=0; i<22000; i++) {
      const y=random(), a=TAU*random(), r=Math.sqrt(1-y*y), d=v(sin(a)*r,y,cos(a)*r);
      const inArm = abs(d.dot(pole)) < .082;
      if (random() > (inArm ? .99 : .47)) continue;
      star(d, (.11+.23*random()+.85*random()**12)*(.56+.44*smooth(.01,.16,y)));
    }
    for (const face of [[-.49,.17,-1],[-.17,.144,-1],[.545,.224,-1],[.082,.21,-1],
      [.74,.22,1],[-.57,.32,1],[.99,.3,-.2],[-1,.2,.07]]) star(v(...face).normalize(),1.62);
    const stars = new T.BufferGeometry();
    stars.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    stars.setAttribute('light',new T.Float32BufferAttribute(lights,4));
    const points = new T.Points(stars, new T.ShaderMaterial({
      uniforms:uniform, transparent:true, blending:T.AdditiveBlending, depthWrite:false,
      vertexShader: `
        attribute vec4 light;
        varying vec4 flux;
        uniform float resolution;
        void main() {
          flux=light;
          gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          float size=light.a>1.3?21.:3.1+4.3*light.a;
          gl_PointSize=size*clamp(sqrt(resolution/800.),.82,1.64);
        }
      `,
      fragmentShader: `
        varying vec4 flux;
        void main() {
          vec2 p=gl_PointCoord-.5;
          float r2=dot(p,p);
          float light=exp(-38.*r2)+.12*exp(-12.*r2);
          if (flux.w>1.3) {
            vec2 p2=p*p;
            light=1.1*exp(-225.*r2)+.15*exp(-12.*r2);
            light+=.42*exp(-min(p2.x,p2.y)*1200.-max(p2.x,p2.y)*18.);
          }
          gl_FragColor=vec4(flux.rgb,clamp(flux.w*light,0.,1.));
        }
      `
    }));
    points.frustumCulled = false;
    points.name = 'Stellar field';
    points.renderOrder = -4;
    scene.add(points);
    return {sky, stars};
  }

  function cometTrails(scene, uniform) {
    // Screen-thin fading trails follow disjoint arcs in the celestial frame.
    // Each meteor has a fixed radiant, one lifetime and a transparent reset.
    const points = [], parameters = [], uv = [];
    for (const [az, y, s, start, period] of [
      [-.095,.287,-1,1.93,8.5],[.48,.215,-1,5.4,10.3],[-.42,.295,-1,8.2,14.1],
      [1.8,.34,1,1.2,9.2],[-1.1,.26,-1,4.7,7.6],[3.14,.27,-1,1.3,10.3],[-2.3,.24,1,2.2,11.3]
    ]) {
      for (const [u,w] of [[0,0],[0,1],[1,0],[0,1],[1,1],[1,0]]) {
        points.push(sin(az),y,-cos(az));
        parameters.push(s,start,period);
        uv.push(u,w);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('parameters',new T.Float32BufferAttribute(parameters,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    const streaks = new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms:uniform, transparent:true, depthWrite:false, side:T.DoubleSide,
      blending:T.AdditiveBlending,
      vertexShader: `
        uniform float clock;
        attribute vec3 parameters;
        varying vec2 tex;
        varying float strength;
        void main() {
          float age=clamp(mod(clock-parameters.y,parameters.z)*.94,0.,1.);
          strength=smoothstep(0.,.25,age)*(1.-smoothstep(.52,1.,age));
          vec3 side=normalize(vec3(-position.z,0.,position.x))*parameters.x;
          vec3 along=normalize(side-vec3(0.,.54,0.));
          vec3 up=normalize(.54*side+vec3(0.,1.,0.));
          tex=uv;
          vec3 ray=position+along*(.39*age-.152*uv.x)+up*.012*(uv.y-.5);
          gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray*135.,1.);
        }
      `,
      fragmentShader: `
        varying vec2 tex;
        varying float strength;
        void main() {
          float y=tex.y-.5;
          float core=exp(-y*y*155.)+.36*exp(-y*y*24.);
          float head=exp(-pow(abs(tex.x-.024)*36.,2.)-y*y*31.);
          gl_FragColor=vec4(mix(vec3(.52,.78,1.),vec3(1.),head),
            strength*(core*(1.-tex.x)*(1.-tex.x)+head));
        }
      `
    }));
    streaks.name='Meteor shower';
    streaks.frustumCulled=false;
    streaks.renderOrder=-2;
    scene.add(streaks);
  }

  function polarLights(scene, uniform) {
    // A folded sheet sampled along its arc, with vertical emission columns.
    // Multiple folds can overlap; flux is additive on these thin strata.
    const geom = new T.PlaneGeometry(1,1,196,1);
    const veil = new T.Mesh(geom,new T.ShaderMaterial({
      uniforms:uniform, transparent:true, depthWrite:false, side:T.DoubleSide,
      blending:T.AdditiveBlending,
      vertexShader: `
        uniform float clock;
        varying vec2 uv0;
        void main() {
          float q=uv.x, t=.106*clock;
          float fold=sin(28.*q+t)+.36*sin(53.*q-1.45*t);
          float a=-1.87+2.07*q+.023*fold;
          float r=108.+12.*cos(17.*q-t)+2.4*fold;
          vec3 p=vec3(sin(a)*r,11.2+uv.y*28.+3.5*fold,-cos(a)*r);
          uv0=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }
      `,
      fragmentShader: `
        uniform float clock;
        uniform sampler2D field;
        varying vec2 uv0;
        void main() {
          float y=uv0.y;
          float x=uv0.x+.0012*clock+.011*y;
          vec3 emission=texture2D(field,vec2(x*2.3,clock*.007)).rgb;
          float folded=(.21+.71*emission.r)*(.27+.73*emission.g)*(.59+.41*emission.b);
          float h=smoothstep(0.,.073,y)*(1.-smoothstep(.04,.92,y))*exp(-3.9*y);
          float envelope=smoothstep(.01,.21,uv0.x)*(1.-smoothstep(.77,.977,uv0.x));
          vec3 tint=mix(vec3(.065,.97,.77),vec3(.54,.15,.85),smoothstep(.07,.78,y));
          gl_FragColor=vec4(tint,h*folded*envelope*1.18);
        }
      `
    }));
    veil.name='Polar light curtain';
    veil.frustumCulled=false;
    veil.renderOrder=-3;
    scene.add(veil);
  }

  // The painted deck stays directly at the simulation datum. Panel seams and
  // inlaid lights are evaluated in metres, antialiased by the pixel footprint.
  function launchDeck(scene, uniforms) {
    const hull = new Batch();
    hull.housing(v(),[[-.65,4.96,7.17,.44],[-.12,4.96,7.17,.44],
      [-.05,4.82,7.03,.42],[-.023,4.82,7.03,.42]],0x292d53);
    hull.mesh('Field revetment',scene).receiveShadow=true;
    const face = new T.Mesh(new T.PlaneGeometry(4.8,7),new T.ShaderMaterial({
      uniforms, extensions:{ derivatives:true },
      vertexShader: `
        varying vec3 p;
        void main() {
          p=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D field;
        uniform float clock;
        uniform vec3 drone;
        varying vec3 p;
        float strip(float x, float width, float aa) {
          return 1.-smoothstep(max(0.,width-aa),width+aa,abs(x));
        }
        void main() {
          vec2 point=p.xz, q=abs(point);
          vec2 footprint=fwidth(point);
          float px=clamp(max(footprint.x,footprint.y)*.53,.00045,.043);
          float edge=min(min(2.4-q.x,3.5-q.y),(5.48-q.x-q.y)*.707);
          if (edge<0.) discard;

          vec3 eye=normalize(cameraPosition-p);
          vec3 coat=vec3(.019,.039,.097);
          float streak=texture2D(field,point*vec2(.4,1.4)).r;
          vec2 section=abs(fract(point*vec2(1.,1.25)+.5)-.5);
          float seam=min(.50-section.x,(.50-section.y)*.80);
          float crack=strip(seam,.004,px)*min(1.,.005/px);
          float gloss=pow(1.-clamp(eye.y,0.,1.),2.);
          float pink=pow(max(.0,dot(eye,normalize(vec3(-.32,.35,1.)))),15.);
          coat*=.79+.42*streak+.055*step(.5,fract((floor(point.x+.5)+floor(point.y*1.25+.5))*.5));
          coat+=gloss*(vec3(.058,.088,.182)+vec3(.18,.026,.065)*pink)*(.46+streak);
          coat*=1.-.46*crack;
          // Both the infield and the runway edge have recessed light strips.
          vec3 aqua=vec3(.028,.76,1.);
          float radius=length(point);
          float ring=strip(radius-.917,.007,px)+.52*strip(radius-.975,.004,px);
          ring*=smoothstep(.045,.15,min(q.x,q.y));
          float axisLine=strip(q.x,.004,px)*smoothstep(1.,1.12,radius);
          float middle=strip(q.y,.009,px)*smoothstep(.15,.25,q.x);
          float guide=strip(q.x-1.89,.008,px)*smoothstep(.20,.27,abs(fract(point.y*1.2)-.5));
          coat+=aqua*(.127*ring+.048*axisLine+.17*middle+.24*guide)*min(1.,.023/px);
          float core=strip(edge-.174,.013,px);
          float arc=1.-smoothstep(.09,.14,abs(fract(point.y*.82)-.5));
          float sweep=smoothstep(.70,1.,cos(1.18*point.y+clock*2.31));
          vec3 tint=mix(aqua,vec3(.37,.18,1.),smoothstep(1.3,3.3,q.y));
          coat+=tint*(.78*core+.084*exp(-19.*abs(edge-.174)));
          coat+=aqua*(.41+.57*sweep)*arc*strip(q.x-1.79,.034,px);
          coat+=aqua*.17*sweep*exp(-19.*abs(q.x-1.79));
          coat+=vec3(.23,.06,.012)*exp(-8.*length(vec2(q.x-.44,p.z+2.50)));
          coat*=1.-.58*exp(-11.*length(vec2(q.x-1.03,p.z)));
          coat*=1.-.62*exp(-10.*length(vec2(q.x-.44,p.z+2.5)));
          float r=length(point-drone.xz);
          float shade=exp(-r*r/(.019+.040*drone.y));
          coat*=1.-shade*.85/(1.+drone.y);
          gl_FragColor=vec4(coat,1.);
          #include <encodings_fragment>
        }
      `
    }));
    face.rotation.x=-Math.PI/2;
    face.name='Observation base · launch court';
    scene.add(face);
  }

  // Two scales of fractured ice and excavated impact basins surround the court.
  // Keep a regular grid through the whole flight envelope, then stretch the
  // outer samples to carry the ridgelines well beyond the opposite rim.
  function tundra(scene, noise, shards, map) {
    const count=248, half=count/2, step=.34, side=count+1;
    const vertices=[], colors=[], faces=[];
    const heights = new Float32Array(side*side);
    const craters=[
      [-10,-3.4,3.5],[4.7,-12.5,3.3],[10,3.7,3.7],[1.8,11.7,4.8],
      [-13,11.4,4.3],[-6,-19.4,4.7],[16,-13.1,3.65],[16,18.5,5.4],[-22,-8.7,5.4]
    ];
    const point = i => step*i+Math.sign(i)*.065*(max(0,abs(i)-90)**2);
    const pads=[...dishes,...cabins,...arrays].map(([x,z,scale])=>[x,z,scale*1.56,.13+.44*noise(x*.23,z*.23)]);
    const dark=color(0x0e1438), lit=color(0x525e93), dust=color(0x896eba);
    const cyan=color(0x04dcf0), violet=color(0x9d53fa), tone=color(0x5367aa);
    for (let j=0; j<=count; j++) {
      const z=point(j-half);
      for (let i=0; i<=count; i++) {
        const x=point(i-half), index=j*side+i, radius=hypot(x,z);
        const apron=max(abs(x)-2.50,abs(z)-3.55);
        const gravel=noise(x*1.41,z*1.41);
        const drift=noise(x*.23,z*.23);
        const ridge=1-abs(2*noise(x*.089,z*.089)-1);
        let y=-.32+.48*drift+.15*gravel+(.24+smooth(6,20,radius)*.83)*ridge*ridge;
        y=mix(-.25,y,smooth(0,3,apron));
        let bowl=0;
        if (radius<36) {
          for (const [cx,cz,r] of craters) {
            if (abs(cx-x)>r*1.55 || abs(cz-z)>r*1.55) continue;
            const d=hypot(x-cx,z-cz)/r+.045*(drift+gravel-1);
            const floor=1-smooth(.42,.92,d);
            const rim=smooth(.63,.94,d)*(1-smooth(.94,1.47,d));
            y+=r*(.155*rim-.24*floor);
            bowl+=rim*.55-floor*.46;
          }
        }
        const peak=1-abs(noise(x*.035,z*.035)*2-1);
        for (const [a,b,size,level] of pads) {
          if (abs(x-a)>size+1 || abs(z-b)>size+1) continue;
          y=mix(level,y,smooth(size,size+1,hypot(x-a,z-b)));
        }
        const distant=smooth(27,56,radius);
        const path=smooth(.05,.52,abs(x/(radius+.01)-.16));
        y+=distant*(.45+.5*path)*(.73+peak*peak*4.27+1.32*ridge+drift*1.35);
        heights[index]=y;
        vertices.push(x,y,z);
        tone.copy(dark).lerp(lit,clamp(.52*drift+.18*gravel+.28*ridge+.20*bowl,0,1));
        tone.lerp(dust,smooth(2.25,5.35,y)*.6);
        tone.multiplyScalar(.46+.62*gravel);
        if (radius<31) {
          for (const [a,b,h,warm] of shards) {
            const sq=(a-x)**2+(b-z)**2;
            if (sq>h*h*4) continue;
            tone.lerp(warm?violet:cyan, .72*Math.exp(-2.2*sq/(h*h)));
          }
        }
        colors.push(tone.r,tone.g,tone.b);
        if (i>0 && j>0) faces.push(index-side-1,index-1,index,index-side-1,index,index-side);
      }
    }
    const ground = new T.BufferGeometry();
    ground.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    ground.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    ground.setIndex(faces);
    ground.computeVertexNormals();
    const ice=new T.MeshPhongMaterial({
      vertexColors:true, flatShading:true, shininess:12, specular:0x040414
    });
    // Fine frost follows the shelf, including on the rims of the craters.
    ice.onBeforeCompile = shader => {
      shader.uniforms.frost={value:map};
      shader.vertexShader='varying vec3 rockPoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n rockPoint=position;');
      shader.fragmentShader='varying vec3 rockPoint;\n uniform sampler2D frost;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 coord=rockPoint.xz+rockPoint.y*vec2(.29,.35);
          vec3 frostValue=texture2D(frost,coord*.18).rgb;
          float textureLight=texture2D(frost,coord*.91).r;
          diffuseColor.rgb*=.44+.66*frostValue.r+.13*frostValue.b+.27*textureLight;
          diffuseColor.rgb+=.094*pow(frostValue.b,9.)*frostValue.g;
        `);
    };
    const soil=new T.Mesh(ground,ice);
    soil.receiveShadow=true;
    soil.castShadow=true;
    soil.name='Cratered ice shelf';
    scene.add(soil);
    function height(x,z) {
      const a=clamp(x/step+half,0,count-1), b=clamp(z/step+half,0,count-1);
      const i=floor(a), j=floor(b), u=a-i, w=b-j, index=i+j*side;
      // Interpolate the same two triangles that were sent to the GPU.
      const y=heights[index], diagonal=heights[index+side+1];
      if (u<w) return y*(1-w)+heights[index+side]*(w-u)+diagonal*u;
      return y*(1-u)+heights[index+1]*(u-w)+diagonal*w;
    }
    return height;
  }

  function geology(scene, seed, sites, height, protect) {
    const random = rand(seed+3027), rocks = new Batch(), ice = new Batch();
    const dark = color(0x222944), steel = color(0x5e6284);
    const base = color(0x151135);
    const azure=[0x2675d0,0x1ac1de,0x6cfdf4,0x5b8fff,0x3960c9,0xa4faf6].map(color);
    const lilac=[0x6350d2,0x9d79fe,0xf9b2ff,0xbd5ff7,0x5427a8,0xe4c6ff].map(color);
    const preserve=[...dishes,...cabins,...arrays];
    // Each prism has a fractured shoulder and a pitched crown. Paired
    // highlights follow the facet all the way to its tip when orbiting.
    function grow(x,z,r,h,a,lean,warm) {
      const y=height(x,z)-max(.12,.19*h);
      const facet=warm?lilac:azure, tip=v(x+lean*cos(a),y+h,z+lean*sin(a));
      const root=[],shoulder=[], offset=TAU*random();
      for (let i=0; i<6; i++) {
        const t=i*TAU/6+offset, k=.70+.17*random();
        const dx=r*cos(t), dz=r*sin(t);
        root.push(v(x+dx,min(y,height(x+dx,z+dz)-.045),z+dz));
        shoulder.push(v(x+lean*cos(a)*k+dx*.85,y+h*k,z+lean*sin(a)*k+dz*.85));
      }
      for (let i=0; i<6; i++) {
        const j=(i+1)%6, tint=facet[i], bright=facet[(i+2)%6].clone().lerp(color(0xffffff),.34);
        ice.tri(root[i],shoulder[i],shoulder[j],base,tint,tint);
        ice.tri(root[i],shoulder[j],root[j],base,tint,base);
        ice.tri(shoulder[i],tip,shoulder[j],bright,tint,bright);
      }
      protect(x,z,abs(lean)+r+.14,tip.y+.24);
    }

    function basalt(x,z,r,h) {
      if (preserve.some(([a,b,s])=>hypot(a-x,b-z)<s*1.43+r*1.17)) return;
      const y=height(x,z)-.34*r, n=5+floor(random()*3), offset=TAU*random();
      const lower=[],breaks=[],cap=[], shade=dark.clone().lerp(steel,random());
      const lean=(random()-.5)*r*.37;
      for (let i=0; i<n; i++) {
        const a=i*TAU/n+offset, size=r*(.76+.34*random());
        const u=cos(a)*size, w=sin(a)*size;
        lower.push(v(x+u,min(y-.25*r,height(x+u,z+w)-.12*r-.045),z+w));
        breaks.push(v(x+u*.96,y+h*(.4+.27*random()),z+w*.91));
        cap.push(v(x+lean+u*.62,y+h*(.86+.24*random()),z+w*.62));
      }
      for (let i=0; i<n; i++) {
        const j=(i+1)%n;
        rocks.quad(lower[i],breaks[i],breaks[j],lower[j],shade);
        rocks.quad(breaks[i],cap[i],cap[j],breaks[j],shade);
        rocks.tri(cap[i],v(x+lean,y+h*1.02,z),cap[j],shade);
      }
      protect(x,z,r*1.15+.10,y+h*1.16+.23);
    }

    for (const [x,z,h,warm] of sites) {
      const angle=random()*TAU;
      grow(x,z,h*.163,h,angle,.122*h,warm);
      for (let i=0; i<7; i++) {
        const a=i*TAU/7+angle, rad=h*(.15+.23*random()), d=h*(.25+.47*random());
        grow(x+cos(a)*rad,z+sin(a)*rad,d*.185,d,a,d*(.25+.44*random()),warm);
      }
      for (let i=0; i<10; i++) {
        const a=random()*TAU, size=h*(.045+.083*random());
        basalt(x+cos(a)*.46*h,z+sin(a)*.46*h,size,size*(.66+.44*random()));
      }
    }
    for (let i=0; i<170; i++) {
      const a=random()*TAU, d=5+24*random(), x=cos(a)*d, z=sin(a)*d;
      if (abs(x)<2.8 && z<0) continue;
      if (hypot(x+4.7,z+9.6)<3) continue;
      const size=(.08+.64*random()**3)*smooth(4,10,d)+.06;
      basalt(x,z,size,size*(.64+1.12*random()));
      for (let j=0;j<2;j++) {
        const b=random()*TAU;
        basalt(x+size*cos(b)*1.7,z+size*sin(b)*1.7,.23*size,.31*size);
      }
    }
    const terrain=rocks.mesh('Basalt scree',scene);
    terrain.castShadow=terrain.receiveShadow=true;
    const crystals=ice.mesh('Luminous mineral veins',scene,new T.MeshBasicMaterial({vertexColors:true}));
    crystals.castShadow=true;
  }

  function observatories(scene, height, protect) {
    const base=new Batch(), windows=new Batch(), trackers=[];
    const navy=0x1c2748, alloy=0xb1c2d4, panel=0x404a70, gold=0xffb444;
    const glow = () => new T.MeshBasicMaterial({vertexColors:true});
    function dish(x,z,scale,az) {
      const origin=v(x,height(x,z),z);
      const stand=new Batch(), rim=new Batch();
      const pivot=new T.Group();
      const mount=new T.Group();
      stand.turn(v(),[[-1.7,0],[-1.7,1.36],[.24,1.36],[.29,1.26],[.55,1.26],
        [.73,1.08],[.73,0]],navy,32);
      stand.turn(v(),[[.12,1.37],[.23,1.37]],panel);
      stand.turn(v(),[[.53,1.275],[.61,1.275]],alloy);
      rim.turn(v(),[[.42,1.265],[.466,1.265]],0x68f3ff);
      stand.turn(v(),[[.70,0],[.70,.71],[.84,.67],[1.28,.40],[1.35,.40],[1.35,0]],alloy);
      stand.turn(v(),[[1.28,0],[1.28,.51],[1.43,.51],[1.43,0]],panel);
      for (const s of [-1,1]) {
        stand.beam(v(.27*s,1.40,0),v(.27*s,2.02,0),.16,.135,navy,12);
      }
      // Azimuth mount and the pivot above the pedestal.
      stand.beam(v(-.53,2.02,0),v(.53,2.02,0),.208,.208,alloy,16);
      stand.beam(v(-.54,2.02,0),v(.54,2.02,0),.14,.14,panel,16);
      for (let i=0;i<24;i++) {
        const a=TAU*i/24;
        stand.beam(v(1.265*cos(a),.24,1.265*sin(a)),v(1.265*cos(a),.54,1.265*sin(a)),
          .024,.024,alloy,6);
      }
      const body=stand.mesh('Telescope pedestal',mount);
      body.receiveShadow=body.castShadow=true;
      rim.mesh('Tracking status band',mount,glow());
      mount.position.copy(origin);
      mount.rotation.y=az;
      mount.scale.setScalar(scale);
      scene.add(mount);

      const bowl=new Batch(), light=new Batch();
      bowl.turn(v(),[[-.22,0],[-.22,.34],[-.13,.65],[.012,1.055],[.19,1.44],
        [.249,1.44],[.232,1.36],[.097,1.026],[-.007,.61],[-.063,.26],[-.067,0]],alloy,48);
      bowl.turn(v(),[[.135,1.358],[.20,1.454],[.236,1.454]],panel,48);
      light.turn(v(),[[.237,1.448],[.255,1.448]],0x7bfbff,48);
      const rails=[[.15,-.06],[.26,-.059],[.61,-.003],[1.026,.101],[1.36,.236],[1.42,.25]];
      for (let i=0; i<16; i++) {
        const a=TAU*i/16, u=cos(a), w=sin(a);
        bowl.beam(v(.31*u,-.22,.31*w),v(1.40*u,.151,1.40*w),.044,.017,panel,6);
        for (let k=1; k<rails.length; k++) {
          const [r1,h1]=rails[k-1], [r2,h2]=rails[k];
          bowl.beam(v(r1*u,h1,r1*w),v(r2*u,h2,r2*w),.006,.006,0x8792bb,5);
        }
        if (i%4===0) bowl.beam(v(1.18*u,.13,1.18*w),v(0,1.08,0),.026,.018,navy,8);
      }
      bowl.turn(v(),[[-.065,0],[-.065,.15],[.047,.15],[.047,0]],navy,16);
      bowl.turn(v(),[[.95,0],[.95,.144],[1.12,.129],[1.18,.08],[1.24,.077],[1.24,0]],gold,16);
      light.turn(v(),[[1.04,.15],[1.083,.15]],0xffeb88,16);
      light.turn(v(),[[1.24,0],[1.24,.058],[1.41,.038],[1.42,0]],0xff4938,10);
      bowl.turn(v(),[[-.69,0],[-.69,.151],[-.21,.263],[-.21,0]],navy,16);
      const reflector=bowl.mesh('Parabolic antenna',pivot);
      reflector.receiveShadow=true;
      const receiver=light.mesh('Receiver',pivot,glow());
      reflector.position.y=receiver.position.y=.51;
      pivot.position.y=2.02;
      mount.add(pivot);
      trackers.push(pivot);
      protect(x,z,1.73*scale,origin.y+3.68*scale+.20);
    }

    function habitat(x,z,h) {
      const y=height(x,z), center=v(x,y,z);
      const at=(u,k,w)=>v(x+u*h,y+k*h,z+w*h);
      const box=(group,u,k,w,b,d,c,tint)=>{
        group.add(new T.BoxGeometry(b*h,d*h,c*h),tint,at(u,k,w));
      };
      base.housing(center,[[-1.60,2.4*h,1.53*h,.24*h],[.61*h,2.4*h,1.53*h,.24*h],
        [.82*h,2.14*h,1.29*h,.19*h]],panel);
      box(base,0,.79,0,1.94,.128,1.17,alloy);
      for (let i=-3;i<=3;i++) {
        const dx=i*.245;
        box(base,dx,.45,0,.21,.242,1.549,navy);
        box(windows,dx,.45,0,.15,.091,1.552,i%3 ? 0xffba63 : 0x8bedff);
      }
      for (const sign of [-1,1]) {
        box(base,sign*1.026,.274,0,.18,.864,1.386,alloy);
        box(base,sign*.56,.94,0,.57,.201,.64,navy);
        for (let i=-1;i<2;i++) box(base,sign*.56,1.059,i*.15,.49,.036,.061,panel);
      }
      base.beam(at(-.96,.705,-.34),at(-.96,1.62,-.34),h*.034,h*.019,navy,9);
      windows.beam(at(-.96,1.59,-.34),at(-.96,1.70,-.34),h*.032,h*.032,0xff4c2b,7);
      protect(x,z,1.50*h+.12,y+1.72*h+.20);
    }
    function panels(x,z) {
      const y=height(x,z), hub=v(x,y+1.08,z);
      base.turn(v(x,y,z),[[-.66,0],[-.66,.75],[.10,.75],[.22,.62],[.22,0]],navy,16);
      base.beam(v(x,y+.22,z),hub,.116,.084,alloy,10);
      base.add(new T.CylinderGeometry(.13,.13,.26,12).rotateX(Math.PI/2),panel,hub);
      const normal=v(-.69,.68,.20).normalize();
      const align=new T.Quaternion().setFromUnitVectors(I.Y,normal);
      function cell(a,b,h,w,d,tint) {
        const center=v(a,h,b).applyQuaternion(align).add(hub);
        base.add(new T.BoxGeometry(w,.042,d),tint,center,align);
      }
      cell(0,0,.073,1.51,2.61,alloy);
      for (let i=-2;i<=2;i++) {
        for (let j=-4;j<=4;j++) {
          cell(i*.287,j*.28,.109,.269,.265,(i+j)%2 ? 0x2b438f : 0x1a2f72);
        }
      }
      protect(x,z,1.64,hub.y+1.35);
    }
    for (const group of dishes) dish(...group);
    for (const group of cabins) habitat(...group);
    for (const [x,z] of arrays) panels(x,z);
    const labs=base.mesh('Survey habitats',scene);
    labs.receiveShadow=labs.castShadow=true;
    windows.mesh('Laboratory windows',scene,glow());
    return t=>trackers.forEach((pivot,i)=>{pivot.rotation.x=.89+.15*sin(.22*t+i*1.7);});
  }

  I.worlds.stars = function ({scene,renderer,sun,key,fill,seed}) {
    const {noise,map}=fields(seed);
    sun.set(-.762,.578,.32).normalize();
    key.position.copy(sun).multiplyScalar(45);
    key.color.setHex(0xffebef);
    key.intensity=1.24;
    fill.color.setHex(0xbacaff);
    fill.groundColor.setHex(0x86608d);
    fill.intensity=.77;
    scene.fog=new T.FogExp2(0x553b96,.017);

    const uniforms={
      clock:{value:0}, resolution:{value:800},
      axis:{value:axis}, center:{value:planet}, radius:{value:planetRadius},
      moon:{value:moon}, moonRadius:{value:moonRadius},
      pole:{value:pole}, sun:{value:sun}, field:{value:map}, drone:{value:v()}
    };
    // Bucket each obstacle's gradual lift envelope. On a phone the 90 Hz
    // simulation only checks nearby rocks instead of traversing every shard.
    const side=16, cells=Array.from({length:side*side},()=>[]);
    const cell=n=>clamp(floor(n/4)+side/2,0,side-1);
    function protect(x,z,r,y) {
      const distance=r+max(0,y-.14)/1.41, limit=[x,z,r,y];
      for (let j=cell(z-distance); j<=cell(z+distance); j++) {
        for (let i=cell(x-distance); i<=cell(x+distance); i++) cells[i+j*side].push(limit);
      }
    }
    const sites=[
      [4.12,-7.8,2.08,false],[5.37,-6.44,.79,true],[3.01,-6.31,.63,false],
      [-3.92,-4.05,.85,true],[-5.02,-3.67,.54,false],[7.7,-16.8,1.34,true],
      [14,-6.77,3.81,false],[-13.6,1.67,2.99,true],[-19,-12,3.4,false],
      [-4.82,8.87,2.67,false],[4.99,5.3,1.28,true],[1.6,18.71,3.08,true],
      [18.22,8.06,2.18,false],[-14.89,18.51,3.05,false],[22,-12,1.99,true]
    ];
    const {sky,stars}=universe(scene,uniforms,seed);
    polarLights(scene,uniforms);
    cometTrails(scene,uniforms);
    const height=tundra(scene,noise,sites,map);
    geology(scene,seed,sites,height,protect);
    const survey=observatories(scene,height,protect);
    launchDeck(scene,uniforms);
    function clearance(x,z) {
      let floor=max(.14,height(x,z)+.36);
      for (const [a,b,r,top] of cells[cell(x)+cell(z)*side]) {
        if (top<=floor) continue;
        floor=max(floor,top-max(0,hypot(x-a,z-b)-r)*1.41);
      }
      return floor;
    }
    return {
      sky, clearance,
      resize(high) {
        uniforms.resolution.value=renderer.domElement.height;
        const total=stars.attributes.position.count;
        const begin=high ? 0 : max(0,total-6900);
        stars.setDrawRange(begin,total-begin);
      },
      update(t) { uniforms.clock.value=t; survey(t); },
      draw(t,camera,drone) { uniforms.drone.value.copy(drone.position); }
    };
  };
})(Island, THREE);
