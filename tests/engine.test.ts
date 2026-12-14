import assert from 'node:assert/strict';
import {
  collectEvidence,
  confrontWitnessWithContradiction,
  createNewGameState,
  determineEnding,
  evaluateContradiction,
  getProgressSummary,
  recordWitnessInterview
} from '../src/game/engine.ts';
import { runRealCpuBenchmark } from '../src/game/benchmark.ts';

// 1. Initial state verification
const state = createNewGameState();
assert.equal(Object.keys(state.witnesses).length, 5, 'Should have 5 witnesses');
assert.equal(Object.keys(state.evidence).length, 6, 'Should have 6 evidence items');
assert.equal(Object.keys(state.contradictions).length, 5, 'Should have 5 contradiction rules');

// 2. Evidence collection
const evRes = collectEvidence(state, 'ev_sim_card');
assert.equal(evRes.collectedNow, true);
assert.equal(collectEvidence(state, 'ev_sim_card').collectedNow, false, 'Duplicate collect returns false');

// 3. Contradiction requires interview first
const beforeInterview = evaluateContradiction(state, 'aria', 'ev_sim_card');
assert.equal(beforeInterview.matched, false);

// 4. Interview + valid contradiction
recordWitnessInterview(state, 'aria');
const validMatch = evaluateContradiction(state, 'aria', 'ev_sim_card');
assert.equal(validMatch.matched, true);
assert.equal(validMatch.alreadyDiscovered, false);

// 5. Confront witness reveals secret & shifts trust
const initialTrust = state.witnesses.aria.trust;
const confrontRes = confrontWitnessWithContradiction(state, 'aria');
assert.equal(confrontRes.success, true);
assert.ok(confrontRes.secretRevealed && confrontRes.secretRevealed.length > 10);
assert.ok(state.witnesses.aria.trust > initialTrust);

// 6. Mismatched pair does not trigger contradiction
collectEvidence(state, 'ev_cctv_log');
const badMatch = evaluateContradiction(state, 'aria', 'ev_cctv_log');
assert.equal(badMatch.matched, false);

// 7. Incomplete truth verdict -> Incomplete File ending
const earlyEnding = determineEnding(state, 'publish_truth');
assert.equal(earlyEnding.endingId, 'incomplete_file');

// 8. Complete 3+ contradictions including Julian -> Unsealed Story ending
recordWitnessInterview(state, 'vikram');
recordWitnessInterview(state, 'julian');
collectEvidence(state, 'ev_toll_tag');
assert.equal(evaluateContradiction(state, 'vikram', 'ev_cctv_log').matched, true);
assert.equal(evaluateContradiction(state, 'julian', 'ev_toll_tag').matched, true);

const summary = getProgressSummary(state);
assert.equal(summary.contradictionsFound, 3);

const goodEnding = determineEnding(state, 'publish_truth');
assert.equal(goodEnding.endingId, 'unsealed_story');

// 9. Corporate settlement ending
const purgeEnding = determineEnding(state, 'corporate_purge');
assert.equal(purgeEnding.endingId, 'buried_in_rain');

// 10. Real CPU benchmark sanity check
const bench = runRealCpuBenchmark(10000);
assert.equal(bench.iterations, 10000);
assert.ok(bench.elapsedMs > 0);
assert.ok(bench.opsPerSec > 0);

console.log('ALL BENGALURU 2042 ENGINE TESTS PASSED:', {
  witnesses: summary.witnessesTotal,
  evidence: summary.evidenceTotal,
  contradictionsVerified: summary.contradictionsFound,
  benchMs: bench.elapsedMs
});
