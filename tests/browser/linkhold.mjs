import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const page = g.page;
try {
  await page.evaluate(() => {
    startSong(BA.charts.practice, { kind: 'practice', loadout: [] });
  });
  // wait (in page, audio clock) until the song is running and tracks are active
  await page.evaluate(async () => {
    while (!(audio.ctx.currentTime > songStart + 0.1 && tracks.some((t) => match.world.tracks[t.id].active))) await new Promise((r) => setTimeout(r, 5));
  });

  // state field exists, starts at 0
  assert.equal(await page.evaluate(() => match.world.holdUntil), 0, 'holdUntil starts at 0');

  // player deal is skipped during hold, performed otherwise (same task => no scheduler race)
  const r = await page.evaluate(() => {
    const tr = tracks.find((t) => match.world.tracks[t.id].active);
    match.world.holdUntil = curStep() + 4;
    const before = match.sides[0].tops[tr.id];
    match.feed({ type: 'deal', tr }, MATCH_ENV.now());
    const heldSame = match.sides[0].tops[tr.id] === before;
    match.world.holdUntil = 0;
    match.feed({ type: 'deal', tr }, MATCH_ENV.now());
    return { heldSame, changed: match.sides[0].tops[tr.id] !== before };
  });
  assert.equal(r.heldSame, true, 'deal skipped while holdUntil > curStep()');
  assert.equal(r.changed, true, 'deal runs when holdUntil = 0');

  // hold expiry: holdUntil <= curStep() deals again
  const r2 = await page.evaluate(() => {
    const tr = tracks.find((t) => match.world.tracks[t.id].active);
    match.world.holdUntil = curStep();
    const before = match.sides[0].tops[tr.id];
    match.feed({ type: 'deal', tr }, MATCH_ENV.now());
    return match.sides[0].tops[tr.id] !== before;
  });
  assert.equal(r2, true, 'deal runs once holdUntil <= curStep()');

  // NOVA rdeal is skipped during hold too
  const r3 = await page.evaluate(() => {
    match.sides[1].on = true;
    const id = tracks.find((t) => match.world.tracks[t.id].active).id;
    match.feed({ type: 'rdeal', id }, MATCH_ENV.now());
    const before = match.sides[1].tops[id];
    match.world.holdUntil = curStep() + 4;
    match.feed({ type: 'rdeal', id }, MATCH_ENV.now());
    const heldSame = match.sides[1].tops[id] === before;
    match.world.holdUntil = 0;
    match.feed({ type: 'rdeal', id }, MATCH_ENV.now());
    const changed = match.sides[1].tops[id] !== before;
    match.sides[1].on = false;
    return { heldSame, changed };
  });
  assert.equal(r3.heldSame, true, 'rdeal skipped during hold');
  assert.equal(r3.changed, true, 'rdeal runs when not held');

  // rising edge of link sets holdUntil = curStep() + linkHoldSteps (forced link, as P-DROP would)
  const edge = await page.evaluate(async () => {
    const raf = () => new Promise((r) => requestAnimationFrame(r));
    match.world.holdUntil = 0;
    match.world.linkedVis = false;
    match.sides[0].linkUntil = curStep() + 32;
    const s0 = curStep();
    await raf(); await raf();
    return { s0, s1: curStep(), hold: match.world.holdUntil, n: BA.CONFIG.linkHoldSteps, linked: match.world.linkedVis };
  });
  assert.equal(edge.linked, true, 'link became visible');
  assert.ok(edge.hold > edge.s1, `holdUntil (${edge.hold}) > curStep (${edge.s1}) after rising edge`);
  assert.ok(edge.hold >= edge.s0 + edge.n && edge.hold <= edge.s1 + edge.n, `holdUntil within [s0+n, s1+n]: ${JSON.stringify(edge)}`);

  // P-DROP is a link:true section (so the real rising edge is the same code path)
  assert.equal(await page.evaluate(() => BA.charts.practice.sections.find((s) => s.key === 'P-DROP').link), true, 'P-DROP link:true');

  // --- real frame() ordering: a deal due on the SAME frame as the link rising edge must be held,
  // and a deal after the hold expires must run. Events are queued in-page and consumed by the real frame().
  const order = await page.evaluate(async () => {
    const raf = () => new Promise((r) => requestAnimationFrame(r));
    match.sides[0].linkUntil = 0; match.world.holdUntil = 0;
    await raf(); await raf(); await raf();
    if (match.world.linkedVis) return { skip: 'still linked' };
    const tr = tracks.find((t) => match.world.tracks[t.id].active);
    events.length = 0;
    const before = match.sides[0].tops[tr.id];
    // same task: flip link on and make a deal due now -> next frame sees edge + due deal together
    match.sides[0].linkUntil = curStep() + 64;
    events.push({ t: audio.ctx.currentTime - 0.001, type: 'deal', tr });
    await raf(); await raf();
    const startHeld = match.sides[0].tops[tr.id] === before;
    const hold = match.world.holdUntil, stAt = curStep();
    while (curStep() < hold) await new Promise((r) => setTimeout(r, 5));
    const before2 = match.sides[0].tops[tr.id];
    events.length = 0;
    events.push({ t: audio.ctx.currentTime - 0.001, type: 'deal', tr });
    await raf(); await raf();
    return { startHeld, hold, stAt, afterRan: match.sides[0].tops[tr.id] !== before2 };
  });
  assert.ok(!order.skip, 'precondition: ' + order.skip);
  assert.equal(order.startHeld, true, 'link-start-step deal held by real frame() ordering');
  assert.equal(order.afterRan, true, 'deal after hold expiry runs');

  // staying linked does not re-arm the hold
  const again = await page.evaluate(async () => {
    const raf = () => new Promise((r) => requestAnimationFrame(r));
    match.world.holdUntil = 0;
    await raf(); await raf();
    return match.world.holdUntil;
  });
  assert.equal(again, 0, 'no re-arm while link stays on');

  // no leak across songs
  const leak = await page.evaluate(() => {
    match.world.holdUntil = 99999;
    startSong(BA.charts.practice, { kind: 'practice', loadout: [] });
    return match.world.holdUntil;
  });
  assert.equal(leak, 0, 'holdUntil reset on new song');

  assert.equal(g.errors.length, 0, 'page errors:\n' + g.errors.join('\n'));
  console.log('PASS linkhold');
} finally {
  await g.close();
}
