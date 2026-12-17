import test from 'node:test';
import assert from 'node:assert/strict';
import { createAhvazBusStopQueue, getAhvazBusQueuePosition } from '../src/systems/bus-stop-queue.js';

test('queue preserves FIFO order and returns compact positions after dequeue', () => {
  const queue = createAhvazBusStopQueue();
  assert.equal(queue.enqueue('p1', 'stop-a', 'line-1').position, 0);
  assert.equal(queue.enqueue('p2', 'stop-a', 'line-1').position, 1);
  assert.equal(queue.enqueue('p3', 'stop-a', 'line-1').position, 2);
  assert.deepEqual(queue.dequeue('p2', 'stop-a', 'line-1'), {
    removed: true, position: 1, passengerId: 'p2'
  });
  assert.equal(queue.positionOf('p3', 'stop-a', 'line-1'), 1);
  assert.deepEqual(queue.snapshot('stop-a', 'line-1').map(item => item.passengerId), ['p1', 'p3']);
});

test('duplicate passengers are not added twice and capacity is enforced', () => {
  const queue = createAhvazBusStopQueue({ maxLength: 2 });
  assert.equal(queue.enqueue('p1', 's').added, true);
  assert.deepEqual(queue.enqueue('p1', 's'), { ok: true, added: false, position: 0 });
  assert.equal(queue.enqueue('p2', 's').ok, true);
  assert.deepEqual(queue.enqueue('p3', 's'), { ok: false, reason: 'full', position: -1 });
  assert.equal(queue.size, 2);
});

test('queues are isolated by stop and bus line', () => {
  const queue = createAhvazBusStopQueue();
  queue.enqueue('same-person', 'stop-a', 'line-1');
  queue.enqueue('other-person', 'stop-a', 'line-2');
  queue.enqueue('third-person', 'stop-b', 'line-1');
  assert.deepEqual(queue.snapshot('stop-a', 'line-1').map(item => item.passengerId), ['same-person']);
  assert.deepEqual(queue.snapshot('stop-a', 'line-2').map(item => item.passengerId), ['other-person']);
  assert.deepEqual(queue.snapshot('stop-b', 'line-1').map(item => item.passengerId), ['third-person']);
});

test('queue positions trail the stop along its heading with stable spacing', () => {
  const stop = { x: 10, z: 20, yaw: 0 };
  const first = getAhvazBusQueuePosition(stop, 0);
  const second = getAhvazBusQueuePosition(stop, 1);
  assert.ok(Math.abs(first.x - 11.35) < 1e-9);
  assert.ok(Math.abs(first.z - 18.85) < 1e-9);
  assert.ok(Math.abs(Math.hypot(second.x - first.x, second.z - first.z) - 1.15) < 1e-9);
  assert.equal(getAhvazBusQueuePosition(stop, -1), null);
  assert.equal(getAhvazBusQueuePosition(null, 0), null);
});

test('queue can clear one bus line without disturbing another line', () => {
  const queue = createAhvazBusStopQueue();
  queue.enqueue('p1', 's', 'line-1');
  queue.enqueue('p2', 's', 'line-2');
  queue.clear('s', 'line-1');
  assert.equal(queue.positionOf('p1', 's', 'line-1'), -1);
  assert.equal(queue.positionOf('p2', 's', 'line-2'), 0);
  assert.equal(queue.size, 1);
});

test('citizen AI exposes queueing, ordered boarding and queue release for bus dwell', async () => {
  const { readFileSync } = await import('node:fs');
  const ai = readFileSync(new URL('../src/systems/citizen-ai.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ai.includes("import { createAhvazBusStopQueue, getAhvazBusQueuePosition } from './bus-stop-queue.js'"));
  assert.ok(ai.includes('function queueAtBusStop'));
  assert.ok(ai.includes('function releaseBusStopQueue'));
  assert.ok(ai.includes('busStopQueue.snapshot(stopId, id)'));
  assert.ok(ai.includes('distance > Math.max(2.4, radius * 0.2)'));
  assert.ok(ai.includes('queueAtBusStop,'));
  assert.ok(ai.includes('releaseBusStopQueue,'));
  assert.ok(html.includes('citizenAI?.queueAtBusStop(sample.stop,{radius:18,busId})'));
  assert.ok(html.includes('citizenAI?.releaseBusStopQueue(bus.trip.activeQueueStop,{busId})'));
  assert.ok(html.includes('citizenAI?.queueAtBusStop(sample.stop,{radius:18})'));
  assert.ok(html.includes('citizenAI?.releaseBusStopQueue(activeBusTrip.activeQueueStop)'));
});
