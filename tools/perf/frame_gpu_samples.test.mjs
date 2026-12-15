import assert from 'node:assert/strict';
import test from 'node:test';
import { FrameGpuSamples } from '../../src/render/GpuTimer.js';

test('opt-in GPU samples are bounded, non-blocking and independent of benchmark queries', () => {
  const state = { created: 0, active: false, reads: 0, ended: 0, deleted: 0, ready: false, disjoint: false };
  const gl = {
    QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2,
    createQuery() { state.created++; return {}; },
    beginQuery() { assert.equal(state.active,false); state.active = true; },
    endQuery() { assert.ok(state.active); state.active = false; state.ended++; },
    getParameter() { return state.disjoint; },
    getQueryParameter(q, key) {
      if (key === 1) return state.ready;
      assert.ok(state.ready && !state.disjoint);
      state.reads++;
      return 5130000;
    },
    deleteQuery() { state.deleted++; },
  };
  const timer = {gl, ext: {}, available:true, enabled:false};
  const sample = new FrameGpuSamples(timer);
  function frames(n, requested=true) {
    for (let i=0;i<n;i++) { sample.begin(requested); sample.end(); }
  }
  frames(70, false);
  timer.enabled=true;
  frames(70);
  assert.equal(state.created,0);
  timer.enabled=false;
  frames(40);
  assert.equal(state.created,1);
  assert.equal(state.ended,1);
  assert.equal(state.reads,0);
  state.ready=true;
  frames(8);
  assert.equal(sample.summary().meanMs,5.13);
  frames(13);
  state.disjoint=true;
  frames(3);
  assert.equal(sample.summary().disjoint,1);
  assert.equal(state.reads,1);
  sample.clear();
  assert.equal(sample.summary().samples,0);
  sample.begin(true);
  sample.interrupt();
  assert.equal(state.active,false);
  assert.equal(state.deleted,2);
  const unsupported = new FrameGpuSamples();
  unsupported.begin(true);
  assert.equal(unsupported.summary().available,false);
});
