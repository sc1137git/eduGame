import { BlockList, isIPv4 } from 'node:net';

const PRIVATE = '10.0.0.0/8,172.16.0.0/12,192.168.0.0/16';
export const loopback = ip => ip === '127.0.0.1' || ip === '::1';
export const ipv4 = ip => ip?.replace(/^::ffff:/i, '');
export const suffix = (port, secure = false) => port === (secure ? 443 : 80) ? '' : ':' + port;

export function campusNetworks(networks = PRIVATE) {
  // BlockList 只拿來比對網段。只有符合清單的來源及目的地可以使用。
  const ranges = new BlockList();
  for (const value of Array.isArray(networks) ? networks : networks.split(',')) {
    const m = value.trim().match(/^([.\d]+)\/(\d{1,2})$/);
    if (!m || !isIPv4(m[1]) || !+m[2] || +m[2] > 32) {
      throw Error('CAMPUS_NETWORKS 請填校內 IPv4 網段，用逗號分隔。例如 192.168.1.0/24,10.10.0.0/16');
    }
    ranges.addSubnet(m[1], +m[2]);
  }
  return ip => loopback(ip) || (isIPv4(ip) && ranges.check(ip));
}

// 反向代理須保留 Host，並自行限制可連入的網段。這裡不採信轉送 IP 標頭。
export function campusHost(origin) {
  if (!origin) return '';
  const match = /^https?:\/\/([a-z\d.-]+)(?::([1-9]\d{0,4}))?\/?$/i.exec(origin);
  if (match && (!match[2] || +match[2] <= 65535) && match[1].split('.').every(
    label => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label)
  )) {
    const u = URL.canParse(origin) && new URL(origin);
    if (u && u.hostname === match[1].toLowerCase()) return u.host;
  }
  throw Error('CAMPUS_ORIGIN 請填校內入口的 HTTP 或 HTTPS 網址，不加路徑。例如 http://fly.school.edu.tw:8090');
}
