// 對時函式的實作在 src/timesync.js（瀏覽器客戶端共用）；這裡只是 ESM 入口。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { timesync } = require('../src/timesync.js');
export const { sample, estimate, driftOf } = timesync;
