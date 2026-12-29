/* Four-motor racer, scoring gate, moving defenders and floating lane markers. */
(function (I, T) {
  'use strict';
  const { TAU, Batch, GATE, v, color } = I;
  const carbon = 0x172534, rubber = 0x0b1322, alloy = 0x82939a;
  const enamel = 0xf6faf1, amber = 0xffbc11, red = 0xff3714;
  const unlit = () => new T.MeshBasicMaterial({ vertexColors: true });
  function glossy() {
    const material = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x343038, shininess: 46 });
    // Clear coat picks up the cool sky even on the shaded face of a curved buoy.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <tonemapping_fragment>', `
        vec3 eye = normalize(vViewPosition);
        vec3 sky = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        float edge = pow(1. - clamp(dot(eye,normal),0.,1.), 3.);
        gl_FragColor.rgb *= .78+.22*smoothstep(-.92,.3,sky.y);
        gl_FragColor.rgb += vec3(.63,.86,1.)*(.03 + .22*edge)*smoothstep(.0,.86,sky.y);
        #include <tonemapping_fragment>
      `);
    };
    return material;
  }

  function group(parent, name, x = 0, y = 0, z = 0) {
    const obj = new T.Group();
    obj.name = name;
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }

  function makePropeller() {
    const prop = new T.Group(), blade = new Batch();
    for (let i = 0; i < 2; i++) {
      const angle = i * Math.PI;
      const section = (r, h, width, sweep) => [
        v(sweep - width, h + width * 0.28, r).applyAxisAngle(I.Y, angle),
        v(sweep + width, h - width * 0.28, r).applyAxisAngle(I.Y, angle)
      ];
      const profiles = [
        section(0.004, 0, 0.003, 0), section(0.029, 0.001, 0.007, 0.002),
        section(0.060, 0.002, 0.005, -0.004), section(0.068, 0.002, 0.0035, -0.007),
        section(0.072, 0.002, 0.0018, -0.009)
      ];
      for (let j = 1; j < profiles.length; j++) {
        const [a, b] = profiles[j - 1], [c, d] = profiles[j];
        blade.quad(a, c, d, b, color(j === 3 ? amber : rubber));
      }
    }
    const material = new T.MeshPhongMaterial({ side: T.DoubleSide, vertexColors: true, transparent: true });
    blade.mesh('Airfoils', prop, material);
    const smear = new T.Mesh(new T.RingGeometry(0.009, 0.071, 48), new T.MeshBasicMaterial({
      side: T.DoubleSide, color: 0x172b36, transparent: true, depthWrite: false
    }));
    smear.rotation.x = -Math.PI / 2;
    prop.add(smear);
    return prop;
  }

  function makeDrone(scene) {
    const root = group(scene, 'Racer');
    const shell = new Batch(), lamps = new Batch(), battery = new Batch();
    const prop = makePropeller(), blades = [];
    shell.housing(v(), [
      [-0.033,0.058,0.132,0.011], [-0.019,0.089,0.16,0.016], [0.011,0.098,0.169,0.015],
      [0.019,0.087,0.161,0.012]
    ], carbon);
    shell.housing(v(), [
      [0.013,0.095,0.167,0.015], [0.023,0.095,0.167,0.017], [0.036,0.074,0.149,0.013,-0.005],
      [0.038,0.064,0.132,0.011,-0.006]
    ], enamel);
    // Battery pack, hatch and recessed charge indicator
    battery.housing(v(0,0.038,0.004), [[0,0.059,0.101,0.008],[0.005,0.05,0.096,0.007]], rubber);
    battery.housing(v(0,0.043,0.004), [[0,0.045,0.09,0.005],[0.002,0.039,0.083,0.005]], 0x364855);
    for (let j = 0; j < 4; j++) {
      battery.add(new T.BoxGeometry(.004, .001, .009), 0x68ffe1, v((j - 1.5) * .0065,.0451,.028));
    }
    shell.housing(v(0,0.003,0.084), [[-.011,.064,.012,.004],[.009,.064,.012,.004]], rubber);
    lamps.add(new T.BoxGeometry(.052,.008,.002), 0xff251b, v(0,.002,.0902));
    lamps.add(new T.BoxGeometry(.055,.011,.003), 0x21b4ff, v(0,.003,-.084));
    for (let j = -3; j <= 3; j++) {
      shell.add(new T.BoxGeometry(.003, .011, .005), alloy, v(j*.0065,-.015,.080));
    }

    for (const side of [-1, 1]) {
      // Retracted skids protect the camera and define the lower silhouette.
      for (const end of [-1, 1]) {
        shell.beam(v(side*.029,-.019,end*.05), v(side*.044,-.052,end*.057), .006,.004,carbon);
        const x = .106 * side, z = .091 * end;
        const arm = v(x * .608,0,z * .608);
        const yaw = Math.atan2(x,z);
        shell.housing(arm, [
          [-.01,.022,.119,.005],[-.004,.033,.119,.006],[.007,.033,.116,.005],[.012,.024,.115,.005]
        ], rubber, yaw);
        shell.housing(arm, [[.011,.026,.098,.004],[.016,.018,.092,.004]], enamel, yaw);
        shell.housing(v(.776*x,0,.776*z), [[.014,.024,.014,.003],[.0167,.022,.014,.003]], amber, yaw);
        const axis = v(x,0,z);
        shell.turn(axis, [[-.021,0],[-.021,.014],[-.014,.021],[.012,.021],[.015,.018],[.015,0]], carbon);
        shell.turn(axis, [[.015,0],[.015,.016],[.018,.018],[.029,.018],[.032,.014],[.032,0]], alloy);
        shell.turn(axis, [[.02,.0181],[.026,.0181]], rubber);
        shell.turn(axis, [[.032,.01],[.038,.008],[.04,.004],[.04,0]], carbon);
        lamps.turn(axis, [[-.012,.0213],[-.004,.0213]], end > 0 ? 0xff2015 : 0x00b5ff);
        const spin = prop.clone();
        spin.name = 'Propeller';
        spin.position.set(x,.035,z);
        root.add(spin);
        blades.push({ spin, direction: side * end });
      }
      shell.beam(v(side*.044,-.052,-.069), v(side*.044,-.052,.069),.0046,.0046,rubber);
    }
    shell.mesh('Airframe', root, glossy());
    lamps.mesh('Navigation lights', root, unlit());
    const pack = battery.mesh('Battery', root, glossy());
    function animate(time, running, fitted, charged) {
      pack.visible = charged;
      const speed = running ? 39 : 0;
      prop.children[0].material.opacity = running ? .76 : 1;
      prop.children[1].material.opacity = running ? .31 : 0;
      for (const { spin, direction } of blades) {
        spin.visible = fitted;
        spin.rotation.y = direction * (0.85 + speed * time);
      }
    }
    return { root, animate };
  }

  function makeGate(scene, grounded) {
    const frame = group(scene, 'Goal', 0, GATE.height, GATE.z);
    const shell = new Batch(), supports = new Batch();
    // The physical inside of the ring matches the scoring aperture.
    const tube = .056, radius = GATE.radius + tube;
    for (let i = 0; i < 4; i++) {
      const start = (i * 0.5 + 0.25) * Math.PI - .175;
      let offset = start;
      for (const [arc, tint, steps] of [[.04,0xfea119,3],[.27,enamel,10],[.04,0xfea119,3],[Math.PI/2-.35,red,38]]) {
        shell.add(new T.TorusGeometry(radius, tube, 18, steps, arc).rotateZ(offset), tint);
        offset += arc;
      }
    }
    const rim = shell.mesh('Signal ring', frame, glossy());
    const lamp = new T.Mesh(new T.TorusGeometry(radius - .039, .006, 8, 100),
      new T.MeshBasicMaterial({ color: color(0xfff5b0) }));
    lamp.position.z = .044;
    frame.add(lamp);
    for (const sign of [-1,1]) {
      const x = sign * .44;
      supports.beam(v(.335 * sign,.515,GATE.z), v(.237 * sign,.874,GATE.z), .027,.026,carbon);
      supports.beam(v(.446 * sign,.102,GATE.z), v(.3274 * sign,.54,GATE.z), .035,.032,enamel);
      supports.turn(v(x,0,GATE.z), [
        [-.11,0],[-.11,.091],[-.008,.16],[.076,.154],[.116,.126],[.124,.077],[.124,0]
      ], red);
      supports.turn(v(x,0,GATE.z), [[.038,.159],[.074,.157]], enamel);
    }
    const legs = supports.mesh('Goal pontoons',scene,glossy());
    legs.castShadow = rim.castShadow = grounded;
    const pulse = new T.Mesh(new T.RingGeometry(.457,.472,80),
      new T.MeshBasicMaterial({ transparent:true, depthWrite:false, side:T.DoubleSide, color:0xffeb62 }));
    frame.add(pulse);
    // In chase view the camera follows through the narrow opening a fraction
    // after the drone. Fade the rim if the lens itself would cross the tube.
    function occlusion(camera, drone) {
      const eye = camera.position, subject = drone.position;
      const diff = subject.z - eye.z;
      const u = Math.abs(diff) < .001 ? 0 : I.clamp((GATE.z - eye.z) / diff, 0, 1);
      const x = I.mix(eye.x, subject.x, u), y = I.mix(eye.y, subject.y, u);
      const dz = Math.abs(I.mix(eye.z, subject.z, u) - GATE.z);
      const gap = Math.abs(Math.hypot(x, y - GATE.height) - radius);
      const legGap = Math.abs(Math.abs(x) - (.475 - .27 * y));
      const proximity = Math.hypot(dz, Math.min(gap, y < .9 ? legGap : Infinity));
      const alpha = .105 + .895 * I.smooth(.075,.225,proximity);
      for (const part of [rim, lamp, legs]) {
        part.material.transparent = alpha < 1;
        part.material.depthWrite = alpha === 1;
        part.material.opacity = alpha;
      }
    }
    return { rim, lamp, pulse, occlusion };
  }

  function markers(scene, wave) {
    const buoys = [], lanes = [], rope = new Batch();
    for (const sign of [-1,1]) {
      for (const z of [-3, 0, 3]) {
        const unit = new Batch();
        const tint = z === 0 ? 0xffc929 : red;
        unit.turn(v(), [[-.13,0],[-.13,.081],[-.01,.142],[.052,.124],[.072,.094],[.072,0]],carbon,18);
        unit.turn(v(), [[.072,.106],[.092,.102],[.244,.066],[.272,.049],[.272,0]],tint,18);
        unit.turn(v(), [[.133,.094],[.186,.081]],enamel,18);
        unit.turn(v(), [[.27,.026],[.294,.029],[.299,0]],rubber,12);
        if (z === 0) {
          unit.beam(v(0,.28,0),v(0,.69,0),.008,.006,carbon,6);
          const front = [v(0,.68,0),v(.25*sign,.577,.04),v(0,.49,0)];
          unit.tri(...front, color(amber));
          unit.tri(front[2], front[1], front[0], color(amber));
        }
        const buoy = unit.mesh(z === 0 ? 'Midfield flag' : 'Boundary buoy', scene, glossy());
        buoy.castShadow = !wave;
        buoy.position.set(sign * (z === 0 ? 1.03 : 2),0,z);
        buoys.push(buoy);
      }
      for (let i = -9; i < 10; i++) {
        if (i === 0) continue;
        const z = i * .3;
        if (wave) {
          lanes.push({ x: 2 * sign, z, start: rope.positions.length });
          rope.beam(v(2*sign,0,z - .075),v(2*sign,0,z + .075),.047,.047, i % 2 ? enamel : red,9);
        } else {
          rope.add(new T.BoxGeometry(.072,.018,.19), i % 2 ? enamel : red, v(2 * sign,.006,z));
        }
      }
    }
    // The line is one draw call. Keep the vertices of each little float
    // together, using the same wave phases as the water beneath its centre.
    const floats = rope.mesh(wave ? 'Lane floats' : 'Lane paint', scene);
    if (!wave) return { buoys, drift: null };
    const positions = floats.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
    const rest = positions.array.slice();
    function drift(time) {
      for (let i = 0; i < lanes.length; i++) {
        const { x, z, start } = lanes[i];
        const end = lanes[i + 1]?.start ?? rest.length;
        const level = wave(x, z, time) + .011;
        for (let j = start + 1; j < end; j += 3) positions.array[j] = rest[j] + level;
      }
      positions.needsUpdate = true;
    }
    return { buoys, drift };
  }

  function defender(scene, x) {
    const root = group(scene, 'Keeper', x, GATE.height, GATE.z + .2);
    const cage = new Batch();
    for (let i = 0; i < 6; i++) {
      cage.add(new T.TorusGeometry(.12,.005,5,24).rotateY(i * Math.PI / 6),0xc855ff);
    }
    cage.add(new T.TorusGeometry(.12,.008,6,24).rotateX(Math.PI/2),0x8626c7);
    cage.add(new T.IcosahedronGeometry(.062,1),0x6013ab);
    cage.add(new T.SphereGeometry(.026,12,8),0xffbb00,v(0,0,.05));
    cage.mesh('Rotating guard',root);
    root.visible = false;
    return root;
  }

  function launchPad(scene, floating) {
    const base = new Batch(), paint = new Batch(), at = v(0,0,I.PAD.z);
    const r = I.PAD.radius, h = I.PAD.top;
    base.turn(at,[[floating ? -.09 : -.01,0],[-.01,r*.94],[.024,r],[h-.024,r],[h,r-.019],[h,0]],carbon,72);
    base.turn(at,[[.034,r+.002],[.072,r+.002]],floating ? amber : alloy,72);
    const ring = (inside, outside, tint, begin = 0, arc = TAU) => {
      paint.add(new T.RingGeometry(inside,outside,Math.ceil(80*arc/TAU),1,begin,arc)
        .rotateX(-Math.PI/2),tint,v(0,h+.003,I.PAD.z));
    };
    ring(.361,.389,enamel);
    for (let i = 0; i < 20; i++) ring(.432,.489,i%5 ? amber : enamel,i*TAU/20+.02,TAU/20-.04);
    // Raised, double-sided H painted on the real landing surface.
    for (const sign of [-1,1]) {
      paint.add(new T.BoxGeometry(.079,.006,.48),0xffd13d,v(sign*.153,h+.002,I.PAD.z));
    }
    paint.add(new T.BoxGeometry(.228,.006,.08),0xffd13d,v(0,h+.002,I.PAD.z+.041));
    const deck = base.mesh(floating ? 'Floating launch pad' : 'Launch pad', scene);
    deck.receiveShadow = true;
    paint.mesh('H · takeoff and landing',deck,unlit());
  }

  // A fixed-size history buffer keeps the exercise trace in the fixed view.
  function flightTrail(scene) {
    const points = new Float32Array(40 * 3);
    const path = new T.BufferGeometry();
    path.setAttribute('position', new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage));
    const dots = new T.Points(path, new T.PointsMaterial({
      size:.022, color:color(0xffe056), transparent:true, opacity:.82, depthWrite:false
    }));
    dots.frustumCulled = false;
    dots.name = 'Flight trace';
    scene.add(dots);
    let count = 0, last = 0;
    return (game, fixed) => {
      dots.visible = fixed;
      if (!fixed || game.elapsed < last || game.elapsed === 0) count = 0;
      if (fixed && (!count || game.elapsed - last > .04)) {
        points.copyWithin(3, 0, points.length - 3);
        points[0] = game.x;
        points[1] = game.y;
        points[2] = game.z;
        count = Math.min(40,count + 1);
        path.attributes.position.needsUpdate = true;
        last = game.elapsed;
      }
      path.setDrawRange(0, count);
    };
  }

  Object.assign(I, { makeDrone, launchPad });
  I.makeEquipment = function (scene, wave) {
    const trace = flightTrail(scene);
    launchPad(scene, Boolean(wave));
    const drone = makeDrone(scene), goal = makeGate(scene, !wave);
    const keepers = [-.2,.2].map(x => defender(scene, x));
    const { buoys, drift } = markers(scene, wave);
    function sync(game, time, flying, fitted, charged, fixed, snap) {
      trace(game, fixed && !snap);
      const body = drone.root, input = game.input;
      body.position.set(game.x,game.y + (flying ? Math.sin(time * 2.3) * .004 : 0),game.z);
      body.rotation.set(-input.pitch * .18,game.yaw,-input.roll * .24 - input.yaw * .09, 'YXZ');
      drone.animate(time,flying,fitted,charged);

      const t = Math.min(1,(game.elapsed - game.lastGoal) / .65);
      goal.pulse.visible = t < 1;
      goal.pulse.scale.setScalar(1 + 1.2 * t);
      goal.pulse.material.opacity = 1 - t;
      goal.rim.material.emissive?.setHex(t < .65 ? 0xf45b0b : 0x0f0100);
      goal.lamp.material.color.setHex(game.canScore ? 0xfff8d3 : 0x42ffdc);
      keepers.forEach((g,i) => {
        g.visible = game.defence && game.mode === 'match';
        g.position.x = game.goalieX[i];
        g.rotation.set(time*1.7, time*2.5,0);
      });
      if (wave) {
        buoys.forEach((b,i) => {
          b.position.y = wave(b.position.x, b.position.z, time);
          b.rotation.z = .045 * Math.cos(time*2.3+i);
        });
        drift(time);
      }
    }
    return { drone: drone.root, goal, sync };
  };
})(Island, THREE);
