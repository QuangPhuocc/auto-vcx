// Chọn ô "Động cơ / Dòng xe" từ mô tả xe. Trả về mã trong EV_MODELS.
const PATTERNS: [RegExp, string][] = [
  [/minio/, 'Minio Green'],
  [/herio/, 'Herio Green'],
  [/nerio/, 'Nerio Green'],
  [/limo[- ]?green/, 'Limo Green'],
  [/\bmpv[- ]?7\b/, 'MPV7'],
  [/\b(vf[- ]?)?e[- ]?34\b/, 'VFe34'],
  [/\bvf[- ]?2\b/, 'VF2'],
  [/\bvf[- ]?wild\b/, 'VF Wild'],
  [/\bec[- ]?van\b/, 'EC Van'],
  [/\bvf[- ]?3\b/, 'VF3'],
  [/\bvf[- ]?5\b/, 'VF5'],
  [/\bvf[- ]?6\b/, 'VF6'],
  [/\bvf[- ]?7\b/, 'VF7'],
  [/\bvf[- ]?8\b/, 'VF8'],
  [/\bvf[- ]?9\b/, 'VF9'],
  [/hybrid|\bphev\b|\bhev\b|e:hev|\d\.\dhv\b/, 'hybrid'],
  // Xe điện không có biểu phí riêng
  [/\b(lac hong|ev|xe dien|thuan dien|wuling|taycan|eq[abes]|atto|dolphin)\b/, 'other'],
];

export const detectEvModel = (text: string): string => {
  const plain = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
  return PATTERNS.find(([re]) => re.test(plain))?.[1] ?? 'gas';
};
