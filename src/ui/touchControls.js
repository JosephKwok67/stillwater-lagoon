/**
 * Mobile & Tablet Touch Virtual Joystick + Storybook Action Buttons (`src/ui/touchControls.js`).
 * Multi-touch pointer-event safe: left thumb smoothly steers boat or walks character,
 * right thumb taps context-aware [E] interact, holds Cast/Reel bobber, or opens Farm/Basket!
 */
export function createTouchControls({
  gameState,
  boat,
  playerController,
  interactionSystem,
  fishingSystem,
  water,
  onOpenBasket,
  onOpenFarm,
  isBusyModalOrSeq,
}) {
  const layerEl = document.getElementById('touch-controls-layer');
  const joyZoneEl = document.getElementById('touch-joy-zone');
  const joyKnobEl = document.getElementById('touch-joy-knob');
  const btnCast = document.getElementById('touch-btn-cast');
  const btnCastTxt = document.getElementById('touch-cast-text');
  const btnInteract = document.getElementById('touch-btn-interact');
  const btnInteractTxt = document.getElementById('touch-interact-text');
  const btnBasket = document.getElementById('touch-btn-basket');
  const btnFarm = document.getElementById('touch-btn-farm');
  const btnRun = document.getElementById('touch-btn-run');
  const settingButtons = document.querySelectorAll('.touch-mode-btn[data-touch-mode]');

  let activeJoyPointerId = null;
  let joyCenterX = 0;
  let joyCenterY = 0;
  const maxRadius = 42;
  let joyX = 0;
  let joyY = 0;
  let runToggle = false;
  let suppressed = false;
  let isEnabled = false;

  function detectCoarseTouch() {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const narrowTouch = (navigator.maxTouchPoints || 0) > 0 && window.innerWidth <= 1024;
    return Boolean(coarse || narrowTouch);
  }

  function applyVisibility() {
    const mode = gameState.data.settings?.touchControls || 'auto';
    settingButtons.forEach((b) => b.classList.toggle('active', b.dataset.touchMode === mode));
    isEnabled = mode === 'on' ? true : mode === 'off' ? false : detectCoarseTouch();
    const shouldShow = isEnabled && !suppressed;
    layerEl?.classList.toggle('hidden', !shouldShow);
    document.body.classList.toggle('touch-ui-active', shouldShow);
    if (!shouldShow) resetJoy();
  }

  function pushInput() {
    if (boat.setVirtualInput) {
      // Boat expects forward (+1 up => -joyY) and steer (+1 left => -joyX)
      boat.setVirtualInput(-joyX, -joyY);
    }
    if (playerController.setVirtualInput) {
      // Walker expects screen-relative (inX = right +1, inZ = down +1)
      playerController.setVirtualInput(joyX, joyY, runToggle);
    }
  }

  function resetJoy() {
    activeJoyPointerId = null;
    joyX = 0;
    joyY = 0;
    if (joyKnobEl) {
      joyKnobEl.style.transform = 'translate(-50%, -50%)';
    }
    joyZoneEl?.classList.remove('is-active');
    pushInput();
  }

  function updateJoyFromPoint(clientX, clientY) {
    const dx = clientX - joyCenterX;
    const dy = clientY - joyCenterY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const nx = dist > 2 ? (dx / dist) * (clamped / maxRadius) : 0;
    const ny = dist > 2 ? (dy / dist) * (clamped / maxRadius) : 0;
    // Small inner deadzone for cozy precision
    joyX = Math.abs(nx) < 0.12 ? 0 : nx;
    joyY = Math.abs(ny) < 0.12 ? 0 : ny;
    if (joyKnobEl) {
      const px = nx * maxRadius;
      const py = ny * maxRadius;
      joyKnobEl.style.transform = `translate(calc(-50% + ${px.toFixed(1)}px), calc(-50% + ${py.toFixed(1)}px))`;
    }
    pushInput();
  }

  joyZoneEl?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (activeJoyPointerId !== null) return;
    activeJoyPointerId = e.pointerId;
    joyZoneEl.setPointerCapture?.(e.pointerId);
    const rect = joyZoneEl.getBoundingClientRect();
    joyCenterX = rect.left + rect.width * 0.5;
    joyCenterY = rect.top + rect.height * 0.5;
    joyZoneEl.classList.add('is-active');
    updateJoyFromPoint(e.clientX, e.clientY);
  });

  joyZoneEl?.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activeJoyPointerId) return;
    e.preventDefault();
    updateJoyFromPoint(e.clientX, e.clientY);
  });

  const endJoy = (e) => {
    if (e.pointerId !== activeJoyPointerId) return;
    resetJoy();
  };
  joyZoneEl?.addEventListener('pointerup', endJoy);
  joyZoneEl?.addEventListener('pointercancel', endJoy);

  // Right-side big Cast / Reel hold button
  let castPointerId = null;
  btnCast?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (isBusyModalOrSeq && isBusyModalOrSeq()) return;
    castPointerId = e.pointerId;
    btnCast.setPointerCapture?.(e.pointerId);
    btnCast.classList.add('is-pressed');
    fishingSystem.onActionDown(water.addRipple);
  });
  const endCast = (e) => {
    if (castPointerId !== null && e.pointerId !== castPointerId) return;
    castPointerId = null;
    btnCast?.classList.remove('is-pressed');
    fishingSystem.onActionUp();
  };
  btnCast?.addEventListener('pointerup', endCast);
  btnCast?.addEventListener('pointercancel', endCast);

  btnInteract?.addEventListener('click', (e) => {
    e.preventDefault();
    if (isBusyModalOrSeq && isBusyModalOrSeq()) return;
    interactionSystem.trigger({ mode: gameState.data.playerMode });
  });

  btnBasket?.addEventListener('click', () => onOpenBasket?.());
  btnFarm?.addEventListener('click', () => onOpenFarm?.());
  btnRun?.addEventListener('click', () => {
    runToggle = !runToggle;
    btnRun.classList.toggle('active', runToggle);
    pushInput();
  });

  settingButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      gameState.setSetting('touchControls', btn.dataset.touchMode);
      applyVisibility();
    });
  });

  window.addEventListener('resize', applyVisibility);
  applyVisibility();

  return {
    applyVisibility,
    setSuppressed(flag) {
      const next = Boolean(flag);
      if (suppressed === next) return;
      suppressed = next;
      applyVisibility();
    },
    syncContext() {
      if (!isEnabled || suppressed) return;
      const activeTarget = interactionSystem.getActive();
      if (btnInteract) {
        btnInteract.disabled = !activeTarget;
        btnInteract.classList.toggle('has-target', Boolean(activeTarget));
      }
      if (btnInteractTxt) {
        if (activeTarget) {
          const raw =
            typeof activeTarget.getLabel === 'function'
              ? activeTarget.getLabel({ mode: gameState.data.playerMode })
              : activeTarget.label || '交互';
          btnInteractTxt.textContent = raw.split('·')[0].split('（')[0].trim().slice(0, 6) || '交互';
        } else {
          btnInteractTxt.textContent = '交互 E';
        }
      }
      if (btnCastTxt) {
        const ph = fishingSystem.state.phase;
        btnCastTxt.textContent =
          ph === 'charging'
            ? '松开抛竿'
            : ph === 'bite'
              ? '快提竿!'
              : ph === 'fighting'
                ? '按住收线'
                : ph === 'waiting'
                  ? '收竿'
                  : '抛竿';
      }
      if (btnRun) {
        btnRun.classList.toggle('hidden', gameState.data.playerMode !== 'walking');
      }
    },
  };
}
