// 校內入口只導向已登記的球場。拒絕使用者名稱、別的路徑、非標準 IP 或查詢參數。
export function studentTarget(value) {
  if (typeof value !== 'string' || !/^http:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::[1-9]\d{0,4})?\/student$/.test(value)) return '';
  try {
    const url = new URL(value);
    const [a, b] = url.hostname.split('.').map(Number);
    if (url.href !== value || a === 0 || a >= 224 || (a === 169 && b === 254) ||
        (a === 127 && url.hostname !== '127.0.0.1')) return '';
    return value;
  } catch { return ''; }
}
