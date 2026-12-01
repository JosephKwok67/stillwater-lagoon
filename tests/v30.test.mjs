import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  SAVE_CODE_PREFIX,
  DEFAULT_ISLAND_NAME,
  sanitizeIslandName,
  fnv1aHex,
  encodeSaveCode,
  decodeSaveInput,
} from '../src/core/saveCodec.js';
import { createGameState, CURRENT_SAVE_VERSION } from '../src/core/gameState.js';
import { createEventBus } from '../src/core/eventBus.js';
import {
  MAIN_STORY_CHAPTERS,
  getStoryChapterForDay,
  getUnlockedStoryChapters,
} from '../src/data/mainStoryArc.js';
import {
  INTRO_FLYOVER_DURATION,
  FLYOVER_BEATS,
  sampleFlyoverPose,
} from '../src/core/introFlyover.js';
import {
  POSTCARD_FRAMES,
  collectPostcardMetadata,
  renderPostcardFrameToCanvas,
} from '../src/core/photoMode.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

function makeMockCtx() {
  const calls = [];
  const grad = { addColorStop: () => {} };
  return {
    calls,
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    drawImage: (...args) => calls.push(['drawImage', ...args.slice(1)]),
    fillRect: (...args) => calls.push(['fillRect', ...args]),
    strokeRect: (...args) => calls.push(['strokeRect', ...args]),
    fillText: (text) => calls.push(['fillText', text]),
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    arc: () => {},
    fill: () => calls.push('fill'),
    stroke: () => calls.push('stroke'),
    setLineDash: () => {},
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  };
}

test('v3.0 saveCodec: UTF-8 Base64URL round-trip, checksum integrity & sanitization', () => {
  assert.equal(sanitizeIslandName('  晨风珊瑚湾  '), '晨风珊瑚湾');
  assert.equal(sanitizeIslandName('<script>微光岛</script>'), 'script微光岛/script');
  assert.equal(sanitizeIslandName('   '), DEFAULT_ISLAND_NAME);
  assert.equal(sanitizeIslandName('一二三四五六七八九十一二三四五六七八').length, 16);

  const sample = {
    version: CURRENT_SAVE_VERSION,
    day: 12,
    coins: 9876,
    islandName: '晴空珊瑚岛',
    fishDex: { stillwater_koi: { caughtCount: 3 } },
  };
  const code = encodeSaveCode(sample);
  assert.ok(code.startsWith(SAVE_CODE_PREFIX));
  assert.equal(fnv1aHex('hello').length, 8);

  const okCode = decodeSaveInput(code);
  assert.equal(okCode.ok, true);
  assert.equal(okCode.format, 'code');
  assert.equal(okCode.data.islandName, '晴空珊瑚岛');
  assert.equal(okCode.data.coins, 9876);

  // Tampering a single character inside payload must fail checksum
  const tampered = code.slice(0, -2) + (code.endsWith('A') ? 'B' : 'A') + code.slice(-1);
  const bad = decodeSaveInput(tampered);
  assert.equal(bad.ok, false);
  assert.ok(bad.error.includes('校验') || bad.error.includes('解码'));

  // Raw JSON backup import also works
  const okJson = decodeSaveInput(JSON.stringify(sample));
  assert.equal(okJson.ok, true);
  assert.equal(okJson.format, 'json');
  assert.equal(okJson.data.day, 12);

  // Reject garbage
  assert.equal(decodeSaveInput('not-a-save').ok, false);
  assert.equal(decodeSaveInput('{}').ok, false);
});

test('v3.0 gameState: custom islandName, introTourSeen & cross-device save export/import', () => {
  const prevWin = globalThis.window;
  globalThis.window = {
    localStorage: createMemoryStorage(),
    setTimeout: (fn) => {
      fn();
      return 1;
    },
    clearTimeout: () => {},
  };
  try {
    const bus = createEventBus();
    const gs = createGameState(bus);
    assert.equal(gs.data.islandName, DEFAULT_ISLAND_NAME);
    assert.equal(gs.data.introTourSeen, false);

    let renamedEvent = null;
    bus.on('island:renamed', (p) => {
      renamedEvent = p;
    });
    gs.setIslandName('星海微风湾');
    assert.equal(gs.data.islandName, '星海微风湾');
    assert.equal(renamedEvent?.islandName, '星海微风湾');
    gs.addCoins(500);
    gs.markIntroTourSeen();
    assert.equal(gs.data.introTourSeen, true);

    const exportedCode = gs.exportSaveCode();
    gs.reset();
    assert.equal(gs.data.islandName, DEFAULT_ISLAND_NAME);
    assert.equal(gs.data.coins, 120);

    const restored = gs.importSaveData(exportedCode);
    assert.equal(restored.ok, true);
    assert.equal(gs.data.islandName, '星海微风湾');
    assert.equal(gs.data.coins, 620);
    assert.equal(gs.data.introTourSeen, true);

    // Veteran save without introTourSeen field migrates cleanly to introTourSeen = true
    const veteranJson = JSON.stringify({ version: 8, day: 6, coins: 450 });
    const vetRes = gs.importSaveData(veteranJson);
    assert.equal(vetRes.ok, true);
    assert.equal(gs.data.introTourSeen, true);
  } finally {
    globalThis.window = prevWin;
  }
});

test('v3.0 mainStoryArc: 7 cozy chapters with custom island name interpolation', () => {
  assert.equal(MAIN_STORY_CHAPTERS.length, 7);
  for (let d = 1; d <= 7; d++) {
    const ch = getStoryChapterForDay(d, '翡翠珊瑚湾');
    assert.ok(ch, `Day ${d} chapter should exist`);
    assert.equal(ch.day, d);
    assert.ok(ch.title.length > 0);
    assert.ok(!ch.letter.includes('{islandName}'));
  }
  assert.ok(getStoryChapterForDay(1, '翡翠珊瑚湾').letter.includes('翡翠珊瑚湾'));
  assert.equal(getStoryChapterForDay(8, '翡翠珊瑚湾'), null);
  assert.equal(getUnlockedStoryChapters(4, '翡翠珊瑚湾').length, 4);
  assert.equal(getUnlockedStoryChapters(15, '翡翠珊瑚湾').length, 7);
});

test('v3.0 introFlyover: smooth 12-second spline camera path & beat progression', () => {
  assert.equal(INTRO_FLYOVER_DURATION, 12.0);
  assert.equal(FLYOVER_BEATS.length, 4);

  const start = sampleFlyoverPose(0);
  const mid = sampleFlyoverPose(0.5);
  const end = sampleFlyoverPose(1.0);

  for (const pose of [start, mid, end]) {
    assert.ok(pose.position instanceof THREE.Vector3);
    assert.ok(pose.lookAt instanceof THREE.Vector3);
    assert.ok(Number.isFinite(pose.position.x) && Number.isFinite(pose.position.y) && Number.isFinite(pose.position.z));
    assert.ok(pose.position.y > 15, 'aerial flyover must stay cleanly above terrain/water');
    assert.ok(pose.beat && pose.beat.tag && pose.beat.caption);
  }
  assert.ok(Math.abs(start.fov - 41) < 0.05);
  assert.ok(Math.abs(end.fov - 35) < 0.05);
  assert.equal(start.beat.tag, '东岸航线');
  assert.equal(end.beat.tag, '南湾故乡');
});

test('v3.0 4K Postcard Studio: all 4 frames compose custom island signature & wax seal', () => {
  assert.deepEqual(
    Object.keys(POSTCARD_FRAMES).sort(),
    ['classic_parchment', 'gold_wax_seal', 'none', 'seasonal_watercolor']
  );

  const meta = collectPostcardMetadata(
    {
      data: {
        islandName: '琥珀暖灯港',
        day: 9,
        fishDex: { a: { caughtCount: 2 }, b: { caughtCount: 1 } },
        economy: { standardOfLiving: { level: 4 } },
      },
    },
    { getState: () => ({ day: 9, timeText: '16:20', season: { id: 'autumn', icon: '🍁', dateBadgeZh: '秋 2日' } }) }
  );
  assert.equal(meta.islandName, '琥珀暖灯港');
  assert.equal(meta.dexCount, 2);
  assert.equal(meta.solLevel, 4);

  for (const frameId of Object.keys(POSTCARD_FRAMES)) {
    const ctx = makeMockCtx();
    renderPostcardFrameToCanvas(ctx, { mock: true }, 3840, 2160, {
      frameId,
      includeStamp: true,
      meta,
    });
    const textCalls = ctx.calls.filter((c) => Array.isArray(c) && c[0] === 'fillText').map((c) => c[1]);
    assert.ok(
      textCalls.some((t) => String(t).includes('琥珀暖灯港')),
      `Frame ${frameId} should render custom island name`
    );
    if (frameId !== 'none') {
      assert.ok(textCalls.includes('静水'), `Frame ${frameId} should stamp wax seal`);
    }
  }
});
