// W9b 步驟 5：NTP 式時鐘偏移估計（純函式，瀏覽器客戶端 src/net.js 會用同一套邏輯）。
// 一次 ping：客戶端在 c0 送出、伺服器時鐘 s 回覆、客戶端在 c1 收到。
//   offset ≈ s − (c0 + c1) / 2   （伺服器時鐘 − 客戶端時鐘）
// 誤差 = (上行延遲 − 下行延遲) / 2，絕對值不超過 rtt / 2。取往返最短的樣本，因為它的誤差上界最小。

export function sample(c0, c1, s) {
  return { rtt: c1 - c0, offset: s - (c0 + c1) / 2 };
}

/** samples: sample() 的結果陣列。回傳 { offset, rtt, bound, n }；bound＝這個估計的最大可能誤差（rtt/2）。 */
export function estimate(samples) {
  if (!samples.length) return null;
  let best = samples[0];
  for (const x of samples) if (x.rtt < best.rtt) best = x;
  return { offset: best.offset, rtt: best.rtt, bound: best.rtt / 2, n: samples.length };
}

/** 比賽中的漂移紀錄：每次新樣本與開局估計的差（只記錄，不調整——調整會讓歌曲時間跳動）。 */
export function driftOf(base, s) {
  return s.offset - base.offset;
}
