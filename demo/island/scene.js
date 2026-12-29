(function (I, T) {
  'use strict';
  const { v, clamp, ease, GATE } = I;

  // Each destination builds just one environment. All share the same camera,
  // course dimensions and metres-based flight model.
  I.worlds = Object.create(null);
  I.worlds.island = ({ scene, renderer, sun, seed }) => {
    const land = I.makeLand(scene, seed);
    return { ...land, ...I.makeLagoon(scene, renderer, sun, land.texture, seed), wave: I.waveHeight };
  };

  I.createScene = function (container, params) {
    const seed = Number(params.get('seed') || 317) >>> 0;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    // Only static scenery casts into this map. Water and the vehicle
    // are updated separately, including the moving reflection on every frame.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.info.autoReset = false;
    const canvas = renderer.domElement;
    container.appendChild(canvas);
    const camera = new T.PerspectiveCamera(48, 1, .015, 315);
    let scene, world, gear, destinationId;
    const mount = new T.PerspectiveCamera(), destination = v(), focus = v();
    const orbit = new T.Spherical();
    let zoom = 1, fixed = false, quality = 'auto', high, budget = 0, followAngle = 0;

    function resize() {
      const w = container.clientWidth, h = container.clientHeight;
      camera.aspect = w / h;
      const frame = world.minWidth || .475;
      camera.fov = clamp(Math.atan(frame / camera.aspect) * 360 / Math.PI, 48, world.maxFov || 96);
      camera.updateProjectionMatrix();
      high = quality === 'high' || (quality === 'auto' && !budget);
      const pixelBudget = high ? 2050000 : budget === 2 ? 300000 : 770000;
      const dpr = Math.min(devicePixelRatio, high ? 2 : 1, Math.sqrt(pixelBudget / (w * h)));
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      world.resize?.(high);
    }

    function aim(game, dt, snap) {
      const narrow = clamp((camera.fov - 48) / 42, 0, 1);
      if (fixed) {
        mount.position.set(0, 1.5, 3.5);
        focus.copy(gear.drone.position);
        if (focus.distanceToSquared(mount.position) < .02) focus.z -= .17;
        mount.lookAt(focus);
      } else {
        followAngle = snap ? game.yaw : ease(followAngle, game.yaw, 15, dt);
        const overview = game.mode === 'free' ? .69 * I.smooth(1.6, 11.5, game.y) : 0;
        // Raise the camera near the H so the aircraft and landing mark both fit.
        const padView = (1 - I.smooth(.2, .88, game.y)) *
          (1 - I.smooth(.55,1.5,Math.hypot(game.x,game.z-I.PAD.z)));
        const distance = zoom * (1 - .19 * narrow + 1.25 * padView);
        const rise = (.256 + .098 * narrow + .451 * padView) * zoom;
        const backwards = distance * Math.cos(overview) - rise * Math.sin(overview);
        const up = rise * Math.cos(overview) + distance * Math.sin(overview);
        destination.set(Math.sin(followAngle) * backwards + game.x, game.y + up,
          Math.cos(followAngle) * backwards + game.z);
        if (game.mode === 'free') {
          const low = world.clearance(destination.x, destination.z, game.y) - .08;
          const high = world.ceiling ? world.ceiling(destination.x, destination.z, game.y) + .04 : Infinity;
          destination.y = clamp(destination.y, low, high);
        }
        mount.position.copy(destination);
        // Keep the level horizon independent of banking, even when turning.
        const correction = Math.atan2(mount.position.y - game.y - up, backwards);
        const lowFlight = .065 * (1 - I.smooth(.16,.94,game.y)) - .11 * padView;
        mount.rotation.set(-(.129 + .066 * narrow + overview) - correction + lowFlight, followAngle, 0, 'YXZ');
      }
      const amount = snap ? 1 : 1 - Math.exp(-dt * (fixed ? 15 : 28));
      camera.position.lerp(mount.position, amount);
      camera.quaternion.slerp(mount.quaternion, amount);
    }

    // Fixed-camera and field diagnostics are available without a post pass.
    const inspect = params.get('inspect');
    const fields = ['final','normals','fresnel','reflection','transmission','depth','foam','glint','height'];

    function release() {
      // Shared meshes and material maps may appear many times in a scene.
      // Render targets additionally own framebuffers and depth attachments.
      const resources = new Set();
      scene.traverse(object => {
        if (object.geometry) resources.add(object.geometry);
        if (object.shadow?.map) resources.add(object.shadow.map);
        if (!object.material) return;
        for (const material of [].concat(object.material)) {
          if (resources.has(material)) continue;
          resources.add(material);
          for (const value of Object.values(material)) {
            if (value?.isTexture) resources.add(value);
          }
          for (const input of Object.values(material.uniforms || {})) {
            if (input.value?.isTexture) resources.add(input.value);
          }
        }
      });
      world.dispose?.();
      for (const resource of resources) resource.dispose();
      renderer.renderLists.dispose();
    }

    function select(id) {
      if (!I.worlds[id] || id === destinationId) return;
      if (world) release();
      destinationId = id;
      scene = new T.Scene();
      scene.fog = new T.FogExp2(0xc3eafa, .0133);
      const sun = v(-.452, .491, -.745).normalize();
      const key = new T.DirectionalLight(0xfff4db, 1.39);
      key.position.copy(sun).multiplyScalar(45);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      Object.assign(key.shadow.camera, { left:-22, right:22, bottom:-22, top:22, near:8, far:80 });
      key.shadow.normalBias = .014;
      key.shadow.bias = -.00014;
      const fill = new T.HemisphereLight(0xccf1ff,0xe5b699,.76);
      scene.add(key, fill);
      world = I.worlds[destinationId]({ scene, renderer, sun, key, fill, seed });
      gear = I.makeEquipment(scene, world.wave);
      if (world.uniforms?.debugView) world.uniforms.debugView.value = Math.max(fields.indexOf(inspect), 0);
      if (inspect === 'clay' || inspect === 'direct' || inspect === 'albedo') {
        const albedo = inspect === 'albedo';
        if (inspect === 'direct') fill.intensity = 0;
        scene.traverse(obj => {
          if (!obj.isMesh || obj === world.sky || obj === world.water || obj.material.isShaderMaterial) return;
          if (albedo) obj.material = new T.MeshBasicMaterial({
            color: obj.material.color, vertexColors: obj.material.vertexColors, side: obj.material.side, fog: false
          });
          else obj.material = new T.MeshPhongMaterial({ color: 0x888888, side: T.FrontSide });
        });
      }

      renderer.shadowMap.needsUpdate = true;
      resize();
    }

    function render(game, t, dt, running, props, battery, snap = false) {
      world.update(t);
      gear.sync(game, t, running, props, battery, fixed, snap);
      aim(game, dt, snap);
      if (inspect) {
        if (params.has('az')) {
          orbit.set(Number(params.get('distance') || 8), Number(params.get('polar') || 1.24),
            Number(params.get('az')) * Math.PI / 180);
          camera.position.setFromSpherical(orbit).add(v(0, GATE.height, 0));
          camera.lookAt(0, GATE.height, 0);
        }
        camera.setViewOffset(canvas.width, canvas.height, Number(params.get('dx') || 0), 0, canvas.width, canvas.height);
      }
      gear.goal.occlusion(camera, gear.drone);
      renderer.info.reset();
      world.draw?.(t, camera, gear.drone);
      renderer.render(scene, camera);
    }

    const requested = params.get('scene');
    select(I.worlds[requested] ? requested : 'island');
    window.addEventListener('resize', resize);
    canvas.addEventListener('webglcontextrestored', () => {
      renderer.shadowMap.needsUpdate = true;
      resize();
    });
    return {
      canvas, render, resize, select,
      get destinationId() { return destinationId; },
      get clearance() { return world.clearance; },
      get ceiling() { return world.ceiling; },
      stats: () => ({ seed, high, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        width: canvas.width, height: canvas.height, programs: renderer.info.programs.length, ...renderer.info.memory }),
      setQuality(value) { quality = value; budget = 0; resize(); },
      reduceCost(fps) {
        if (quality !== 'auto') return;
        const next = fps < 12 ? 2 : fps < 24 ? 1 : 0;
        if (next > budget) {
          budget = next;
          resize();
        }
      },
      setFixed(value) { fixed = value; },
      get fixed() { return fixed; },
      setZoom(value) { zoom = clamp(value, .52, 2.65); },
      get zoom() { return zoom; }
    };
  };
})(Island, THREE);
