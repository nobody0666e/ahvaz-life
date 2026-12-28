import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('game saves when the page becomes hidden or is being left', () => {
  const saveIndex = html.indexOf('function saveGame(){');
  const lifecycleIndex = html.indexOf('function saveOnLifecycle(){');
  assert.ok(saveIndex >= 0);
  assert.ok(lifecycleIndex > saveIndex);
  assert.ok(html.includes("document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveOnLifecycle();});"));
  assert.ok(html.includes("addEventListener('pagehide',saveOnLifecycle);"));
  assert.ok(html.includes('if(now-lastLifecycleSaveAt<1000)return;'));
  assert.ok(html.includes('if(saveGame())lastLifecycleSaveAt=now;'), 'failed writes must remain eligible for a pagehide retry');
  assert.ok(html.includes("try{if(saveGame())lastLifecycleSaveAt=now;}catch(error){console.warn('Lifecycle save failed; a later lifecycle event may retry.',error);}"), 'thrown storage errors must not escape the lifecycle handler');
});
