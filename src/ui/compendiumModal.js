import { ACHIEVEMENT_CHAPTERS, evaluateAchievements } from '../data/achievementsCatalog.js';

/**
 * Lazy-Loaded Unified Stillwater Compendium & 36-Achievement Storybook Journal (`src/ui/compendiumModal.js`).
 * Bundled into its own async chunk (`app-compendium`) so it adds ZERO bytes to PC entry!
 */

export function renderCompendiumAchievementsMarkup(gameStateData, activeChapter = 'ALL') {
  const report = evaluateAchievements(gameStateData);
  const filtered =
    activeChapter === 'ALL'
      ? report.items
      : report.items.filter((i) => i.chapter === activeChapter);

  const chapterButtonsHtml = [
    `<button class="comp-chap-btn ${activeChapter === 'ALL' ? 'active' : ''}" data-comp-chap="ALL" type="button">全部 ${report.unlockedCount}/${report.totalCount}</button>`,
    ...ACHIEVEMENT_CHAPTERS.map((ch) => {
      const chItems = report.items.filter((i) => i.chapter === ch.id);
      const chDone = chItems.filter((i) => i.unlocked).length;
      return `<button class="comp-chap-btn ${activeChapter === ch.id ? 'active' : ''}" data-comp-chap="${ch.id}" type="button">${ch.titleZh} (${chDone}/${chItems.length})</button>`;
    }),
  ].join('');

  const cardsHtml = filtered
    .map(
      (a) => `
      <div class="comp-ach-card ${a.unlocked ? 'is-unlocked' : ''}">
        <div class="comp-ach-icon">${a.icon}</div>
        <div class="comp-ach-body">
          <div class="comp-ach-head">
            <b>${a.titleZh}</b>
            <span class="comp-ach-badge ${a.unlocked ? 'done' : ''}">${a.unlocked ? '🏅 已达成' : `${a.current} / ${a.target}`}</span>
          </div>
          <div class="comp-ach-desc">${a.descZh}</div>
          <div class="comp-ach-bar"><i style="width:${a.pct}%"></i></div>
        </div>
      </div>`
    )
    .join('');

  return `
    <div class="comp-hero">
      <div>
        <div class="comp-hero-title">🏆 《静水群岛全成就手账》 · 已点亮 <b>${report.unlockedCount} / ${report.totalCount}</b> 枚荣誉印章（${report.completionPct}%）</div>
        <div class="comp-hero-sub">实时记录你的 35 鱼生态图鉴、12 道料理、海景阳光房、四大工坊、东港干船坞、双渔船、五外港商馆与远洋通航全历程！</div>
      </div>
      <div class="comp-hero-ring">${report.completionPct}%</div>
    </div>
    <div class="comp-chap-row">${chapterButtonsHtml}</div>
    <div class="comp-ach-grid">${cardsHtml}</div>
  `;
}
