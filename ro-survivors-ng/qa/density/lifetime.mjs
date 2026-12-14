/** 以弱參照追蹤歷次離場物件，按幾何物件身分辨認跨局共用的資源。 */
export function observeLifetime() {
  const visits = [];
  const owners = new WeakMap();
  const intervals = new Set();
  const start = window.setInterval;
  const cancel = window.clearInterval;
  window.setInterval = (...args) => {
    const id = start(...args);
    intervals.add(id);
    return id;
  };
  window.clearInterval = id => {
    intervals.delete(id);
    cancel(id);
  };
  window.profileSession = arena => {
    const dispose = arena.dispose.bind(arena);
    arena.dispose = options => {
      const scene = arena.scene;
      if (!scene) return dispose(options);
      const pool = scene.damageNumbers.sprites;
      const materials = new Set();
      const textures = new Set();
      const geometries = new Set();
      scene.world.sceneRef.traverse(object => {
        if (object.geometry) {
          geometries.add(object.geometry);
          // 只記錄類型字串，避免量測器透過使用者物件持有整個場景。
          if (!owners.has(object.geometry)) owners.set(object.geometry, new Set());
          owners.get(object.geometry).add(object.type);
        }
        if (!object.material) return;
        for (const material of [object.material].flat()) {
          materials.add(material);
          if (material.map) textures.add(material.map);
        }
      });
      const objects = { arena: [arena], scene: [scene], pool: [pool], materials, textures, geometries };
      // 只計入離場時仍掛載的資源。共用幾何可能跨局存活。
      const weak = Object.entries(objects).map(([key, set]) => [key, Array.from(set, value => new WeakRef(value))]);
      dispose(options);
      visits.push({
        weak, aborted: arena.driver.signal.aborted, scheduled: !!arena.driver.loop,
        attached: !!arena.driver.input, poolSize: pool.active.size + pool.available,
      });
    };
  };
  window.readLifetime = () => {
    const current = visits.at(-1);
    const { weak, ...status } = current;
    const live = {};
    // 跨局共用物件只計一次。這些強參照只存在於本次讀取。
    for (const visit of visits) {
      for (const [key, refs] of visit.weak) {
        const seen = live[key] ??= new Set();
        for (const ref of refs) {
          const value = ref.deref();
          if (value) seen.add(value);
        }
      }
    }
    return {
      ...status, visits: visits.length, intervals: intervals.size,
      before: Object.fromEntries(weak.map(([key, refs]) => [key, refs.length])),
      retained: Object.fromEntries(Object.entries(live).map(([key, seen]) => [key, seen.size])),
      retainedGeometries: Array.from(live.geometries, geometry => ({
        id: geometry.id, type: geometry.type, owners: [...owners.get(geometry)],
      })),
    };
  };
}
