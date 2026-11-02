// W9b 伺服器端對局模擬。實作在 src/engine/online.js（BA.createOnlineSim，客戶端副本共用同一份）；
// 這裡載入引擎與全部譜面，並維持原本的 ESM 介面。確定性規則與遲到判定見 online.js 的說明。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js'); require('../src/chart.js'); require('../src/deal.js'); require('../src/judge.js'); require('../src/layers.js'); require('../src/rhythm.js'); // W23 節奏模式
require('../src/engine/schedule.js');
require('../src/engine/match.js');
require('../src/engine/online.js');
const BA = require('../src/engine/novaAi.js');
require('../charts/manifest.js');
for (const f of BA.manifest) require(`../charts/${f}`);

export const GRID = BA.ONLINE_GRID;
export const cleanAct = BA.cleanAct;
export const createSim = (o) => BA.createOnlineSim(o);

/** 模擬落後緩衝的上限：施法至少 4 步後才生效，緩衝＋單程延遲不能吃掉它（Q-L2）。 */
export function effectiveD(bpm, dMs, { oneWayMs = 100, floorMs = 50 } = {}) {
  const lead = 4 * (60 / bpm / 4) * 1000;
  return Math.max(floorMs, Math.min(dMs, lead - oneWayMs));
}
