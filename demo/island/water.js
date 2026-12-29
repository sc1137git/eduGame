/* Air-side, finite lagoon. Analytic gravity waves, derived slopes and depth-tinted
   transmission. All directions and the seabed are in world space, in metres. */
(function (I, T) {
  'use strict';
  const { TAU, rand, clamp, smooth, v } = I;

  function texture(data, width, height, wrap = false) {
    const map = new T.DataTexture(data, width, height);
    map.wrapS = T.RepeatWrapping;
    if (wrap) map.wrapT = T.RepeatWrapping;
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearMipMapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  }

  // A continuous band of far cumulus, in azimuth/elevation. Store thickness
  // and top light once. Fine edge erosion is sampled in the sky shader.
  function cloudBank(random) {
    const W = 2048, H = 256;
    const field = new Uint8Array(W * H * 4);
    function puff(x, y, w, h) {
      for (let j = Math.max(0, Math.floor(y - h)); j <= Math.min(H - 1, y + h); j++) {
        for (let i = Math.floor(x - w); i < x + w; i++) {
          const dx = (i - x) / w, dy = (j - y) / h;
          const f = 1 - dx * dx - dy * dy;
          if (f <= 0) continue;
          const k = ((i + W) % W + j * W) * 4;
          const mass = Math.min(255, Math.sqrt(f) * h * 15);
          const light = clamp((0.54 + dy * 0.37 - dx * 0.17) * 246 + j * 0.57, 0, 255);
          field[k] = Math.max(field[k], mass);
          field[k + 1] = (field[k + 1] * 0.33 + light * 0.67);
        }
      }
    }
    for (let i = 0; i < 29; i++) {
      const x = i / 29 * W + random() * 33, y = 8 + random() * 25;
      const size = 5 + 26 * random();
      puff(x, y, size * 2, size * 0.32);
      for (let j = 0; j < 16; j++) {
        const offset = random() * 2 - 1;
        const r = size * (0.35 + 0.56 * random()) * (1.12 - Math.abs(offset) * 0.58);
        puff(x + size * 1.8 * offset, y + 0.56 * r, r * 1.29, r);
      }
    }
    const clouds = texture(field, W, H);
    clouds.minFilter = T.LinearFilter; // avoid the derivative discontinuity at ±π
    clouds.generateMipmaps = false;
    return clouds;
  }

  const skySource = `
    uniform vec3 sun;
    uniform float time;
    uniform sampler2D grain;
    uniform sampler2D clouds;
    vec3 skyColor(vec3 ray) {
      float h = max(0., ray.y);
      float glow = max(0., dot(ray, sun));
      vec3 horizon = vec3(.86,.952,.997);
      vec3 zenith = mix(vec3(.028,.53,.88), vec3(.055,.25,.635), smoothstep(.26,.93,h));
      vec3 col = mix(horizon,zenith, 1.-exp(-6.4*h));
      #ifdef RIVER
        col = mix(vec3(.99,.928,.79),vec3(.17,.596,.827),1.-exp(-7.5*h));
        col += vec3(1.,.797,.403)*.28*pow(glow,14.);
      #endif
      return col + vec3(1.,.84,.56) * (.16*pow(glow,6.) + .38*pow(glow,110.));
    }
    vec3 cloudSky(vec3 ray) {
      vec3 sky = skyColor(ray);
      vec2 p = vec2(atan(ray.x, -ray.z), asin(clamp(ray.y,-1.,1.))) / 6.283185;
      p.x += time * .00021;
      #ifdef RIVER
        p.y *= .67;
        p.x += .14;
      #endif
      vec2 uv = p * vec2(1.,8.);
      vec2 v = texture2D(grain, p*2.).xy - .5;
      v += .55*(texture2D(grain, p*4.).zw - .5);
      v += .28*(texture2D(grain, p*8.).yx - .5);
      vec2 c = texture2D(clouds,uv + v*vec2(.005,.029)).rg;
      #ifdef RIVER
        c = max(c, texture2D(clouds,uv * vec2(1.,1.23) + vec2(.291,0.) + v*vec2(.006,.024)).rg*.79);
      #endif
      float cover = smoothstep(.04,.44,c.r+.16*v.y)*smoothstep(-.016,.06,ray.y);
      vec3 white = mix(vec3(.73,.849,.942),vec3(1.,.997,.972),smoothstep(.18,.75,c.g+.09*v.x));
      return mix(sky,white,cover*.97);
    }
  `;

  // All resolved bands are evaluated once at the vertices. Slower than the
  // wind ripples, with the deep-water dispersion relation omega² = gk.
  const bands = [
    // X, Z, wavelength, amplitude, phase
    [.6,.8,2.8,.03,1.2], [-.28,.96,1.42,.018,2.7],
    [.936,-.352,.78,.009,.3], [-.8,.6,.52,.006,.6]
  ];
  const bandSource = bands.map(([x,z,w,a,p]) =>
    'band(p,vec2(' + x + ',' + z + '),' + w + ',' + a + ',' + p + ')').join(' + ');
  I.waveHeight = function (x,z,t) {
    let height = 0;
    for (const [dx,dz,w,a,phase] of bands) {
      const k = TAU / w;
      height += a * Math.sin(k * (dx*x + dz*z) - Math.sqrt(9.81*k)*t + phase);
    }
    return height;
  };
  const waves = `
    uniform float time;
    uniform float waveScale;
    vec3 band(vec2 p, vec2 d, float lengthM, float amplitude, float phase) {
      float k = 6.283185 / lengthM;
      float a = dot(d,p)*k - sqrt(9.81*k)*time + phase;
      return amplitude * vec3(sin(a), d*k*cos(a));
    }
    void main(){
      vec2 p = position.xz;
      vec3 wave = ${bandSource};
      float resolved = waveScale * (1. - smoothstep(6.,15.,length(p)));
      surface = vec3(p.x,wave.x*resolved,p.y);
      slopes = wave.yz*resolved;
      gl_Position = projectionMatrix * viewMatrix * vec4(surface,1.);
    }
  `;

  const surfaceShader = skySource + `
    uniform sampler2D bed;
    uniform sampler2D reflection;
    uniform mat4 mirrorMatrix;
    uniform bool detailed;
    uniform vec3 craft;
    uniform int debugView;
    uniform float footprint;
    #ifdef RIVER
      uniform vec2 boats[2];
    #endif
    // Ripples fade to their mean when the pixel spans a significant wave fraction.
    vec2 ripplePhase(vec2 p, vec2 d, float lengthM, float slope, float pixel, float offset) {
      float k = 6.283185 / lengthM;
      float phase = dot(d,p)*k - sqrt(9.81*k)*time + offset;
      return d * slope * cos(phase) * (1. - smoothstep(.14,.55,pixel/lengthM));
    }
    vec2 ripple(vec2 p, vec2 d, float lengthM, float slope, float pixel) {
      return ripplePhase(p,d,lengthM,slope,pixel,0.);
    }
    void main() {
      vec2 p = surface.xz;
      vec3 ray = surface - cameraPosition;
      float dist = length(ray);
      vec3 eye = -ray / dist;
      float pixel = dist * footprint / max(.05,eye.y);
      float nearby = 1.-smoothstep(23.,31.,max(abs(p.x),abs(p.y)));
      vec3 ground = texture2D(bed,(p + .0625)/64. + .5).rgb;
      float depth = mix(5., (128. - ground.r * 255.) / 40. + surface.y, nearby);
      vec2 random = texture2D(grain,p*.022 + vec2(.0012,.0004)*time).gb - .5;
      vec2 m = p + random*.13;
      vec2 gradient = slopes;
      // Outside the fine central mesh, resolve waves analytically per fragment
      // so grazing views don't magnify coarse triangles into horizon streaks.
      float outer = smoothstep(6.,15.,length(p)) * (1.-smoothstep(.06,.49,pixel));
      // On the open sea, a slowly varying current refracts the wave fronts.
      // Keep phase displacement outside the court to match the floating markers.
      vec2 eddy = texture2D(grain,p*.00127 + vec2(.00019,-.00029)*time).xy-.5;
      vec2 flow = vec2(sin(.44*p.y+.19*p.x+time*.29),cos(.49*p.x-.37*p.y-time*.31));
      vec4 chop = texture2D(grain,p*vec2(.0063,.0114) - time*vec2(.0011,.0013))-.5;
      vec2 seaP = p + smoothstep(7.,18.,length(p))*(.56*flow+1.95*eddy+0.46*chop.zw);
      gradient += outer * 0.22*chop.xy;
      gradient += outer * (${bands.map(([x,z,w,a,p]) =>
        'ripplePhase(seaP,vec2(' + x + ',' + z + '),' + w + ',' + TAU*a/w + ',pixel,' + p + ')').join(' + ')});
      gradient += ripple(m, vec2(-.8,.6), .245, .078,pixel);
      gradient += ripple(m, vec2(.38,.925), .165, .075,pixel);
      if (detailed) {
        gradient += ripple(m, vec2(.96,.28), .102, .065,pixel);
        gradient += ripple(m, vec2(.6,.8), .063,.052,pixel);
        gradient += ripple(m, vec2(-.48,.877), .047,.033,pixel);
      }

      #ifdef RIVER
        // Sheltered water carries finer, lower ripples and expanding boat wakes.
        gradient *= .255;
        for (int i = 0; i < 2; i++) {
          vec2 wake = p - boats[i];
          float d = length(wake);
          gradient += .066 * wake / max(d,.001) * sin(31.*d-4.8*time)
            * smoothstep(.32,.6,d)*(1.-smoothstep(.62,1.63,d))*(1.-smoothstep(.025,.102,pixel));
        }
      #endif

      // Prop wash and shadow use the real craft position.
      vec2 wash = p - craft.xz;
      float radius = length(wash);
      float wind = (1.-smoothstep(.06,.72,craft.y)) * (1.-smoothstep(.15,.56,radius));
      gradient += wash / max(.012, radius) * wind * cos(65.*radius-16.*time)*.17;
      vec3 N = normalize(vec3(-gradient.x,1.,-gradient.y));
      float nv = clamp(dot(eye,N),.01,1.);
      float fre = .0204 + .9796*pow(1.-nv,5.);
      fre = mix(fre, .43, smoothstep(.08,.69,pixel));
      vec3 R = reflect(-eye,N);
      R.y = abs(R.y);
      vec3 reflected = skyColor(R);
      #ifdef RIVER
        reflected = mix(vec3(.13,.355,.29), reflected, smoothstep(.045,.27,R.y));
        fre = .115 + .885 * fre;
      #endif
      if (detailed) {
        vec4 ref = mirrorMatrix * vec4(surface,1.);
        vec2 uv = .5 + .5*ref.xy/ref.w + gradient * vec2(.068,.165) * min(1.,dist*.55);
        vec2 edge = min(uv,1.-uv);
        float valid = smoothstep(.0,.045,min(edge.x,edge.y)) * (1.-smoothstep(12.,32.,dist));
        reflected = mix(reflected,texture2D(reflection,uv).rgb,valid);
      }
      vec3 bent = refract(-eye,N,1./1.333);
      float path = max(.0,depth) / max(.35,-bent.y);
      vec2 uv = p + bent.xz * path;
      vec3 sand = texture2D(bed,(uv + .0625)/64.+.5).rgb;
      // Warm reef shallows, then wavelength-dependent loss into deep blue.
      float reef = (sand.g-.48)*.37 + (sand.b-.5)*.4;
      vec3 bottom = mix(vec3(.49,.92,.88),vec3(.985,.945,.702),1.-smoothstep(.02,.67,depth));
      bottom *= 1. + reef*1.16;
      vec3 trans = exp(-vec3(2.07,.49,.38)*path);
      vec3 body = mix(vec3(.009,.212,.451),vec3(.0,.786,.694), exp(-.37*path));
      vec3 transmitted = mix(body,bottom,trans);
      #ifdef RIVER
        // Silt attenuates red and blue faster than green in the Xindian River.
        trans = exp(-vec3(2.9,1.54,1.96)*path);
        body = mix(vec3(.027,.296,.296),vec3(.084,.64,.48),exp(-.26*path));
        transmitted = mix(body,vec3(.52,.69,.46)*(1.+reef*.32),trans);
      #endif
      transmitted *= .96 + .48*dot(gradient, sun.xz);
      transmitted += smoothstep(.12,.46,length(gradient)) * vec3(.09,.14,.135);
      // Approximate illuminated folds on the bed by compressing two crossed
      // refracted wave fronts, fading to the mean beyond pixel resolution.
      if (detailed) {
        vec2 ca = uv + .22 * path * sun.xz;
        ca += sin(ca.yx*14. + time*1.3)*.034;
        vec2 curvature = cos(vec2(15.2,17.6)*ca - vec2(1.7,1.32)*time);
        float jac = abs((1.+.86*curvature.x)*(1.+.86*curvature.y));
        float focused = .066/(jac+.12)-.086;
        transmitted += vec3(.36,.43,.46) * focused * trans.g
                    * (1.-smoothstep(.01,.065,pixel)) * smoothstep(.35,.95,depth);
      }
      float glint = max(0.,dot(N,normalize(eye+sun)));
      float gloss = mix(680.,94.,smoothstep(.008,.28,pixel));
      float sparkle = pow(glint,gloss)*min(1.,gloss*.0036) * (1.-smoothstep(.025,.19,pixel));
      vec3 result = mix(transmitted,reflected,fre);
      #ifdef RIVER
        for (int i = 0; i < 2; i++) {
          vec2 off = (p - boats[i]) * vec2(1.13,1.95);
          result *= 1. - .46*(1.-smoothstep(.19,.88,dot(off,off)));
        }
        result += vec3(.74,.93,1.) * .18 * smoothstep(.038,.085,gradient.y)
          * (1.-smoothstep(.016,.056,pixel));
      #endif
      result += vec3(1.,.945,.75)*sparkle*1.17;
      result *= 1.-.31*exp(-34.*dot(wash+sun.xz*craft.y/sun.y,wash+sun.xz*craft.y/sun.y))*(1.-smoothstep(.27,2.,craft.y));
      float swell = surface.y * 18. + .4 * random.x;
      float fringe = max(.0,depth) * 29. + swell;
      float foam = (1.-smoothstep(.018,.105,depth+.047*random.y))*.95;
      foam += smoothstep(.81,.995,sin(fringe + 1.6*random.x))*(1.-smoothstep(.05,.29,depth))*.48;
      foam += smoothstep(.55,.9,swell) * (1.-smoothstep(.3,1.24,depth))*.32;
      #ifdef RIVER
        foam *= .08;
      #endif
      result = mix(result,vec3(.97,1.,.985),min(.95,foam));
      result = mix(result, skyColor(-eye), 1.-exp(-.000093*dist*dist));
      if(debugView==1) result = N*.5+.5;
      if(debugView==2) result = vec3(fre);
      if(debugView==3) result = reflected;
      if(debugView==4) result = transmitted;
      if(debugView==5) result = vec3(depth*.33);
      if(debugView==6) result = vec3(foam);
      if(debugView==7) result = vec3(sparkle);
      if(debugView==8) result = vec3(.5+surface.y*9.);
      gl_FragColor = vec4(result,1.);
    }
  `;

  // World-anchored grid. Dense across the court, then progressively larger
  // cells under the distant ranges; the last ring extends beyond the camera.
  function seaGrid(river) {
    const axis = [];
    const inner = river ? 24 : 40;
    for (let k = -(inner + 32); k <= inner + 32; k++) {
      const i = Math.abs(k);
      const a = i <= inner ? 6 * i / inner : 6 + .17 * (Math.pow(1.204, i - inner) - 1) / .204;
      axis.push(Math.sign(k) * a);
    }
    const points = [], index = [], n = axis.length;
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      points.push(axis[ix], 0, axis[iz]);
      if (ix && iz) {
        const i = iz * n + ix;
        index.push(i - n - 1, i - 1, i, i - n - 1, i, i - n);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geometry.setIndex(index);
    return geometry;
  }

  I.makeLagoon = function (scene, renderer, sun, bed, seed, river = null) {
    const random = rand(seed);
    const grain = texture(Uint8Array.from({ length: 256 * 256 * 4 }, () => random() * 255), 256, 256, true);
    const mirror = new T.PerspectiveCamera();
    const target = new T.WebGLRenderTarget(1, 1, { minFilter: T.LinearFilter });
    // Mirror contains display-encoded sky and objects, as in the main pass.
    target.texture.encoding = T.sRGBEncoding;
    const defines = river ? { RIVER: 1 } : {};
    const uniforms = {
      waveScale: { value: river?.waveScale ?? 1 }, boats: { value: river?.boats },
      time: { value: 0 }, sun: { value: sun }, grain: { value: grain }, clouds: { value: cloudBank(random) },
      reflection: { value: target.texture }, mirrorMatrix: { value: new T.Matrix4() },
      bed: { value: bed }, detailed: { value: true }, craft: { value: v() },
      footprint: { value: 0.001 }, debugView: { value: 0 }
    };
    const sky = new T.Mesh(new T.SphereGeometry(200, 28, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms, defines,
      vertexShader: `varying vec3 sight;
        void main() {
          sight = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
          gl_Position.z = gl_Position.w;
        }`,
      fragmentShader: skySource + `
        varying vec3 sight;
        void main() {
          vec3 ray = normalize(sight);
          vec3 col = cloudSky(ray);
          col += vec3(1.,.99,.96)*smoothstep(.999974,.999993,dot(ray,sun));
          gl_FragColor = vec4(col,1.);
        }`
    }));
    sky.name = 'Cumulus sky';
    sky.frustumCulled = false;
    sky.renderOrder = 4;
    const data = 'varying vec3 surface; varying vec2 slopes;\n';
    const water = new T.Mesh(seaGrid(river), new T.ShaderMaterial({
      uniforms, defines, vertexShader: data + waves, fragmentShader: data + surfaceShader
    }));
    water.name = river ? 'Xindian River' : 'Lagoon';
    water.renderOrder = 2;
    scene.add(water, sky);

    const direction = v();
    const clip = [new T.Plane(I.Y, 0)];
    function draw(time, camera, drone) {
      uniforms.time.value = time;
      uniforms.craft.value.copy(drone.position);
      const tan = Math.tan(camera.fov * Math.PI / 360);
      uniforms.footprint.value = 2 * tan / renderer.domElement.height;
      if (uniforms.detailed.value) {
        // A separate mirrored frustum (18% overscan) never samples the main image.
        mirror.fov = Math.atan(tan * 1.18) * 360 / Math.PI;
        mirror.aspect = camera.aspect;
        mirror.near = camera.near;
        mirror.far = camera.far;
        mirror.position.copy(camera.position);
        mirror.position.y *= -1;
        mirror.up.set(0, -1, 0);
        camera.getWorldDirection(direction);
        direction.y *= -1;
        mirror.lookAt(direction.add(mirror.position));
        mirror.updateMatrixWorld();
        mirror.updateProjectionMatrix();
        uniforms.mirrorMatrix.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
        const previous = renderer.clippingPlanes;
        water.visible = false;
        renderer.clippingPlanes = clip;
        renderer.setRenderTarget(target);
        renderer.render(scene, mirror);
        renderer.setRenderTarget(null);
        renderer.clippingPlanes = previous;
        water.visible = true;
      }
    }
    function resize(high) {
      uniforms.detailed.value = high;
      const canvas = renderer.domElement;
      const ratio = Math.min(.48, 800 / canvas.width);
      target.setSize(high ? Math.ceil(canvas.width * ratio) : 1, high ? Math.ceil(canvas.height * ratio) : 1);
    }
    return { draw, resize, uniforms, sky, water, dispose() { target.dispose(); } };
  };
})(Island, THREE);
