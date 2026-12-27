import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { constants } from 'node:fs';
import { mkdtemp, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createClassroom } from '../src/server.mjs';

const sample = Buffer.from('0123456789abcdef');
async function setup(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'chuanhuan-video-'));
  const file = path.join(dir, 'tutorial.mp4');
  const studentFile = path.join(dir, '學生操作.mp4');
  const joinFile = path.join(dir, '報到操作.mp4');
  const firstFlightFile = path.join(dir, '第一堂試飛.mp4');
  const introFile = path.join(dir, '第一堂主控.mp4');
  const advancedFile = path.join(dir, '進階油門與旗號.mp4');
  const leagueFile = path.join(dir, '班級單循環.mp4');
  const server = createClassroom({ html: 'test', tutorialFile: file, studentFile, joinFile, introFile, leagueFile, advancedFile, firstFlightFile });
  t.after(async () => {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  });
  server.srv.listen(0, '127.0.0.1');
  await once(server.srv, 'listening');
  const origin = 'http://127.0.0.1:' + server.srv.address().port;
  return { dir, file, studentFile, joinFile, introFile, leagueFile, advancedFile, firstFlightFile, origin, url: origin + '/tutorial.mp4' };
}

test('教學影片只能讀固定檔案，沿用教室主機限制，缺檔回 404', async t => {
  const { file, url, dir, origin } = await setup(t);
  const other = path.join(dir, 'other.mp4');
  await writeFile(other, 'other');
  for (const method of ['GET', 'HEAD']) {
    const missing = await fetch(url, { method });
    assert.equal(missing.status, 404);
    assert.equal(await missing.text(), '');
  }
  await writeFile(file, sample);
  const invalid = http.get(url, { headers: { Host: 'other.invalid:' + new URL(origin).port } });
  const [refused] = await once(invalid, 'response');
  assert.equal(refused.statusCode, 403);
  refused.resume();
  assert.equal((await fetch(origin + '/other.mp4')).status, 404);
  assert.equal((await fetch(url + '/other.mp4')).status, 404);
  assert.equal((await fetch(url, { method: 'POST' })).status, 404);
  const get = await fetch(url + '?file=other.mp4');
  assert.equal(get.status, 200);
  assert.equal(get.headers.get('content-type'), 'video/mp4');
  assert.equal(get.headers.get('accept-ranges'), 'bytes');
  assert.equal(get.headers.get('content-length'), '16');
  assert.equal(get.headers.get('content-range'), null);
  assert.deepEqual(Buffer.from(await get.arrayBuffer()), sample);
  const head = await fetch(url, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), '16');
  assert.equal(await head.text(), '');
  if (constants.O_NOFOLLOW) {
    await rm(file);
    await symlink(other, file);
    assert.equal((await fetch(url)).status, 404);
  }
});

test('學生操作捷徑只播學生短片，重播與分段讀取不會進入老師段落', async t => {
  const { file, studentFile, origin } = await setup(t);
  const url = origin + '/student.mp4';
  await writeFile(file, 'teacher');
  assert.equal((await fetch(url)).status, 404);
  await writeFile(studentFile, 'student');
  const head = await fetch(url, { method: 'HEAD' });
  assert.equal(head.headers.get('content-length'), '7');
  assert.equal(head.headers.get('content-type'), 'video/mp4');
  for (const query of ['', '?file=tutorial.mp4']) assert.equal(await (await fetch(url + query)).text(), 'student');
  const fragment = await fetch(url, { headers: { Range: 'bytes=4-' } });
  assert.equal(fragment.status, 206);
  assert.equal(await fragment.text(), 'ent');
  assert.equal(await (await fetch(origin + '/tutorial.mp4')).text(), 'teacher');
});

test('第一堂、進階、報到和單循環操作短片可各自分段播放，網址參數不可越過路由換檔', async t => {
  const { origin, joinFile, leagueFile, advancedFile, introFile, firstFlightFile } = await setup(t);
  await writeFile(firstFlightFile, 'first-flight');
  await writeFile(introFile, 'intro');
  await writeFile(joinFile, 'join');
  await writeFile(leagueFile, 'league');
  await writeFile(advancedFile, 'advanced');
  for (const key of ['join', 'league', 'intro', 'first-flight', 'advanced']) {
    const url = origin + '/' + key + '.mp4?file=tutorial.mp4';
    const response = await fetch(url, { headers: { Range: 'bytes=1-3' } });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-type'), 'video/mp4');
    assert.equal(await response.text(), key.slice(1, 4));
  }
});

test('教學影片支援完整、開尾及尾端區段，錯誤或複數區段回 416', async t => {
  const { file, url } = await setup(t);
  await writeFile(file, sample);
  for (const [range, start, end] of [
    ['bytes=0-0', 0, 0], ['bytes=2-9', 2, 9], ['bytes=15-', 15, 15],
    ['bytes=4-9999', 4, 15], ['bytes=-4', 12, 15], ['bytes=-20', 0, 15],
  ]) {
    const response = await fetch(url, { headers: { Range: range } });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('accept-ranges'), 'bytes');
    assert.equal(response.headers.get('content-type'), 'video/mp4');
    assert.equal(response.headers.get('content-length'), String(end - start + 1));
    assert.equal(response.headers.get('content-range'), 'bytes ' + start + '-' + end + '/16');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), sample.subarray(start, end + 1));
  }
  const head = await fetch(url, { method: 'HEAD', headers: { Range: 'bytes=3-5' } });
  assert.equal(head.status, 206);
  assert.equal(head.headers.get('content-range'), 'bytes 3-5/16');
  assert.equal(head.headers.get('content-length'), '3');
  assert.equal(await head.text(), '');
  for (const range of ['bytes=16-', 'bytes=6-1', 'bytes=-0', 'bytes=-', 'bytes=1-2,4-7', 'bytes=x-y', 'items=1-2']) {
    const response = await fetch(url, { headers: { Range: range } });
    assert.equal(response.status, 416);
    assert.equal(response.headers.get('content-range'), 'bytes */16');
    assert.equal(response.headers.get('content-length'), '0');
    assert.equal(await response.text(), '');
  }
  await truncate(file, 0);
  const empty = await fetch(url);
  assert.equal(empty.status, 200);
  assert.equal(await empty.text(), '');
  const noBytes = await fetch(url, { headers: { Range: 'bytes=0-' } });
  assert.equal(noBytes.status, 416);
  assert.equal(noBytes.headers.get('content-range'), 'bytes */0');
});

test('中途取消影片串流後，新的區段及教室資料仍可正常讀取', async t => {
  const { file, url, origin } = await setup(t);
  await writeFile(file, sample);
  await truncate(file, 8 * 1024 * 1024);
  for (let i = 0; i < 3; i++) {
    const response = await fetch(url);
    const reader = response.body.getReader();
    assert.equal((await reader.read()).done, false);
    await reader.cancel();
  }
  const fresh = await fetch(url, { headers: { Range: 'bytes=0-15' } });
  assert.deepEqual(Buffer.from(await fresh.arrayBuffer()), sample);
  assert.equal((await fetch(origin + '/api/scoreboard')).status, 200);
});
