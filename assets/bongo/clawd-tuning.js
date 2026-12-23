/* Non-invasive tuning & custom mood wrapper for Bongo Clawd.
 * Wraps ClawdModules.behavior / eggs / happy and createClawdController
 * without modifying upstream clawd.bundle.js. */
(function (global) {
  'use strict';
  const modules = global.ClawdModules;
  if (!modules || typeof global.createClawdController !== 'function') return;

  const DEFAULT_TUNING = {
    freq: 'gentle',
    mood: 'auto',
    busyFx: true,
    idleEvents: true,
    sleepEnabled: true,
    busyWindowMs: 3000,
    busyMinHits: 28,
    busyMinSpanMs: 2300,
    busyL1Rate: 10.5,
    busyL2Rate: 14,
    busyEnterDwellMs: 1400,
    busyExitDwellMs: 2200,
    busyCooldownMs: 45000,
    lookMinMs: 45000,
    lookRandMs: 30000,
    eggMinMs: 600000,
    eggRandMs: 300000,
    sleepSeconds: 180,
  };

  const origRenderer = modules.renderer;
  function ensureHandsVisible(ctx) {
    if (!ctx || ctx.disposed) return;
    const coolHand = ctx.svg?.querySelector('#cool-hand');
    const claimsCoolLeft = typeof ctx.coolOwnsLeft === 'function' && ctx.coolOwnsLeft();
    const hasCoolHandMarkup =
      !!coolHand &&
      coolHand.getAttribute('display') === 'inline' &&
      coolHand.innerHTML.trim().length > 0;
    const coolStartedAt = ctx._coolLeftStartedAt || 0;
    if (claimsCoolLeft && !coolStartedAt) ctx._coolLeftStartedAt = performance.now();
    else if (!claimsCoolLeft) ctx._coolLeftStartedAt = 0;

    // If coolPhase claims left-hand ownership without valid #cool-hand markup, or
    // has stalled past the 3.05s put-on animation (e.g. backgrounded rAF / error),
    // abort the stuck cool phase so left-hand typing can never freeze.
    const coolStalled =
      claimsCoolLeft &&
      (!hasCoolHandMarkup || (ctx._coolLeftStartedAt > 0 && performance.now() - ctx._coolLeftStartedAt > 5000));
    if (coolStalled) {
      ctx._coolLeftStartedAt = 0;
      ctx.stopCool?.(false);
    }

    const coolOwns =
      !coolStalled &&
      typeof ctx.coolOwnsLeft === 'function' &&
      ctx.coolOwnsLeft() &&
      hasCoolHandMarkup;

    if (!coolOwns) {
      if (ctx.left) {
        if (ctx.left.getAttribute('visibility') === 'hidden') ctx.left.removeAttribute('visibility');
        if (ctx.left.getAttribute('display') === 'none') ctx.left.removeAttribute('display');
      }
      if (coolHand && coolHand.getAttribute('display') !== 'none') {
        coolHand.setAttribute('display', 'none');
      }
    }

    if (ctx.right) {
      if (ctx.right.getAttribute('visibility') === 'hidden') ctx.right.removeAttribute('visibility');
      if (ctx.right.getAttribute('display') === 'none') ctx.right.removeAttribute('display');
    }

    // Clear stray rotation if curious click reaction is not active.
    if (ctx.left && ctx.root?.dataset.reaction !== 'curious' && ctx.left.hasAttribute('transform')) {
      ctx.left.removeAttribute('transform');
    }

    // Self-heal empty or malformed hand SVG markup (e.g., interrupted stretch/reach/cool).
    for (const hand of ['left', 'right']) {
      const node = ctx[hand];
      if (!node) continue;
      const html = node.innerHTML || '';
      const hasValidPath =
        html.length > 0 &&
        !html.includes('undefined') &&
        !html.includes('NaN') &&
        /d="M[^"]+"/i.test(html);
      if (!hasValidPath && ctx.rig?.[hand]?.idle) {
        node.innerHTML = ctx.rig[hand].idle;
        if (hand === 'right') node.setAttribute('clip-path', 'url(#far-arm-visible)');
        if (ctx.root) ctx.root.dataset[hand] = 'idle';
      }
    }
  }

  modules.renderer = function (ctx) {
    const base = origRenderer(ctx);
    return {
      ...base,
      pose(hand, state) {
        const safeState = ctx.rig?.[hand]?.[state] ? state : 'idle';
        const res = base.pose(hand, safeState);
        ensureHandsVisible(ctx);
        return res;
      },
      tapHand(hand) {
        ensureHandsVisible(ctx);
        const res = base.tapHand(hand);
        ensureHandsVisible(ctx);
        return res;
      },
      renderBody() {
        const res = base.renderBody();
        ensureHandsVisible(ctx);
        return res;
      },
    };
  };

  const origBehavior = modules.behavior;
  modules.behavior = function (ctx) {
    const base = origBehavior(ctx);
    ctx.tuning = { ...DEFAULT_TUNING };
    const fastLines = ['忙不过来了！', 'Ultra Clawding!!'];
    let fastLineIndex = 0;
    let riseSince = null;
    let fallSince = null;
    let busyCooldownUntil = 0;

    function stableLevel(candidate, now) {
      const t = ctx.tuning || DEFAULT_TUNING;
      if (candidate > ctx.level) {
        fallSince = null;
        if (riseSince === null) riseSince = now;
        if (now - riseSince >= t.busyEnterDwellMs) {
          riseSince = null;
          return candidate;
        }
      } else if (candidate < ctx.level) {
        riseSince = null;
        if (fallSince === null) fallSince = now;
        if (now - fallSince >= t.busyExitDwellMs) {
          fallSince = null;
          return candidate;
        }
      } else {
        riseSince = fallSince = null;
      }
      return ctx.level;
    }

    function queueLook(delay) {
      const t = ctx.tuning || DEFAULT_TUNING;
      if (!t.idleEvents) {
        clearTimeout(ctx.idleTimer);
        ctx.idleTimer = null;
        return;
      }
      const nextDelay = Number.isFinite(delay)
        ? delay
        : t.lookMinMs + Math.random() * t.lookRandMs;
      return base.queueLook(nextDelay);
    }

    function activityTick() {
      ctx.activityTimer = null;
      if (ctx.disposed) return;
      const t = ctx.tuning || DEFAULT_TUNING;
      const now = performance.now();
      const windowMs = t.busyWindowMs || 3000;
      ctx.hits = ctx.hits.filter((stamp) => now - stamp < windowMs);
      ctx.rate = ctx.hits.length / (windowMs / 1000);

      if (ctx.wakePhase !== 'none') {
        if (ctx.hits.length) ctx.activityTimer = setTimeout(ctx.activityTick, 80);
        return;
      }

      if (!t.busyFx) {
        if (ctx.level || ctx.recoveryUntil) {
          ctx.level = 0;
          ctx.recoveryUntil = 0;
          ctx.enteringUntil = 0;
          ctx.surgeUntil = 0;
          ctx.nextSurge = Infinity;
          ctx.fastCaption = null;
          ctx.root.dataset.busy = '0';
          ctx.root.dataset.recovering = 'false';
          ctx.refreshEyes();
          ctx.renderBody();
          ctx.refreshStatus();
        }
        if (ctx.hits.length) ctx.activityTimer = setTimeout(ctx.activityTick, 120);
        return;
      }

      const recent = ctx.hits.length > 0 && now - ctx.hits[ctx.hits.length - 1] < 1100;
      const span = ctx.hits.length >= 2 ? ctx.hits[ctx.hits.length - 1] - ctx.hits[0] : 0;
      const sustained = ctx.hits.length >= t.busyMinHits && span >= t.busyMinSpanMs;
      const cooledDown = ctx.level > 0 || now >= busyCooldownUntil;
      const l1 = ctx.level ? t.busyL1Rate * 0.78 : t.busyL1Rate;
      const l2 = ctx.level === 2 ? t.busyL2Rate * 0.82 : t.busyL2Rate;
      const candidate =
        recent && sustained && cooledDown
          ? ctx.rate >= l2
            ? 2
            : ctx.rate >= l1
              ? 1
              : 0
          : 0;
      const next = stableLevel(candidate, now);

      if (next === 2 && !ctx.fastCaption) {
        ctx.fastCaption = fastLines[fastLineIndex++ % fastLines.length];
      }
      if (!next) ctx.fastCaption = null;
      if (next && !ctx.level) {
        ctx.enteringUntil = now + 240;
        ctx.nextSurge = now + 1400 + Math.random() * 500;
      }
      if (!next && ctx.level) {
        ctx.enteringUntil = 0;
        ctx.recoveryStart = now;
        ctx.recoveryUntil = now + 3000;
        busyCooldownUntil = now + (t.busyCooldownMs || 0);
      }
      if (next) ctx.recoveryUntil = 0;
      if (ctx.recoveryUntil && now >= ctx.recoveryUntil) ctx.recoveryUntil = 0;
      ctx.root.dataset.recovering = String(now < ctx.recoveryUntil);
      ctx.level = next;
      ctx.root.dataset.busy = String(ctx.level);
      if ((ctx.level || now < ctx.recoveryUntil) && ctx.happyPhase === 'smiling') {
        ctx.popHappy();
      }
      if (!ctx.level) {
        ctx.nextSurge = Infinity;
        ctx.surgeUntil = 0;
      } else {
        if (now >= ctx.nextSurge) {
          ctx.surgeUntil = now + 650;
          ctx.nextSurge = now + 4000 + Math.random() * 2500;
        }
        if (now >= ctx.nextDrop) {
          ctx.emitDrop(now);
          ctx.nextDrop = now + (ctx.level === 2 ? 155 : 380);
        }
      }
      ctx.refreshEyes();
      ctx.renderBody();
      ctx.refreshStatus();
      if (ctx.hits.length || ctx.level || now < ctx.recoveryUntil) {
        ctx.activityTimer = setTimeout(ctx.activityTick, 80);
      }
    }

    function resetActivity() {
      riseSince = fallSince = null;
      return base.resetActivity();
    }

    return {
      ...base,
      queueLook,
      activityTick,
      resetActivity,
    };
  };

  const origEggs = modules.eggs;
  modules.eggs = function (ctx) {
    const base = origEggs(ctx);
    let timer = null;
    let nextAllowed = performance.now() + DEFAULT_TUNING.eggMinMs + Math.random() * DEFAULT_TUNING.eggRandMs;
    const choose = () => (ctx.happyEnabled && (!ctx.coolEnabled || Math.random() < 0.5) ? 'happy' : 'cool');
    let kind = choose();

    function stopEggTimer() {
      clearTimeout(timer);
      timer = null;
      base.stopEggTimer();
    }

    function finishEgg(reschedule = true) {
      const t = ctx.tuning || DEFAULT_TUNING;
      nextAllowed = performance.now() + t.eggMinMs + Math.random() * t.eggRandMs;
      kind = choose();
      if (reschedule) queueEgg();
    }

    function queueEgg() {
      const t = ctx.tuning || DEFAULT_TUNING;
      if (!t.idleEvents) {
        stopEggTimer();
        return;
      }
      if (ctx.isAdjusting?.()) return;
      if (
        ctx.disposed ||
        ctx.sleepPhase !== 'awake' ||
        ctx.wakePhase !== 'none' ||
        (!ctx.coolEnabled && !ctx.happyEnabled) ||
        ctx.coolPhase !== 'none' ||
        ctx.happyPhase !== 'none'
      ) {
        stopEggTimer();
        return;
      }
      if (timer !== null) return;
      const cap = performance.now() + t.eggMinMs + t.eggRandMs;
      if (nextAllowed > cap) nextAllowed = performance.now() + t.eggMinMs + Math.random() * t.eggRandMs;
      timer = setTimeout(() => {
        timer = null;
        const now = performance.now();
        const cur = ctx.tuning || DEFAULT_TUNING;
        if (!cur.idleEvents) return;
        const remaining = ctx.sleepDelayMs - (now - ctx.idleSince);
        if (!document.hidden && now >= nextAllowed && (!ctx.sleepEnabled || remaining > 14000)) {
          if (kind === 'happy' && ctx.happyEnabled && ctx.startHappy()) return;
          if (kind === 'cool' && ctx.coolEnabled && now - ctx.idleSince >= 18000 && ctx.startCool()) return;
        }
        queueEgg();
      }, Math.max(3000, nextAllowed - performance.now()));
    }

    return { queueEgg, stopEggTimer, finishEgg };
  };

  const origHappy = modules.happy;
  modules.happy = function (ctx) {
    const base = origHappy(ctx);
    function happyOwnsEyes() {
      if (ctx.tuning?.mood === 'happy' && !ctx.blinking && ctx.sleepPhase === 'awake' && ctx.wakePhase === 'none') {
        return true;
      }
      return base.happyOwnsEyes();
    }
    return { ...base, happyOwnsEyes };
  };

  const origCreate = global.createClawdController;
  global.createClawdController = function (root, rig, options = {}) {
    let capturedCtx = null;
    const origBehaviorForCapture = modules.behavior;
    modules.behavior = function (ctx) {
      capturedCtx = ctx;
      return origBehaviorForCapture(ctx);
    };
    let ctrl;
    try {
      ctrl = origCreate(root, rig, options);
    } finally {
      modules.behavior = origBehaviorForCapture;
    }

    function applyPermanentSunglasses(enabled) {
      if (!capturedCtx) return;
      const glasses = capturedCtx.svg?.querySelector('#clawd-sunglasses');
      if (!glasses) return;
      if (enabled) {
        capturedCtx.stopCool?.(false);
        glasses.setAttribute('display', 'inline');
        glasses.setAttribute('opacity', '1');
        glasses.removeAttribute('transform');
        capturedCtx.root.dataset.cool = 'locked';
      } else if (capturedCtx.root.dataset.cool === 'locked') {
        glasses.setAttribute('display', 'none');
        glasses.removeAttribute('opacity');
        glasses.removeAttribute('transform');
        capturedCtx.root.dataset.cool = 'none';
      }
    }

    function setTuning(next) {
      if (!capturedCtx || !next) return;
      const prevMood = capturedCtx.tuning?.mood || 'auto';
      const prevFreq = capturedCtx.tuning?.freq || 'gentle';
      capturedCtx.tuning = { ...DEFAULT_TUNING, ...next };
      const t = capturedCtx.tuning;

      ctrl.configure({
        sleepEnabled: t.sleepEnabled,
        sleepSeconds: t.sleepSeconds,
        breathingEnabled: true,
      });

      if (!t.busyFx && (capturedCtx.level || capturedCtx.recoveryUntil)) {
        capturedCtx.resetActivity();
      }

      if (t.mood !== prevMood) {
        applyPermanentSunglasses(false);
        if (t.mood === 'calm') {
          capturedCtx.stopCool?.(false);
          capturedCtx.stopHappy?.(false);
          capturedCtx.stopLook?.();
          capturedCtx.stopSleep?.();
          capturedCtx.stopWake?.();
          capturedCtx.stopEggTimer?.();
          capturedCtx.resetActivity?.();
          capturedCtx.refreshEyes?.();
          capturedCtx.refreshStatus?.();
        } else if (t.mood === 'cool') {
          capturedCtx.stopHappy?.(false);
          capturedCtx.stopLook?.();
          capturedCtx.stopSleep?.();
          capturedCtx.stopWake?.();
          capturedCtx.stopEggTimer?.();
          capturedCtx.resetActivity?.();
          applyPermanentSunglasses(true);
          capturedCtx.refreshEyes?.();
          capturedCtx.renderBody?.();
        } else if (t.mood === 'happy') {
          capturedCtx.stopCool?.(false);
          capturedCtx.stopLook?.();
          capturedCtx.stopSleep?.();
          capturedCtx.stopWake?.();
          capturedCtx.stopEggTimer?.();
          capturedCtx.resetActivity?.();
          capturedCtx.startHappy?.();
          capturedCtx.refreshEyes?.();
        } else if (t.mood === 'sleep') {
          capturedCtx.stopCool?.(false);
          capturedCtx.stopHappy?.(false);
          capturedCtx.stopLook?.();
          capturedCtx.resetActivity?.();
          capturedCtx.startSleep?.();
        } else if (t.mood === 'auto') {
          capturedCtx.stopSleep?.();
          capturedCtx.stopWake?.();
          capturedCtx.refreshEyes?.();
          capturedCtx.queueLook?.();
          capturedCtx.queueEgg?.();
        }
      } else if (t.mood === 'cool') {
        applyPermanentSunglasses(true);
      } else if (t.freq !== prevFreq && t.mood === 'auto') {
        capturedCtx.stopEggTimer?.();
        capturedCtx.queueLook?.();
        capturedCtx.queueEgg?.();
      }
      ensureHandsVisible(capturedCtx);
    }

    const installed = global.ClawdExtraAccessories?.install(capturedCtx?.svg) || {};
    const extraAccessories = installed.accessories || {};
    const extraEyewear = installed.eyewear || {};
    let selectedAccessory = ctrl.getState().accessory.selected || 'none';
    let selectedEyewear = 'none';

    function syncEyewearVisibility() {
      const host = capturedCtx?.svg?.querySelector('#bongo-eyewear-layer');
      if (!host) return;
      const coolActive =
        (capturedCtx?.coolPhase && capturedCtx.coolPhase !== 'none') ||
        capturedCtx?.root?.dataset.cool === 'locked';
      // Hide custom eyewear while automatic/locked sunglasses vignette is showing so glasses never double-stack.
      host.setAttribute('display', coolActive ? 'none' : 'inline');
    }

    function setAccessory(id) {
      const target = id || 'none';
      for (const [key, entry] of Object.entries(extraAccessories)) {
        const show = key === target;
        entry.nodes.forEach((n) => n.setAttribute('display', show ? 'inline' : 'none'));
      }
      if (Object.hasOwn(extraAccessories, target)) {
        ctrl.restoreAccessory('none');
        if (capturedCtx?.root) capturedCtx.root.dataset.accessory = target;
      } else {
        ctrl.restoreAccessory(target);
      }
      selectedAccessory = target;
      ensureHandsVisible(capturedCtx);
      return true;
    }

    function setEyewear(id) {
      const target = id || 'none';
      for (const [key, entry] of Object.entries(extraEyewear)) {
        const show = key === target;
        entry.nodes.forEach((n) => n.setAttribute('display', show ? 'inline' : 'none'));
      }
      selectedEyewear = Object.hasOwn(extraEyewear, target) ? target : 'none';
      if (capturedCtx?.root) capturedCtx.root.dataset.eyewear = selectedEyewear;
      syncEyewearVisibility();
      return true;
    }

    const origClearAll = ctrl.clearAll;
    const origGetState = ctrl.getState;
    const origSetTuning = setTuning;

    return {
      ...ctrl,
      clearAll(opts) {
        const res = origClearAll(opts);
        ensureHandsVisible(capturedCtx);
        syncEyewearVisibility();
        return res;
      },
      getState() {
        const st = origGetState();
        return {
          ...st,
          accessory: { ...st.accessory, selected: selectedAccessory },
          eyewear: selectedEyewear,
        };
      },
      setAccessory,
      setEyewear,
      repairHands: () => {
        ensureHandsVisible(capturedCtx);
        syncEyewearVisibility();
      },
      setTuning(next) {
        origSetTuning(next);
        syncEyewearVisibility();
      },
      getTuning: () => ({ ...(capturedCtx?.tuning || DEFAULT_TUNING) }),
    };
  };
})(window);
