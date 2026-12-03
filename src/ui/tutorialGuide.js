/**
 * Lightweight Non-Blocking First-Time Tutorial Bubble (`src/ui/tutorialGuide.js`).
 * Persists progress in `gameState.data.tutorial` so veteran saves are never nagged,
 * and auto-advances smoothly as the player sails, casts, docks/farms, and explores!
 */
const TUTORIAL_STEPS = [
  {
    id: 'move',
    title: '鼠标点击探索静水泻湖',
    hint: '左键点击水面即可划动木船（按住可随光标巡航，右键拖动可旋转视角），左上角水深标尺会提示鱼群。',
  },
  {
    id: 'cast',
    title: '抛竿体验垂钓手感',
    hint: '长按 Space（或按住下方浮标按钮）蓄力抛竿，浮标下沉出现感叹号时提竿遛鱼！',
  },
  {
    id: 'dock',
    title: '靠岸漫步与向阳菜地',
    hint: '划近任意木栈桥按 E 上岸，推门进红顶小屋看大鱼缸，或到门旁 12 格向阳菜地种菜制饵！',
  },
  {
    id: 'hub',
    title: '每日委托与 4K 明信片',
    hint: '按 J 打开渔村公告板领取每日委托与泻湖修复，按 P 可随时进入 4K 超清全景拍照！',
  },
];

export function createTutorialGuide({ gameState, eventBus, showToast }) {
  const wrapEl = document.getElementById('tutorial-guide');
  const stepTagEl = document.getElementById('tut-step-tag');
  const titleEl = document.getElementById('tut-title');
  const descEl = document.getElementById('tut-desc');
  const dotsEl = document.getElementById('tut-dots');
  const btnSkip = document.getElementById('btn-tut-skip');

  let suppressed = false;

  function getNextStep() {
    const tut = gameState.data.tutorial || { done: [], dismissed: false };
    if (tut.dismissed) return null;
    const done = Array.isArray(tut.done) ? tut.done : [];
    for (let i = 0; i < TUTORIAL_STEPS.length; i++) {
      if (!done.includes(TUTORIAL_STEPS[i].id)) {
        return { index: i, step: TUTORIAL_STEPS[i], doneCount: done.length };
      }
    }
    return null;
  }

  function render() {
    if (!wrapEl) return;
    const next = getNextStep();
    if (!next || suppressed) {
      wrapEl.classList.add('hidden');
      return;
    }
    wrapEl.classList.remove('hidden');
    if (stepTagEl) stepTagEl.textContent = `新手手账 ${next.index + 1}/${TUTORIAL_STEPS.length}`;
    if (titleEl) titleEl.textContent = next.step.title;
    if (descEl) descEl.textContent = next.step.hint;
    if (dotsEl) {
      const done = gameState.data.tutorial?.done || [];
      dotsEl.innerHTML = TUTORIAL_STEPS.map((s) => {
        const cls = done.includes(s.id) ? 'done' : s.id === next.step.id ? 'active' : '';
        return `<i class="tut-dot ${cls}"></i>`;
      }).join('');
    }
  }

  function complete(stepId) {
    const tut = gameState.data.tutorial || { done: [], dismissed: false };
    if (tut.dismissed) return;
    const added = gameState.markTutorialStep(stepId);
    if (!added) return;
    const next = getNextStep();
    if (!next && showToast) {
      showToast({
        text: '新手手账全部完成啦！祝你在静水泻湖享受悠闲的渔村慢生活～',
        portrait: 'dog',
        mood: 'excited',
      });
    }
    render();
  }

  btnSkip?.addEventListener('click', () => {
    gameState.dismissTutorial();
    render();
  });

  // Auto-complete milestones from natural gameplay events!
  eventBus.on('fish:cast', () => complete('cast'));
  eventBus.on('fish:caught', () => complete('cast'));
  eventBus.on('player:modeChanged', ({ next }) => {
    if (next === 'walking') complete('dock');
  });
  eventBus.on('farm:planted', () => complete('dock'));
  eventBus.on('ui:cardOpen', ({ kind }) => {
    if (kind === 'hub' || kind === 'farm' || kind === 'photo') {
      complete('hub');
    }
  });

  let moveAccum = 0;
  function notifyMovement(distanceMoved) {
    if (gameState.data.tutorial?.dismissed) return;
    if (gameState.data.tutorial?.done?.includes('move')) return;
    moveAccum += distanceMoved;
    if (moveAccum >= 2.2) {
      complete('move');
    }
  }

  render();

  return {
    render,
    complete,
    notifyMovement,
    setSuppressed(flag) {
      const nextFlag = Boolean(flag);
      if (suppressed === nextFlag) return;
      suppressed = nextFlag;
      render();
    },
  };
}
