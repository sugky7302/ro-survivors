/** 在隔離頁面固定輸入與步數。合成分析另行取樣，避免同步物件影響一般效能輪。 */
export function installSession(config, spawn, count, variant, composition, prepareMaya) {
  window.profileSession = (arena, options, hooks, startExpedition, hud, minimap) => {
    options.config = config;
    arena.recordSeed = config.seed;
    const start = arena.driver.start.bind(arena.driver);
    // 等畫布與角色就緒才交給 CDP 開始取樣。避免把路由載入算進步進。
    arena.driver.start = (input, loop, fps) => {
      // 正式地圖會改寫出生點與碰撞。沿用 T05 的空場設定，讓弓箭手在射程內。
      const run = startExpedition(config, {
        seed: config.seed, debugEvents: false, walkGrid: null, isWalkable: () => true,
      });
      arena.simulator = run.simulator;
      arena.state = run.state;
      arena.baseInitConfig = run.base;
      const { scene, simulator, battleSfx } = arena;
      const renderer = scene.world.rendererRef;
      const gl = renderer.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const pool = scene.damageNumbers.sprites;
      const poolStats = { hits: 0, requests: 0, peak: 0 };
      const acquire = pool.acquire.bind(pool);
      pool.acquire = (...args) => {
        poolStats.requests++;
        if (pool.available) poolStats.hits++;
        const sprite = acquire(...args);
        poolStats.peak = Math.max(poolStats.peak, pool.active.size);
        return sprite;
      };
      const prefs = arena.preferences();
      scene.damageNumbers.applySettings({ damageNumbers: variant !== 'numbersOff' });
      battleSfx.setConfig({ ...prefs, muted: variant === 'soundOff' });
      if (variant === 'hudPaintOff') hooks.onPaint = () => {};
      if (variant === 'cooldownOff') hud.paintCooldowns = () => {};
      if (variant === 'minimapOff') minimap.drawMinimap = () => {};
      spawn(simulator, count);
      const stress = prepareMaya?.(simulator);
      const limit = stress ? 600 : 300;
      window.runSample = () => new Promise(resolve => {
        const steps = [];
        const intervals = [];
        const renders = [];
        const submissions = [];
        let draws = 0;
        let projectiles = 0;
        let minEnemies = Infinity;
        let hudBatches = 0;
        let fence;
        const pipeline = composition ? { ready: 0, pending: 0, hudMs: 0, paints: 0 } : null;
        if (pipeline) {
          const paint = hooks.onPaint.bind(hooks);
          hooks.onPaint = (...args) => {
            const start = performance.now();
            const result = paint(...args);
            pipeline.hudMs += performance.now() - start;
            pipeline.paints++;
            return result;
          };
        }
        let previous;
        let timestamp;
        const detail = variant === 'trace' ? {
          other: {}, cooldowns: 0, minimaps: 0, paints: 0, warnings: 0, batchPeak: 0, capacity: 0,
        } : null;
        if (detail) {
          // 每輪只用一份新文件。計數器只抓更新次數，不保留元件或場景。
          for (const [target, method, key] of [
            [hooks, 'onPaint', 'paints'], [hud, 'paintCooldowns', 'cooldowns'], [minimap, 'drawMinimap', 'minimaps'],
          ]) {
            const original = target[method];
            target[method] = function (...args) {
              detail[key]++;
              return original.apply(this, args);
            };
          }
        }
        const observer = new MutationObserver(() => hudBatches++);
        observer.observe(document.querySelector('battle-hud'), {
          subtree: true, attributes: true, childList: true, characterData: true,
        });
        const step = simulator.step.bind(simulator);
        simulator.step = (...args) => {
          const before = performance.now();
          stress?.before(steps.length);
          const state = step(...args);
          steps.push(performance.now() - before);
          stress?.after(steps.length);
          minEnemies = Math.min(minEnemies, state.monsters.length);
          projectiles = Math.max(projectiles, state.projectiles.length);
          return state;
        };
        // 只在分析輪分組。依物件身分辨認一般投射物，避免把其他球體也算進去。
        const groups = variant === 'trace' ? { projectiles: 0, monsters: 0, numbers: 0, other: 0 } : null;
        const projectilesSeen = new WeakSet();
        const warnings = new WeakSet();
        if (groups) {
          const submit = renderer.renderBufferDirect.bind(renderer);
          renderer.renderBufferDirect = (...args) => {
            const object = args[4];
            const group = projectilesSeen.has(object) || object.name === 'battle-projectile-batch' ? 'projectiles'
              : object.name === 'battle-monster-batch' ? 'monsters'
              : object.name === 'battle-number-batch' ? 'numbers' : 'other';
            const previousCalls = renderer.info.render.calls;
            submit(...args);
            const calls = renderer.info.render.calls - previousCalls;
            groups[group] += calls;
            if (warnings.has(object)) detail.warnings += calls;
            if (object.name === 'battle-projectile-batch') {
              detail.batchPeak = Math.max(detail.batchPeak, object.count);
              detail.capacity = Math.max(detail.capacity, object.instanceMatrix.count);
            }
            if (group === 'other' && calls) {
              const key = [object.parent?.name || object.parent?.type, object.name || object.type,
                args[2].type, args[3].type, object.renderOrder].join('/');
              detail.other[key] = (detail.other[key] ?? 0) + calls;
            }
          };
        }
        const draw = renderer.render.bind(renderer);
        renderer.render = (...args) => {
          if (groups) {
            for (const mesh of scene.projectileMeshes.values()) projectilesSeen.add(mesh);
            // 普通怪物的預警以數字編號登記，首領招式與其他場景標記使用字串。
            for (const [id, mesh] of scene.bossVisuals.telegraphMeshes) {
              if (typeof id === 'number') warnings.add(mesh);
            }
          }
          const before = performance.now();
          draw(...args);
          submissions.push(performance.now() - before);
          draws += renderer.info.render.calls;
        };
        const begin = performance.now();
        performance.mark('density-start');
        start(input, {
          ...loop,
          requestFrame: callback => requestAnimationFrame(time => {
            // 下一個 rAF 只查詢一次前幀的命令是否完成。等待時間設為零，避免阻塞主執行緒。
            if (fence) {
              const status = gl.clientWaitSync(fence, 0, 0);
              gl.deleteSync(fence);
              fence = null;
              if (status === gl.WAIT_FAILED) throw new Error('無法查詢 WebGL 同步狀態');
              if (status === gl.TIMEOUT_EXPIRED) pipeline.pending++;
              else pipeline.ready++;
            }
            timestamp = time;
            callback(time);
          }),
          // 最後一幀可能要求補步。只接受目標步數以內的更新。
          onUpdate: tick => { if (steps.length < limit) loop.onUpdate(tick); },
          onRender: tick => {
            if (previous !== undefined) intervals.push(timestamp - previous);
            previous = timestamp;
            const before = performance.now();
            loop.onRender(tick);
            renders.push(performance.now() - before);
            if (pipeline && steps.length < limit) {
              fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
              if (!fence) throw new Error('無法建立 WebGL 同步物件');
            }
            if (steps.length < limit) return;
            performance.mark('density-end');
            const wallMs = performance.now() - begin;
            arena.driver.loop.stop();
            observer.disconnect();
            resolve({
              pace: arena.state.difficulty.pace ?? 1, maya: stress?.counts,
              wallMs, steps, intervals, renders, submissions, minEnemies, projectiles, pipeline,
              gameMs: arena.state.wave.elapsedMs, draws, hudBatches, poolStats,
              detail, groups, memory: renderer.info.memory, fps, dpr: devicePixelRatio, quality: prefs.fxQuality,
              gpu: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
            });
          },
        }, fps);
      });
    };
  };
}
