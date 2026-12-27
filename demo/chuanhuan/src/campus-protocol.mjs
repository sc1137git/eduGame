// 簽章只用於校內入口與老師電腦之間。學生頁既不需要也不持有配對碼。
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { studentTarget } from './campus-link.js';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const LEASE_MS = 15000, CLOCK_SKEW_MS = 45000;
export function newPairKey() {
  return Array.from({ length: 20 }, () => alphabet[randomInt(alphabet.length)]).join('');
}
export function normalizePairKey(raw) {
  const s = typeof raw === 'string' ? raw.replace(/[\s-]/g, '').toUpperCase() : '';
  return /^[A-HJ-NP-Z2-9]{20}$/.test(s) ? s : '';
}
function mac(key, m) {
  const body = JSON.stringify(['chuanhuan-campus/v1', m.session, m.seq, m.at, m.url, m.online]);
  return createHmac('sha256', key).update(body).digest();
}
export function signPulse(key, { session, seq, at, url, online }) {
  const k = normalizePairKey(key);
  if (!k) throw new Error('配對碼格式有誤。');
  const m = { session, seq, at, url, online };
  return { ...m, signature: mac(k, m).toString('hex') };
}
export function verifyPulse(key, m, now = Date.now()) {
  const k = normalizePairKey(key);
  if (!k || !m || typeof m !== 'object' || Array.isArray(m) || Object.keys(m).length !== 6 ||
      typeof m.session !== 'string' || !/^[a-f0-9]{32}$/.test(m.session) ||
      !Number.isSafeInteger(m.seq) || m.seq <= 0 || !Number.isSafeInteger(m.at) ||
      !Number.isFinite(now) || Math.abs(m.at - now) > CLOCK_SKEW_MS ||
      typeof m.online !== 'boolean' || !studentTarget(m.url) ||
      typeof m.signature !== 'string' || !/^[a-f0-9]{64}$/.test(m.signature)) return false;
  return timingSafeEqual(mac(k, m), Buffer.from(m.signature, 'hex'));
}

// 上線通知和教室回覆使用不同的識別字。入口只在配對的教室正確回覆後才轉送資料。
export function classroomProof(key, session, nonce) {
  if (typeof nonce !== 'string' || !/^[a-f0-9]{32}$/.test(nonce)) return '';
  return createHmac('sha256', key).update(JSON.stringify(['chuanhuan-relay/v1', session, nonce])).digest('hex');
}
export function checkClassroomProof(key, session, nonce, proof) {
  const expected = classroomProof(key, session, nonce);
  if (!expected || typeof proof !== 'string' || !/^[a-f0-9]{64}$/.test(proof)) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(proof));
}
