import { PORTRAITS, MORNING_POSTCARD_ARTS, getFishIconUrl } from '../core/assetRegistry.js';
import { getStoryChapterForDay } from '../data/mainStoryArc.js';

/**
 * Cozy Watercolor Storybook Day-Cycle Cards:
 *  1. Morning Postcard (早安明信片) — today's deterministic weather, hot high-price fish,
 *     active lagoon fish-run rumor, and a daily village neighbor greeting!
 *  2. Bedtime Summary Card (睡前结算卡) — today's haul, biggest fish, earned coins/echo,
 *     plus tomorrow's forecast hook ("再玩一天就睡")!
 */
export function createDayCycleModals({ gameState, gameClock, farmSystem, specMap, eventBus, onConfirmSleep }) {
  const postcardEl = document.getElementById('morning-postcard-modal');
  const postcardBannerImgEl = document.getElementById('postcard-season-art');
  const postcardDayEl = document.getElementById('postcard-day-stamp');
  const postcardWeatherEl = document.getElementById('postcard-weather-badge');
  const postcardHotEl = document.getElementById('postcard-hot-fish');
  const postcardRumorEl = document.getElementById('postcard-run-rumor');
  const postcardFarmRowEl = document.getElementById('postcard-farm-row');
  const postcardFarmTextEl = document.getElementById('postcard-farm-text');
  const postcardSeasonTextEl = document.getElementById('postcard-season-text');
  const postcardFestivalRowEl = document.getElementById('postcard-festival-row');
  const postcardFestivalTextEl = document.getElementById('postcard-festival-text');
  const btnClaimFestival = document.getElementById('btn-claim-festival');
  const postcardPortraitEl = document.getElementById('postcard-npc-portrait');
  const postcardStoryBadgeEl = document.getElementById('postcard-story-badge');
  const postcardSpeakerEl = document.getElementById('postcard-npc-name');
  const postcardQuoteEl = document.getElementById('postcard-npc-quote');
  const postcardStoryHintEl = document.getElementById('postcard-story-hint');
  const postcardCtaLabelEl = document.getElementById('postcard-cta-label');
  const btnClosePostcard = document.getElementById('btn-close-postcard');

  const bedtimeEl = document.getElementById('bedtime-summary-modal');
  const bedtimeTitleEl = document.getElementById('bedtime-title');
  const bedtimeStatsEl = document.getElementById('bedtime-stats-grid');
  const bedtimeBestWrapEl = document.getElementById('bedtime-best-wrap');
  const bedtimeBestImgEl = document.getElementById('bedtime-best-img');
  const bedtimeBestTextEl = document.getElementById('bedtime-best-text');
  const bedtimeTomorrowEl = document.getElementById('bedtime-tomorrow-preview');
  const btnBedSleep = document.getElementById('btn-bedtime-sleep');
  const btnBedStay = document.getElementById('btn-bedtime-stay');

  let openKind = null; // null | 'postcard' | 'bedtime'

  function openMorningPostcard(forecast = null) {
    if (!postcardEl) return;
    const f = forecast || gameClock.getTodayForecast();
    openKind = 'postcard';

    const islandName = gameState.data.islandName || '静水泻湖';
    if (postcardBannerImgEl) {
      const seasonId = f.season?.seasonId || 'spring';
      postcardBannerImgEl.src = MORNING_POSTCARD_ARTS[seasonId] || MORNING_POSTCARD_ARTS.spring;
    }
    if (postcardDayEl) {
      const s = f.season;
      postcardDayEl.textContent = s
        ? `${islandName} · ${s.icon} ${s.dateBadgeZh}`
        : `${islandName} · 第 ${f.day} 天`;
    }
    if (postcardCtaLabelEl) {
      postcardCtaLabelEl.innerHTML = `出发去${islandName}！ <em>Space / Enter</em>`;
    }
    if (postcardWeatherEl) {
      const icon = f.weatherIcon || (f.dayWeather === 'overcast' ? '☁️' : '☀️');
      postcardWeatherEl.textContent = `${icon} ${f.dayWeatherLabel}`;
    }
    if (postcardSeasonTextEl && f.weatherMeta) {
      postcardSeasonTextEl.textContent = `🌾 ${f.weatherMeta.farmHintZh} · ⛵ ${f.weatherMeta.tradeHintZh}`;
    }
    if (postcardFestivalRowEl && postcardFestivalTextEl) {
      if (f.isFestivalDay && f.festival) {
        const claimed = Boolean(gameState.data.festivals?.participatedDays?.[`d${f.day}_${f.festival.id}`]);
        postcardFestivalTextEl.textContent = `「${f.festival.nameZh}」— ${f.festival.descZh}`;
        if (btnClaimFestival) {
          btnClaimFestival.dataset.festivalId = f.festival.id;
          btnClaimFestival.dataset.festivalDay = String(f.day);
          btnClaimFestival.disabled = claimed;
          btnClaimFestival.textContent = claimed
            ? '✅ 已领取今日庆典徽章与装饰章'
            : `🎁 领取「${f.festival.nameZh}」徽章 + 1 装饰章`;
        }
        postcardFestivalRowEl.classList.remove('hidden');
      } else {
        postcardFestivalRowEl.classList.add('hidden');
      }
    }
    if (postcardHotEl) {
      postcardHotEl.textContent = f.hotNames.length ? f.hotNames.join(' · ') : '静水锦鲤';
    }
    if (postcardRumorEl) {
      postcardRumorEl.textContent = `「${f.featured.nameZh}」今日在${f.zoneHint}格外活跃（推荐：${f.baitHint}）`;
    }
    if (postcardFarmRowEl && postcardFarmTextEl && farmSystem) {
      const fSum = farmSystem.getSummary();
      if (fSum.ripeCount > 0 || fSum.needsWaterCount > 0) {
        const parts = [];
        if (fSum.ripeCount > 0) parts.push(`✨ 有 ${fSum.ripeCount} 格作物成熟可以收获啦`);
        if (fSum.needsWaterCount > 0) parts.push(`💧 有 ${fSum.needsWaterCount} 格幼苗正等待清晨浇水`);
        postcardFarmTextEl.textContent = parts.join(' · ');
        postcardFarmRowEl.classList.remove('hidden');
      } else {
        postcardFarmRowEl.classList.add('hidden');
      }
    }
    const storyChapter = getStoryChapterForDay(f.day, islandName);
    if (storyChapter) {
      if (postcardPortraitEl) {
        const pSet = PORTRAITS[storyChapter.speakerId] || PORTRAITS.npc_lighthouse;
        postcardPortraitEl.src = pSet[storyChapter.mood] || pSet.happy || pSet.neutral;
      }
      if (postcardStoryBadgeEl) {
        postcardStoryBadgeEl.textContent = `📖 静水七日手账 · ${storyChapter.chapterBadge}`;
        postcardStoryBadgeEl.classList.remove('hidden');
      }
      if (postcardSpeakerEl) {
        postcardSpeakerEl.textContent = `「${storyChapter.title}」· ${storyChapter.speakerName}`;
      }
      if (postcardQuoteEl) postcardQuoteEl.textContent = `“${storyChapter.letter}”`;
      if (postcardStoryHintEl) {
        postcardStoryHintEl.textContent = `🧭 ${storyChapter.gentleHint}`;
        postcardStoryHintEl.classList.remove('hidden');
      }
    } else {
      if (postcardPortraitEl) {
        const pSet = PORTRAITS[f.quote.speakerId] || PORTRAITS.npc_market;
        postcardPortraitEl.src = pSet[f.quote.mood] || pSet.happy || pSet.neutral;
      }
      postcardStoryBadgeEl?.classList.add('hidden');
      postcardStoryHintEl?.classList.add('hidden');
      if (postcardSpeakerEl) postcardSpeakerEl.textContent = `来自 ${f.quote.speakerName} 的清晨问候`;
      if (postcardQuoteEl) postcardQuoteEl.textContent = `“${f.quote.text}”`;
    }

    bedtimeEl?.classList.add('hidden');
    postcardEl.classList.remove('hidden');
    gameState.markPostcardShown(f.day);
    eventBus.emit('ui:cardOpen', { kind: 'postcard', day: f.day });
  }

  function openBedtimeSummary() {
    if (!bedtimeEl) {
      if (onConfirmSleep) onConfirmSleep();
      return;
    }
    openKind = 'bedtime';
    const sum = gameState.getDailySummarySnapshot();
    const tomorrow = gameClock.getTomorrowForecast();

    if (bedtimeTitleEl) bedtimeTitleEl.textContent = `第 ${sum.day} 天 · 渔村夜话小结`;
    if (bedtimeStatsEl) {
      bedtimeStatsEl.innerHTML = `
        <div class="summary-stat"><span>今日钓获</span><b>${sum.caughtCount} 条</b></div>
        <div class="summary-stat"><span>温柔放生</span><b>${sum.releasedCount} 条</b></div>
        <div class="summary-stat"><span>今日贝币</span><b>+${sum.coinsEarned}</b></div>
        <div class="summary-stat"><span>放生回响</span><b>+${sum.echoEarned}</b></div>
        <div class="summary-stat"><span>图鉴进度</span><b>${sum.dexCount} / ${specMap?.size || 35}</b></div>
        <div class="summary-stat"><span>新增鱼种</span><b>${sum.newSpecies.length} 种</b></div>
      `;
    }

    if (bedtimeBestWrapEl && bedtimeBestTextEl) {
      if (sum.biggest && sum.biggest.speciesId) {
        const sp = specMap.get(sum.biggest.speciesId);
        const iconUrl = sp ? getFishIconUrl(sp.id, sp) : null;
        if (bedtimeBestImgEl && iconUrl) {
          bedtimeBestImgEl.src = iconUrl;
          bedtimeBestImgEl.classList.remove('hidden');
        }
        bedtimeBestTextEl.textContent = `今日最大渔获：${sp?.nameZh || sum.biggest.speciesId}（${sum.biggest.lengthCm} cm · ${sum.biggest.grade}）`;
        bedtimeBestWrapEl.classList.remove('hidden');
      } else {
        bedtimeBestWrapEl.classList.add('hidden');
      }
    }

    if (bedtimeTomorrowEl) {
      bedtimeTomorrowEl.textContent = `💌 第 ${tomorrow.day} 天预告：${tomorrow.tomorrowLine}`;
    }

    postcardEl?.classList.add('hidden');
    bedtimeEl.classList.remove('hidden');
    eventBus.emit('ui:cardOpen', { kind: 'bedtime', day: sum.day });
  }

  function close() {
    if (!openKind) return;
    openKind = null;
    postcardEl?.classList.add('hidden');
    bedtimeEl?.classList.add('hidden');
  }

  btnClosePostcard?.addEventListener('click', close);
  btnClaimFestival?.addEventListener('click', () => {
    const fId = btnClaimFestival.dataset.festivalId;
    const fDay = Number(btnClaimFestival.dataset.festivalDay) || gameState.data.day;
    if (!fId) return;
    const res = gameState.claimFestivalBadge(fId, fDay);
    if (res.ok) {
      btnClaimFestival.disabled = true;
      btnClaimFestival.textContent = '✅ 已领取今日庆典徽章与装饰章';
      eventBus.emit('ui:toast', {
        text: `🎉 庆典纪念章已收入手账，并获赠 +1 街区装饰章！`,
        portrait: 'npc_mayor',
        mood: 'happy',
      });
    }
  });
  btnBedStay?.addEventListener('click', close);
  btnBedSleep?.addEventListener('click', () => {
    close();
    if (onConfirmSleep) onConfirmSleep();
  });

  // Allow clicking backdrop to dismiss casually
  postcardEl?.addEventListener('click', (e) => {
    if (e.target === postcardEl) close();
  });
  bedtimeEl?.addEventListener('click', (e) => {
    if (e.target === bedtimeEl) close();
  });

  return {
    isOpen: () => openKind !== null,
    getOpenKind: () => openKind,
    openMorningPostcard,
    openBedtimeSummary,
    close,
    confirmActive() {
      if (openKind === 'postcard') {
        close();
        return true;
      }
      if (openKind === 'bedtime') {
        close();
        if (onConfirmSleep) onConfirmSleep();
        return true;
      }
      return false;
    },
  };
}
