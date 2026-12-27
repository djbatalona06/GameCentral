// Squeezes a browser's long connection description into one short line that fits in a small QR square,
// and builds it back. Every part is checked, because notes come from another phone.
const SHAPE = /^SB1~([oa])~([\w+/]{4,64})~([\w+/]{22,128})~([\w-]{43})~([^~]*)$/;
const PLACE = /^(?:\[([\da-f:]{2,45})\]|([\da-f-]{36}\.local|\d{1,3}(?:\.\d{1,3}){3})):(\d{1,5})$/i;

export function pack({ type, sdp }) {
  const get = (name) => sdp.match(new RegExp(`a=${name}:(.+)`))[1].trim();
  const print = get('fingerprint').split(' ')[1].split(':').map((h) => String.fromCharCode(parseInt(h, 16))).join('');
  const places = [...sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gi)].map(([, ip, port]) => (ip.includes(':') ? `[${ip}]:${port}` : `${ip}:${port}`));
  if (!places.length) throw new Error('This phone is not on any Wi-Fi or hotspot.');
  return ['SB1', type[0], get('ice-ufrag'), get('ice-pwd'), btoa(print).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), places.slice(0, 5).join(',')].join('~');
}

export function unpack(note, want) {
  const parts = SHAPE.exec(note);
  if (!parts || parts[1] !== want[0]) throw new Error('That is not a Scrapball square.');
  const [, kind, ufrag, pwd, print, list] = parts;
  const hex = [...atob(print.replace(/-/g, '+').replace(/_/g, '/'))].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase());
  const places = list.split(',').map((p) => PLACE.exec(p)).filter(Boolean).slice(0, 5);
  if (hex.length !== 32 || !places.length) throw new Error('That square is damaged.');
  return {
    type: want,
    sdp: [
      'v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
      ...places.map(([, six, four, port], i) => `a=candidate:${i + 1} 1 udp ${2113937151 - i} ${six ?? four} ${port} typ host`),
      `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, `a=fingerprint:sha-256 ${hex.join(':')}`,
      `a=setup:${kind === 'o' ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:65536', '',
    ].join('\r\n'),
  };
}
