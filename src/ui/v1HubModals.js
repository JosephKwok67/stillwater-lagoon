import {
  PORTRAITS,
  FESTIVAL_BADGE_ICONS,
  STORY_PLATES,
  NPC_KEEPSAKE_ICONS,
  RELIC_ICONS,
  getFishIconUrl,
} from '../core/assetRegistry.js';
import { getSpeciesEcology } from '../data/speciesEcology.js';
import { SEASON_SPECS, SEASON_ORDER } from '../systems/seasonSystem.js';
import { MAIN_STORY_CHAPTERS, getUnlockedStoryChapters } from '../data/mainStoryArc.js';

/**
 * v1.0 Village Hub (Noticeboard Daily Requests / Lagoon Restoration / NPC Friendship)
 * + Collectible Marine Ecology Card Modal + Fish Compendium Milestone Strip!
 */
export function createV1HubModals({
  gameState,
  systems,
  specMap,
  eventBus,
  playerController,
  showToast,
}) {
  const hubModalEl = document.getElementById('village-hub-modal');
  const hubTitleEl = document.getElementById('hub-title');
  const hubBodyEl = document.getElementById('hub-body');
  const hubTabs = document.querySelectorAll('.hub-tab-btn[data-hub-tab]');
  const btnCloseHub = document.getElementById('btn-close-hub');
  const btnOpenHub = document.getElementById('btn-open-hub');
  const hubBadgeDot = document.getElementById('hub-badge-dot');

  const ecoModalEl = document.getElementById('ecology-card-modal');
  const ecoRibbonEl = document.getElementById('eco-card-ribbon');
  const ecoImgEl = document.getElementById('eco-card-img');
  const ecoNameZhEl = document.getElementById('eco-card-name-zh');
  const ecoNameEnEl = document.getElementById('eco-card-name-en');
  const ecoZonePillEl = document.getElementById('eco-card-zone-pill');
  const ecoMetaGridEl = document.getElementById('eco-card-meta-grid');
  const ecoTraitEl = document.getElementById('eco-card-trait');
  const ecoFactEl = document.getElementById('eco-card-fact');
  const ecoRecordEl = document.getElementById('eco-card-record');
  const ecoQuestNoteEl = document.getElementById('eco-card-quest-note');
  const btnCloseEco = document.getElementById('btn-close-eco');

  const dexBarEl = document.getElementById('dex-milestones-bar');

  let hubOpen = false;
  let ecoOpen = false;
  let activeTab = 'requests';
  let activeAchievementChapter = 'ALL';
  let compendiumModPromise = null;

  function updateNotificationBadges() {
    if (!hubBadgeDot) return;
    const readyReqs = systems.dailyRequests.getReadyCount();
    const readyRest = systems.lagoonRestoration.hasUpgradeReady() ? 1 : 0;
    const total = readyReqs + readyRest;
    hubBadgeDot.textContent = total > 0 ? String(total) : '';
    hubBadgeDot.classList.toggle('hidden', total === 0);
  }

  function renderDexMilestonesBar() {
    if (!dexBarEl) return;
    const list = systems.dexRewards.getMilestoneStatuses();
    const unlocked = systems.dexRewards.getUnlockedCount();
    const nextClaim = list.find((m) => m.claimable);
    const nextGoal = nextClaim || list.find((m) => !m.claimed) || list[list.length - 1];
    const totalSpecies = Math.max(25, specMap?.size || 35);
    const pct = Math.min(100, Math.round((unlocked / totalSpecies) * 100));

    dexBarEl.innerHTML = '';
    const top = document.createElement('div');
    top.className = 'dex-ms-top';
    top.innerHTML = `
      <span>图鉴收录 <b>${unlocked} / ${totalSpecies}</b></span>
      <span class="dex-ms-next">${nextGoal ? `${nextGoal.badge}（${Math.min(unlocked, nextGoal.target)}/${nextGoal.target}）` : ''}</span>
    `;
    const track = document.createElement('div');
    track.className = 'dex-ms-track';
    track.innerHTML = `<div class="dex-ms-fill" style="width:${pct}%"></div>`;
    dexBarEl.append(top, track);

    if (nextClaim) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dex-claim-btn';
      btn.textContent = `🎁 领取「${nextClaim.title}」奖励 (+${nextClaim.rewardCoins} 贝币 & ${nextClaim.rewardBait.nameZh}×${nextClaim.rewardBait.qty})`;
      btn.addEventListener('click', () => {
        systems.dexRewards.claimMilestone(nextClaim.id);
        renderDexMilestonesBar();
      });
      dexBarEl.appendChild(btn);
    }
  }

  function openEcologyCard(speciesId, extra = null) {
    const sp = specMap.get(speciesId);
    if (!sp || !ecoModalEl) return;
    const eco = getSpeciesEcology(speciesId);
    const iconUrl = getFishIconUrl(speciesId, sp);
    const dex = gameState.data.fishDex?.[speciesId];

    ecoOpen = true;
    if (ecoRibbonEl) {
      ecoRibbonEl.textContent = extra?.isQuestTurnIn
        ? `🎉 ${extra.npcName || '海伯'}生态悬赏完成 · 奖励 +${extra.rewardCoins || 0} 贝币`
        : '📖 静水泻湖 · 海洋生态典藏卡';
    }
    if (ecoImgEl && iconUrl) {
      ecoImgEl.src = iconUrl;
      ecoImgEl.alt = sp.nameZh;
    }
    if (ecoNameZhEl) ecoNameZhEl.textContent = sp.nameZh;
    if (ecoNameEnEl) ecoNameEnEl.textContent = `${sp.nameEn} · ${sp.category}`;
    if (ecoZonePillEl) {
      ecoZonePillEl.textContent = `${eco.zoneInfo.icon} ${eco.zoneInfo.nameZh}（${eco.zoneInfo.depthLabel}）`;
      ecoZonePillEl.style.background = `${eco.zoneInfo.color}26`;
      ecoZonePillEl.style.borderColor = `${eco.zoneInfo.color}88`;
    }
    if (ecoMetaGridEl) {
      ecoMetaGridEl.innerHTML = `
        <div class="eco-meta-chip"><span>真实栖息水深</span><b>${eco.realDepthZh}</b></div>
        <div class="eco-meta-chip"><span>常见活跃时段</span><b>${eco.activeTimeZh}</b></div>
        <div class="eco-meta-chip"><span>偏好鱼饵</span><b>${eco.preferredBait}</b></div>
      `;
    }
    if (ecoTraitEl) ecoTraitEl.textContent = `外观与习性特征：${eco.traitClue}。`;
    if (ecoFactEl) ecoFactEl.textContent = eco.scienceFact;

    if (ecoRecordEl) {
      if (dex && dex.caughtCount > 0) {
        ecoRecordEl.textContent = `我的图鉴纪录：已收获 ${dex.caughtCount} 条 · 最大体长 ${dex.maxLengthCm} cm · 最高品级「${dex.bestGrade}」`;
      } else {
        ecoRecordEl.textContent = `尚未亲自钓获 · 快划船前往「${eco.zoneInfo.nameZh}」试试${eco.preferredBait}吧！`;
      }
    }

    if (ecoQuestNoteEl) {
      if (extra?.isQuestTurnIn) {
        ecoQuestNoteEl.textContent = `“太棒了！你准确识破线索带回了「${sp.nameZh}」，这份生态科普卡就收录进你的静水手账啦！”`;
        ecoQuestNoteEl.classList.remove('hidden');
      } else {
        ecoQuestNoteEl.classList.add('hidden');
      }
    }

    ecoModalEl.classList.remove('hidden');
    eventBus.emit('ui:cardOpen', { kind: 'ecology', speciesId });
  }

  function closeEcologyCard() {
    if (!ecoOpen) return;
    ecoOpen = false;
    ecoModalEl?.classList.add('hidden');
  }

  function renderHubContent() {
    if (!hubBodyEl) return;
    hubTabs.forEach((b) => b.classList.toggle('active', b.dataset.hubTab === activeTab));
    hubBodyEl.innerHTML = '';

    if (activeTab === 'requests') {
      if (hubTitleEl) hubTitleEl.textContent = `渔村公告板 · 第 ${gameState.data.day} 天每日委托`;

      // Daily Fish-Run Spotlight Banner
      const run = systems.fishRun.getActiveRun();
      if (run) {
        const runBanner = document.createElement('div');
        runBanner.className = 'hub-run-banner';
        runBanner.innerHTML = `
          <div><b>✨ 今日活跃渔汛：${run.speciesName}</b>（${run.zoneIcon} ${run.zoneName}）</div>
          <div class="hub-run-sub">湖面金色微光圈处咬钩率大幅提升 · 推荐鱼饵：${run.baitHint}</div>
        `;
        hubBodyEl.appendChild(runBanner);
      }

      // v3.0.0 Collapsible 7-Day Warm Main Story Journal (re-readable anytime!)
      const unlockedChapters = getUnlockedStoryChapters(gameState.data.day, gameState.data.islandName);
      if (unlockedChapters.length > 0) {
        const journal = document.createElement('details');
        journal.className = 'story-journal-box';
        const latest = unlockedChapters[unlockedChapters.length - 1];
        journal.innerHTML = `
          <summary class="story-journal-summary">
            <span>📖 静水七日初逢手账（已解锁 <b>${unlockedChapters.length}/${MAIN_STORY_CHAPTERS.length}</b> 章 · 最新：${latest.title}）</span>
            <span class="story-journal-toggle">展开重温 ▾</span>
          </summary>
          <div class="story-journal-list">
            ${unlockedChapters
              .map((ch) => {
                const plate = STORY_PLATES[ch.id];
                return `
              <div class="story-journal-item">
                ${plate ? `<img class="story-plate-img" src="${plate}" alt="${ch.title}" loading="lazy" />` : ''}
                <div class="story-journal-head">
                  <span class="story-journal-day">Day ${ch.day}</span>
                  <b>${ch.chapterBadge} · ${ch.title}</b>
                  <span class="story-journal-speaker">${ch.speakerName}</span>
                </div>
                <div class="story-journal-letter">“${ch.letter}”</div>
              </div>
            `;
              })
              .join('')}
          </div>
          <div class="story-relics-strip">
            <div class="story-relics-title">🧭 静水海图秘藏残片与旧港信物</div>
            <div class="story-relics-grid">
              ${RELIC_ICONS.map(
                (r) => `<div class="story-relic-chip" title="${r.nameZh}"><img src="${r.icon}" alt="${r.nameZh}" loading="lazy" /><span>${r.nameZh}</span></div>`
              ).join('')}
            </div>
          </div>
        `;
        hubBodyEl.appendChild(journal);
      }

      const inv = gameState.data.inventory;
      const reqs = systems.dailyRequests.getTodayRequests();
      for (const req of reqs) {
        const ready = !req.completed && req.canDeliver(inv);
        const card = document.createElement('div');
        card.className = `hub-req-card ${req.completed ? 'done' : ready ? 'ready' : ''}`;
        const pSrc = PORTRAITS[req.npcId]?.happy || PORTRAITS.npc_market.happy;

        const rewardText = `+${req.rewardCoins} 贝币 · ❤️+${req.rewardFriendship}${
          req.rewardBait ? ` · ${req.rewardBait.nameZh}×${req.rewardBait.qty}` : ''
        }${req.slot === 'ecology' ? ' · 📖 科普鱼卡' : ''}`;

        card.innerHTML = `
          <div class="hub-req-head">
            <img class="hub-req-avatar" src="${pSrc}" alt="${req.npcName}" />
            <div class="hub-req-title-wrap">
              <div class="hub-req-tags">
                <span class="hub-tag tag-${req.slot}">${req.tag}</span>
                <span class="hub-zone-tag">${req.zoneLabel}</span>
              </div>
              <div class="hub-req-title">${req.title}</div>
            </div>
          </div>
          <div class="hub-req-desc">${req.description}</div>
          <div class="hub-req-foot">
            <span class="hub-req-reward">报酬：${rewardText}</span>
          </div>
        `;

        const foot = card.querySelector('.hub-req-foot');
        if (req.completed) {
          const doneBtn = document.createElement('span');
          doneBtn.className = 'hub-done-pill';
          doneBtn.textContent = '已完成 ✓';
          foot.appendChild(doneBtn);
          if (req.slot === 'ecology' && req.targetSpeciesId) {
            const viewBtn = document.createElement('button');
            viewBtn.type = 'button';
            viewBtn.className = 'hub-action-btn subtle';
            viewBtn.textContent = '重看科普卡';
            viewBtn.addEventListener('click', () => openEcologyCard(req.targetSpeciesId));
            foot.appendChild(viewBtn);
          }
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `hub-action-btn ${ready ? 'primary' : 'disabled'}`;
          btn.textContent = ready
            ? req.slot === 'cozy'
              ? '领取谢礼'
              : '交付渔获'
            : req.progressText
              ? `进度 ${req.progressText}`
              : '去对应水域垂钓';
          btn.disabled = !ready;
          btn.addEventListener('click', () => {
            const res = systems.dailyRequests.deliverRequest(req.id);
            if (!res.ok) {
              showToast({ text: res.reason, portrait: req.npcId, mood: 'neutral' });
            } else {
              renderHubContent();
              updateNotificationBadges();
            }
          });
          foot.appendChild(btn);
        }
        hubBodyEl.appendChild(card);
      }
    } else if (activeTab === 'restoration') {
      const curLv = systems.lagoonRestoration.getCurrentLevel();
      if (hubTitleEl) hubTitleEl.textContent = `修复静水泻湖 · 当前 Lv.${curLv} / 4`;

      const echoBar = document.createElement('div');
      echoBar.className = 'hub-echo-banner';
      echoBar.innerHTML = `
        <span>🌿 当前拥有放生回响灵气：<b>${gameState.data.echoPoints}</b></span>
        <span class="hub-run-sub">钓起鱼后选择「温柔放生」即可积攒回响，让静水绽放睡莲与漫天萤火！</span>
      `;
      hubBodyEl.appendChild(echoBar);

      for (const st of systems.lagoonRestoration.getStageList()) {
        const card = document.createElement('div');
        card.className = `hub-stage-card ${st.unlocked ? 'unlocked' : st.isNext ? 'next' : 'locked'}`;
        card.innerHTML = `
          <div class="hub-stage-left">
            <div class="hub-stage-icon">${st.icon}</div>
            <div>
              <div class="hub-req-title">Lv.${st.level} · ${st.title}</div>
              <div class="hub-req-desc">${st.summary}</div>
              <div class="hub-stage-effect">世界变化：${st.worldEffectZh}</div>
            </div>
          </div>
        `;
        const right = document.createElement('div');
        right.className = 'hub-stage-right';
        if (st.unlocked) {
          right.innerHTML = '<span class="hub-done-pill">已绽放 ✓</span>';
        } else if (st.isNext) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `hub-action-btn ${st.canUpgrade ? 'primary' : 'disabled'}`;
          btn.textContent = st.canUpgrade ? `✨ 注入 ${st.costEcho} 回响` : `需 ${st.costEcho} 回响`;
          btn.disabled = !st.canUpgrade;
          btn.addEventListener('click', () => {
            const res = systems.lagoonRestoration.upgradeNextStage();
            if (!res.ok) {
              showToast({ text: res.reason, portrait: 'npc_lighthouse', mood: 'neutral' });
            } else {
              renderHubContent();
              updateNotificationBadges();
            }
          });
          right.appendChild(btn);
        } else {
          right.innerHTML = `<span class="hub-locked-pill">需先解锁 Lv.${st.level - 1}</span>`;
        }
        card.appendChild(right);
        hubBodyEl.appendChild(card);
      }

      // v2.5 Four-Season Festival Commemorative Badge Shelf (Codex Batch A enamel badges!)
      const claimedFest = new Set(gameState.data.festivals?.claimedBadges || []);
      const festBox = document.createElement('div');
      festBox.className = 'hub-festival-shelf';
      festBox.innerHTML = `
        <div class="hub-req-title">🏅 静水四季庆典纪念徽章（${claimedFest.size} / 4）</div>
        <div class="hub-run-sub">每季第 28 天为全岛盛大庆典日，参加庆典即可永久点亮对应金边釉面徽章！</div>
        <div class="hub-festival-grid">
          ${SEASON_ORDER.map((sid) => {
            const sp = SEASON_SPECS[sid];
            const unlocked = claimedFest.has(sp.festivalId);
            const iconSrc = FESTIVAL_BADGE_ICONS[sp.festivalId];
            return `
              <div class="hub-festival-card ${unlocked ? 'unlocked' : 'locked'}">
                <img src="${iconSrc}" alt="${sp.festivalNameZh}" class="hub-festival-img" />
                <div class="hub-festival-name">${sp.festivalNameZh}</div>
                <div class="hub-festival-sub">${sp.shortZh} 28 日 · ${unlocked ? '已点亮 ✓' : '待庆典解锁'}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      hubBodyEl.appendChild(festBox);

      // v2.7.0: 3-Stage 3D Living Underwater Coral Reef, 3-Day Sea Blessings & 8 Plaza Pedestal Seasonal Skins!
      const ltEco = systems.longTermEcology;
      if (ltEco) {
        const coralStage = ltEco.getCoralStage();
        const haveEcho = Number(gameState.data.echoPoints) || 0;
        const coralBox = document.createElement('div');
        coralBox.className = 'hub-festival-shelf hub-v27-box';
        coralBox.innerHTML = `
          <div class="hub-req-title">🪸 南湾 3D 活体珊瑚礁培育（当前 Stage ${coralStage} / 3）</div>
          <div class="hub-run-sub">用放生回响在南湾水底培育实景彩色珊瑚礁群，满级于星夜泛起柔和荧光，并每日清晨自动回馈回响！</div>
          <div class="hub-coral-grid">
            ${ltEco.CORAL_REEF_STAGES.map((cs) => {
              const done = coralStage >= cs.stage;
              const isNext = coralStage + 1 === cs.stage;
              const canDo = isNext && haveEcho >= cs.costEcho;
              return `
                <div class="hub-coral-card ${done ? 'unlocked' : isNext ? 'next' : 'locked'}">
                  <div class="hub-coral-head">
                    <b>${cs.icon} Stage ${cs.stage} · ${cs.titleZh}</b>
                    <span class="${done ? 'hub-done-pill' : 'hub-locked-pill'}">${done ? '已繁盛 ✓' : `${cs.costEcho} 回响`}</span>
                  </div>
                  <div class="hub-req-desc">${cs.summaryZh}</div>
                  <div class="hub-stage-effect">${cs.perkZh}</div>
                  ${
                    isNext
                      ? `<button type="button" class="hub-action-btn ${canDo ? 'primary' : 'disabled'}" data-lt-act="cultivate-coral" ${canDo ? '' : 'disabled'}>${canDo ? `🪸 注入 ${cs.costEcho} 回响培育` : `还差 ${cs.costEcho - haveEcho} 回响`}</button>`
                      : ''
                  }
                </div>`;
            }).join('')}
          </div>
        `;
        coralBox.addEventListener('click', (ev) => {
          const btn = ev.target.closest('[data-lt-act="cultivate-coral"]');
          if (!btn) return;
          const res = ltEco.cultivateCoralReef();
          if (!res.ok) showToast({ text: res.reason, portrait: 'npc_lighthouse', mood: 'neutral' });
          else {
            showToast({ text: `🪸 南湾水底已绽放「${res.spec.titleZh}」！快划船俯瞰清澈海床吧！`, portrait: 'npc_lighthouse', mood: 'happy' });
            renderHubContent();
            updateNotificationBadges();
          }
        });
        hubBodyEl.appendChild(coralBox);

        // Sea Blessings (3-day echo blessings)
        const activeBless = ltEco.getActiveBlessing(gameState.data.day || 1);
        const blessBox = document.createElement('div');
        blessBox.className = 'hub-festival-shelf hub-v27-box';
        blessBox.innerHTML = `
          <div class="hub-req-title">✨ 静水海域祝福（3 日灵气祈福${activeBless ? ` · 当前生效：${activeBless.icon} ${activeBless.nameZh}（余 ${activeBless.daysLeft} 日）` : ''}）</div>
          <div class="hub-bless-grid">
            ${ltEco.SEA_BLESSINGS.map((b) => {
              const isOn = activeBless?.id === b.id;
              const canPray = haveEcho >= b.costEcho && !(isOn && activeBless.daysLeft >= 3);
              return `
                <div class="hub-coral-card ${isOn ? 'unlocked' : ''}">
                  <div class="hub-coral-head">
                    <b class="hub-bless-title">${b.iconUrl ? `<img class="hub-bless-icon" src="${b.iconUrl}" alt="${b.nameZh}" loading="lazy" />` : b.icon} ${b.nameZh}</b>
                    <span class="hub-locked-pill">${b.costEcho} 回响 · 3日</span>
                  </div>
                  <div class="hub-req-desc">${b.descZh}</div>
                  <button type="button" class="hub-action-btn ${canPray ? 'primary' : 'disabled'}" data-bless-id="${b.id}" ${canPray ? '' : 'disabled'}>
                    ${isOn ? `生效中（余 ${activeBless.daysLeft} 日）` : `祈福开启（${b.costEcho} 回响）`}
                  </button>
                </div>`;
            }).join('')}
          </div>
        `;
        blessBox.addEventListener('click', (ev) => {
          const btn = ev.target.closest('[data-bless-id]');
          if (!btn) return;
          const res = ltEco.activateSeaBlessing(btn.dataset.blessId);
          if (!res.ok) showToast({ text: res.reason, portrait: 'npc_lighthouse', mood: 'neutral' });
          else {
            showToast({ text: `✨ 「${res.blessing.nameZh}」已降临静水群岛（持续 3 天）！`, portrait: 'npc_lighthouse', mood: 'happy' });
            renderHubContent();
          }
        });
        hubBodyEl.appendChild(blessBox);

        // 8 Public Monument Pedestal Seasonal Skins
        const builtSites = [
          ['market_arch', '市集花藤拱门'],
          ['market_fountain', '广场海豚喷泉'],
          ['market_clock', '广场时钟花箱'],
          ['market_bunting', '市集彩旗灯串'],
          ['bay_tree', '南湾花树石坛'],
          ['bay_gazebo', '南湾休憩凉亭'],
          ['harbor_arch', '东港迎客拱门'],
          ['harbor_bunting', '东港彩旗灯串'],
        ].filter(([id]) => Boolean(gameState.data.plazaDecor?.[id]));
        const skinsMap = ltEco.getState()?.pedestalSeasons || {};
        const badgesAvail = Number(gameState.data.economy?.decorationBadges) || 0;
        const skinBox = document.createElement('div');
        skinBox.className = 'hub-festival-shelf hub-v27-box';
        skinBox.innerHTML = `
          <div class="hub-req-title">🎀 公共美化基座四季光晕涂装（已建 ${builtSites.length}/8 · 现有装饰章 ×${badgesAvail}）</div>
          <div class="hub-run-sub">首次为已建广场摆件解锁四季光晕需 1 枚街区装饰章，解锁后可在春樱/夏灯/秋枫/冬雪间免费随心切换！</div>
          ${
            builtSites.length
              ? `<div class="hub-pedestal-list">
                  ${builtSites
                    .map(([sid, label]) => {
                      const curSkin = skinsMap[sid] || null;
                      return `
                        <div class="hub-pedestal-row">
                          <b>${label}</b>
                          <div class="hub-skin-btns">
                            ${ltEco.PEDESTAL_SEASON_SKINS.map(
                              (sk) =>
                                `<button type="button" class="hub-skin-pill ${curSkin === sk.id ? 'active' : ''}" data-ped-site="${sid}" data-ped-skin="${sk.id}">${sk.icon} ${sk.nameZh}</button>`
                            ).join('')}
                          </div>
                        </div>`;
                    })
                    .join('')}
                </div>`
              : '<div class="hub-run-sub">尚未建成广场摆件——靠近市集广场、南湾或东港基座按 E 消耗 1 枚装饰章落成后即可在此换装四季光晕！</div>'
          }
        `;
        skinBox.addEventListener('click', (ev) => {
          const btn = ev.target.closest('[data-ped-site]');
          if (!btn) return;
          const res = ltEco.applyPedestalSeasonSkin(btn.dataset.pedSite, btn.dataset.pedSkin);
          if (!res.ok) showToast({ text: res.reason, portrait: 'npc_mayor', mood: 'neutral' });
          else {
            showToast({ text: `🎀 已为该广场摆件换上「${res.skin.nameZh}」四季光晕！`, portrait: 'npc_mayor', mood: 'happy' });
            renderHubContent();
          }
        });
        hubBodyEl.appendChild(skinBox);
      }
    } else if (activeTab === 'achievements') {
      if (hubTitleEl) hubTitleEl.textContent = '《静水群岛全成就手账》 · 36 项治愈里程碑';
      hubBodyEl.innerHTML = '<div class="hub-run-sub" style="padding:16px;text-align:center;">正在翻开静水羊皮纸成就手账...</div>';
      compendiumModPromise ??= import('./compendiumModal.js');
      compendiumModPromise
        .then(({ renderCompendiumAchievementsMarkup }) => {
          if (activeTab !== 'achievements' || !hubOpen) return;
          hubBodyEl.innerHTML = renderCompendiumAchievementsMarkup(gameState.data, activeAchievementChapter);
          hubBodyEl.querySelectorAll('[data-comp-chap]').forEach((btn) => {
            btn.addEventListener('click', () => {
              activeAchievementChapter = btn.dataset.compChap || 'ALL';
              renderHubContent();
            });
          });
        })
        .catch((err) => {
          console.error('[Compendium]', err);
        });
    } else if (activeTab === 'neighbors') {
      if (hubTitleEl) hubTitleEl.textContent = '渔村邻里羁绊与特权';
      const tip = document.createElement('div');
      tip.className = 'hub-run-banner';
      tip.innerHTML =
        '<div><b>❤️ 慢节奏零衰减好感</b></div><div class="hub-run-sub">每天首次和邻居聊天 +5 好感，完成公告板委托 +22~28 好感，逐步解锁渔市溢价、鱼饵折扣与专属剧情！</div>';
      hubBodyEl.appendChild(tip);

      for (const info of systems.npcRelations.getAllSummaries()) {
        const pSrc = PORTRAITS[info.profile.portrait]?.happy || PORTRAITS.npc_market.happy;
        const keepsake = NPC_KEEPSAKE_ICONS[info.profile.portrait] || null;
        const hearts = '❤️'.repeat(info.level) + '🤍'.repeat(Math.max(0, info.maxLevel - info.level));
        const card = document.createElement('div');
        card.className = 'hub-npc-card';
        card.innerHTML = `
          <img class="hub-req-avatar lg" src="${pSrc}" alt="${info.profile.nameZh}" />
          <div class="hub-npc-body">
            <div class="hub-npc-top">
              <b>${info.profile.nameZh} · ${info.profile.titleZh}</b>
              <span class="hub-hearts">${hearts} Lv.${info.level}</span>
            </div>
            <div class="dex-ms-track"><div class="dex-ms-fill warm" style="width:${info.progressPct}%"></div></div>
            <div class="hub-req-desc">${info.perkText}</div>
            <div class="hub-npc-foot-row">
              <div class="hub-run-sub">${
                info.nextThreshold
                  ? `羁绊值 ${info.friendship} / ${info.nextThreshold}（升级至 Lv.${info.level + 1}）`
                  : `羁绊值 ${info.friendship} · 已达最高羁绊！`
              }</div>
              ${
                keepsake
                  ? `<span class="hub-keepsake-pill ${info.level >= 3 ? 'is-earned' : ''}" title="${keepsake.nameZh}（羁绊 Lv.3 珍藏信物）"><img src="${keepsake.icon}" alt="${keepsake.nameZh}" loading="lazy" /><em>${keepsake.nameZh}</em></span>`
                  : ''
              }
            </div>
          </div>
        `;
        hubBodyEl.appendChild(card);
      }
    }
  }

  function openHub(tab = 'requests') {
    activeTab = tab;
    hubOpen = true;
    playerController.clearKeys();
    hubModalEl?.classList.remove('hidden');
    renderHubContent();
    eventBus.emit('ui:cardOpen', { kind: 'hub', tab });
  }

  function closeHub() {
    if (!hubOpen) return;
    hubOpen = false;
    hubModalEl?.classList.add('hidden');
  }

  hubTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.hubTab || 'requests';
      renderHubContent();
    });
  });

  btnOpenHub?.addEventListener('click', () => {
    if (hubOpen) closeHub();
    else openHub('requests');
  });
  btnCloseHub?.addEventListener('click', closeHub);
  btnCloseEco?.addEventListener('click', closeEcologyCard);

  hubModalEl?.addEventListener('click', (e) => {
    if (e.target === hubModalEl) closeHub();
  });
  ecoModalEl?.addEventListener('click', (e) => {
    if (e.target === ecoModalEl) closeEcologyCard();
  });

  // Subscribe to ecology quest showcase & state updates
  eventBus.on('ecology:showcase', (payload) => {
    if (payload?.speciesId) {
      openEcologyCard(payload.speciesId, payload);
    }
  });
  eventBus.on('state:changed', () => {
    updateNotificationBadges();
    renderDexMilestonesBar();
    if (hubOpen) renderHubContent();
  });
  eventBus.on('inventory:updated', () => {
    updateNotificationBadges();
    if (hubOpen) renderHubContent();
  });
  eventBus.on('day:started', () => {
    updateNotificationBadges();
    if (hubOpen) renderHubContent();
  });

  updateNotificationBadges();
  renderDexMilestonesBar();

  return {
    isHubOpen: () => hubOpen,
    isEcoOpen: () => ecoOpen,
    isAnyOpen: () => hubOpen || ecoOpen,
    openHub,
    closeHub,
    openEcologyCard,
    closeEcologyCard,
    renderDexMilestonesBar,
    updateNotificationBadges,
  };
}
