// 只提供隨遊戲發行的教學影片，路徑由伺服器決定，不從網址或查詢參數取檔名。
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

const tutorial = new URL('../tutorial.mp4', import.meta.url);
const readOnly = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

// 支援播放器拖曳進度列時請求的單一區段，起點和終點都包含在內。
function byteRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

function empty(res, status) {
  res.writeHead(status, { 'Content-Length': 0 });
  res.end();
}

export async function serveTutorial(req, res, file = tutorial) {
  let handle;
  try {
    handle = await open(file, readOnly);
    const stat = await handle.stat();
    if (res.destroyed) return;
    if (!stat.isFile() || !Number.isSafeInteger(stat.size)) return empty(res, 404);
    const { size } = stat;
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    const partial = req.headers.range !== undefined;
    const range = partial ? byteRange(req.headers.range, size) : { start: 0, end: size - 1 };
    if (!range) {
      res.setHeader('Content-Range', 'bytes */' + size);
      return empty(res, 416);
    }
    const { start, end } = range;
    if (partial) res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    res.writeHead(partial ? 206 : 200, { 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD' || !size) return res.end();
    // 使用同一個檔案描述符讀取。學生切換影片或中斷下載時，pipeline 會一併停止讀檔。
    await pipeline(handle.createReadStream({ start, end }), res);
  } catch (error) {
    if (res.destroyed) return;
    if (res.headersSent) return res.destroy();
    empty(res, ['ENOENT', 'ENOTDIR', 'EISDIR', 'EACCES', 'ELOOP'].includes(error.code) ? 404 : 500);
  } finally {
    await handle?.close().catch(() => {});
  }
}
