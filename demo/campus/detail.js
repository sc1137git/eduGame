// The source combines entire school storeys into a few indexed meshes.
// Keep the collision mesh intact. Only the render index changes as the camera
// moves, so a distant classroom can be culled without hiding its whole floor.
function flightDetail(scene) {
  const frustum = new T.Frustum(),
    projection = new T.Matrix4();
  const patches = [],
    plates = [],
    batches = [];
  const limits = [0.55, 0.14, 0.04, 0.009, 0];
  function group(map, point, count, size) {
    const key =
      Math.floor(point.x / size) +
      256 * Math.floor(point.z / size) +
      65536 * Math.floor(point.y / size);
    if (!map.has(key))
      map.set(key, {
        box: new T.Box3(),
        tiers: Array.from({ length: count }, () => []),
      });
    return map.get(key);
  }
  function pack(cells, BufferType) {
    return Array.from(cells.values(), (cell) => {
      const ends = [],
        merged = [];
      for (const tier of cell.tiers) {
        for (const n of tier) merged.push(n);
        ends.push(merged.length);
      }
      return {
        sphere: cell.box.getBoundingSphere(new T.Sphere()),
        ids: new BufferType(merged),
        ends,
        last: -1,
      };
    });
  }
  function patch(mesh) {
    const g = mesh.geometry,
      position = g.attributes.position,
      ids = g.index.array;
    const cells = new Map(),
      a = new V(),
      b = new V(),
      c = new V(),
      mid = new V(),
      cross = new V();
    for (let i = 0; i < ids.length; i += 3) {
      a.fromBufferAttribute(position, ids[i]);
      b.fromBufferAttribute(position, ids[i + 1]);
      c.fromBufferAttribute(position, ids[i + 2]);
      mid
        .copy(a)
        .add(b)
        .add(c)
        .multiplyScalar(1 / 3);
      const cell = group(cells, mid, limits.length, 13);
      cell.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
      const area = 0.5 * cross.crossVectors(b.sub(a), c.sub(a)).length();
      const tier = limits.findIndex((limit) => area >= limit);
      cell.tiers[tier].push(ids[i], ids[i + 1], ids[i + 2]);
    }
    for (const cell of cells.values()) cell.box.applyMatrix4(mesh.matrixWorld);
    g.index.setUsage(T.DynamicDrawUsage);
    patches.push({ g, cells: pack(cells, ids.constructor) });
  }
  function batch(mesh) {
    const cells = new Map(),
      point = new V(),
      matrix = new T.Matrix4(),
      box = new T.Box3();
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix);
      const cell = group(cells, box.getCenter(point), 2, 42);
      cell.box.union(box);
      cell.tiers[box.max.x - box.min.x > 5 || box.max.z - box.min.z > 5 ? 0 : 1].push(i);
    }
    const matrices = mesh.instanceMatrix.array.slice(),
      colors = mesh.instanceColor.array.slice();
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    batches.push({ mesh, cells: pack(cells, Uint32Array), matrices, colors });
  }
  scene.updateMatrixWorld();
  scene.traverseVisible((m) => {
    if (!m.isMesh) return;
    const g = m.geometry;
    if (m.isInstancedMesh && m.count > 96) batch(m);
    else if (
      g.type === "BufferGeometry" &&
      g.index?.count > 7800 &&
      !g.groups.length &&
      !g.attributes.uv &&
      !m.material.transparent
    )
      patch(m);
    else if (g.type === "PlaneGeometry" && m.material.map && g.parameters.width < 15) {
      g.computeBoundingSphere();
      plates.push({ mesh: m, sphere: g.boundingSphere.clone().applyMatrix4(m.matrixWorld) });
    }
  });
  function dirty(cells, eye, level) {
    let changed = false;
    for (const cell of cells) {
      const sphere = cell.sphere;
      const end = frustum.intersectsSphere(sphere)
        ? cell.ends[level(Math.max(0, eye.distanceTo(sphere.center) - sphere.radius))]
        : 0;
      if (end !== cell.last) {
        cell.last = end;
        changed = true;
      }
    }
    return changed;
  }
  function upload(attr, n) {
    if (!n) return;
    attr.updateRange.offset = 0;
    attr.updateRange.count = n;
    attr.needsUpdate = true;
  }
  return function prepare(camera, fast) {
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const eye = camera.position;
    const zoom = Math.min(1, Math.tan((camera.fov * Math.PI) / 360) * 1.65);
    const detail = (d) => {
      const depth = d * zoom * (fast ? 1.7 : 1);
      return depth < 13 ? 4 : depth < 28 ? 3 : depth < 55 ? 2 : depth < 115 ? 1 : 0;
    };
    for (const { g, cells } of patches) {
      if (!dirty(cells, eye, detail)) continue;
      let offset = 0;
      for (const { ids, last } of cells) {
        if (!last) continue;
        g.index.array.set(last === ids.length ? ids : ids.subarray(0, last), offset);
        offset += last;
      }
      g.setDrawRange(0, offset);
      upload(g.index, offset);
    }
    const cityDetail = (d) => (d * zoom < (fast ? 100 : 185) ? 1 : 0);
    for (const { mesh, cells, matrices, colors } of batches) {
      if (!dirty(cells, eye, cityDetail)) continue;
      let n = 0;
      const mm = mesh.instanceMatrix.array,
        cc = mesh.instanceColor.array;
      for (const { ids, last } of cells)
        for (let j = 0; j < last; j++) {
          const i = ids[j];
          for (let k = 0; k < 16; k++) mm[n * 16 + k] = matrices[i * 16 + k];
          for (let k = 0; k < 3; k++) cc[n * 3 + k] = colors[i * 3 + k];
          n++;
        }
      mesh.count = n;
      upload(mesh.instanceMatrix, n * 16);
      upload(mesh.instanceColor, n * 3);
    }
    for (const { mesh, sphere } of plates) {
      // Distant text smaller than a handful of pixels is unreadable.
      mesh.visible =
        eye.distanceTo(sphere.center) * zoom < Math.max(40, sphere.radius * (fast ? 40 : 77));
    }
  };
}
