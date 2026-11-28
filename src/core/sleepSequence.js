import * as THREE from 'three';
import { clamp } from '../noise.js';
import { WEATHER_LABELS } from './worldRng.js';

export const WEATHER_CYCLE = ['morning', 'sunny', 'sunset', 'night', 'overcast'];
export const WEATHER_NAMES = WEATHER_LABELS;

/**
 * Cozy Bed Sleeping Animation Sequence (Hop in -> Zzz breathing -> Starry Fade
 * -> Advance to Next Morning 07:00 -> Hop out -> Morning Postcard!).
 */
export function createSleepSequence({
  camera,
  town,
  playerAvatar,
  playerController,
  atmosphere,
  gameState,
  gameClock,
  syncWeatherUI,
  onWakeMorning,
}) {
  const sleepZzzEl = document.getElementById('sleep-zzz');
  const sleepOverlayEl = document.getElementById('sleep-overlay');
  const sleepOverlayTextEl = document.getElementById('sleep-overlay-text');

  const sleepSeq = {
    active: false,
    elapsed: 0,
    swappedDay: false,
    startPos: new THREE.Vector3(),
    bedPos: new THREE.Vector3(),
    wakePos: new THREE.Vector3(),
    bedYaw: 0,
    nextForecast: null,
  };

  const zzzProj = new THREE.Vector3();

  function start() {
    if (sleepSeq.active || !town.playerHome?.worldAnchors?.bedLie) return;
    sleepSeq.active = true;
    sleepSeq.elapsed = 0;
    sleepSeq.swappedDay = false;
    sleepSeq.nextForecast = null;
    sleepSeq.startPos.copy(playerController.walkerState.pos);
    sleepSeq.bedPos.copy(town.playerHome.worldAnchors.bedLie);
    sleepSeq.wakePos.copy(town.playerHome.worldAnchors.bedWake);
    sleepSeq.bedYaw = town.playerHome.rotY;

    playerController.clearKeys();
    const nextDay = gameState.data.day + 1;
    const tomorrow = gameClock ? gameClock.getTomorrowForecast() : null;
    if (sleepOverlayTextEl) {
      sleepOverlayTextEl.textContent = tomorrow
        ? `美美睡上一觉 · 静候第 ${nextDay} 天的清晨（预告：${tomorrow.dayWeatherLabel}）...`
        : `美美睡上一觉 · 静候第 ${nextDay} 天的清晨微光...`;
    }
  }

  function update(dt, elapsedTime) {
    if (!sleepSeq.active) return false;
    sleepSeq.elapsed += dt;
    const t = sleepSeq.elapsed;

    // Stage 1: Hop smoothly onto bed
    if (t < 0.45) {
      const p = clamp(t / 0.45, 0, 1);
      const arc = Math.sin(p * Math.PI) * 0.42;
      playerAvatar.root.position.set(
        THREE.MathUtils.lerp(sleepSeq.startPos.x, sleepSeq.bedPos.x, p),
        THREE.MathUtils.lerp(sleepSeq.startPos.y, sleepSeq.bedPos.y, p) + arc,
        THREE.MathUtils.lerp(sleepSeq.startPos.z, sleepSeq.bedPos.z, p)
      );
      playerAvatar.root.rotation.y = sleepSeq.bedYaw;
      playerAvatar.updateAnimation('Board_Boat', dt, elapsedTime, { progress: p });
      return true;
    }

    // Stage 2: Peaceful sleep + Zzz + twilight curtain fade -> advance to next morning!
    if (t < 2.2) {
      playerAvatar.root.position.copy(sleepSeq.bedPos);
      playerAvatar.root.rotation.y = sleepSeq.bedYaw;
      playerAvatar.updateAnimation('Sleep_Bed', dt, elapsedTime);

      if (sleepZzzEl) {
        zzzProj.set(sleepSeq.bedPos.x, sleepSeq.bedPos.y + 0.62, sleepSeq.bedPos.z - 0.15);
        zzzProj.project(camera);
        const sx = (zzzProj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-zzzProj.y * 0.5 + 0.5) * window.innerHeight;
        sleepZzzEl.style.left = `${sx.toFixed(1)}px`;
        sleepZzzEl.style.top = `${sy.toFixed(1)}px`;
        sleepZzzEl.classList.remove('hidden');
      }

      if (t >= 0.85 && t < 1.82) {
        sleepOverlayEl?.classList.remove('hidden');
        requestAnimationFrame(() => sleepOverlayEl?.classList.add('visible'));
      }

      if (t >= 1.38 && !sleepSeq.swappedDay) {
        sleepSeq.swappedDay = true;
        if (gameClock) {
          const res = gameClock.advanceToNextMorning();
          sleepSeq.nextForecast = res.forecast;
          atmosphere.applyPreset(res.weather);
          syncWeatherUI(res.weather);
        } else {
          atmosphere.applyPreset('morning');
          syncWeatherUI('morning');
          gameState.setWeather('morning', true);
        }
      }

      if (t >= 1.80) {
        sleepOverlayEl?.classList.remove('visible');
      }
      return true;
    }

    // Stage 3: Hop out of bed onto rug
    sleepZzzEl?.classList.add('hidden');
    if (t < 2.66) {
      const p = clamp((t - 2.2) / 0.46, 0, 1);
      const arc = Math.sin(p * Math.PI) * 0.36;
      playerAvatar.root.position.set(
        THREE.MathUtils.lerp(sleepSeq.bedPos.x, sleepSeq.wakePos.x, p),
        THREE.MathUtils.lerp(sleepSeq.bedPos.y, sleepSeq.wakePos.y, p) + arc,
        THREE.MathUtils.lerp(sleepSeq.bedPos.z, sleepSeq.wakePos.z, p)
      );
      playerAvatar.root.rotation.y = sleepSeq.bedYaw + Math.PI * 0.35;
      playerAvatar.updateAnimation('Board_Boat', dt, elapsedTime, { progress: p });
      return true;
    }

    sleepSeq.active = false;
    sleepOverlayEl?.classList.add('hidden');
    playerController.walkerState.pos.copy(sleepSeq.wakePos);
    playerController.walkerState.yaw = sleepSeq.bedYaw + Math.PI * 0.35;
    playerAvatar.root.position.copy(sleepSeq.wakePos);

    if (onWakeMorning) {
      onWakeMorning(sleepSeq.nextForecast);
    }
    return false;
  }

  return {
    start,
    update,
    isActive: () => sleepSeq.active,
  };
}
