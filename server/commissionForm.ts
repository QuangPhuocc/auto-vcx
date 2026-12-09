// Biểu mẫu hoa hồng VCX (bản đã khử trùng hãng) — dùng chung cho màn hình nhập, file Excel mẫu và nạp mặc định.
// Một dòng của biểu mẫu = một mức hoa hồng áp cho một nhóm loại xe (và một khoảng GTX nếu hãng chia bậc).

export type CommissionRule = { maxVal: number | null; rate: number };
export type CommissionGrid = Record<string, Record<string, number | CommissionRule[]>>;

export interface CommissionFormRow {
  key: string;
  companyId: string;
  companyName: string;
  detail: string;
  // loại xe (mã carType) mà dòng này áp dụng
  covers: (carType: string) => boolean;
  // null: một mức cho mọi GTX; số: bậc "GTX dưới <số>"; 'top': bậc cao nhất (không giới hạn)
  band: 'flat' | number | 'top';
}

export const EV_CAR_TYPES = ['personal_under_9_ev', 'personal_over_9_ev'];
const isEv = (ct: string) => EV_CAR_TYPES.includes(ct);
const all = () => true;

// Nhóm xe "hiệu quả" của Bảo Long (theo ghi chú A21-VCX). Xe chưa rõ (phụ thuộc hãng/GTX) lấy mức thấp.
const BL_EFFICIENT = new Set([
  'truck_non_commercial_under_10', 'truck_commercial_under_10', 'truck_refrigerated_under_3_5',
  'personal_over_9', 'personal_over_9_ev', 'bus', 'bus_interprovincial', 'commercial_over_9',
  'specialized_ambulance', 'money_car', 'truck_mining'
]);

export const COMMISSION_FORM_ROWS: CommissionFormRow[] = [
  { key: 'PJI_OTHER', companyId: 'PJI', companyName: 'PJICO GIA ĐỊNH', detail: 'Vật chất xe khác (đã gồm KD công nghệ, grab)', covers: ct => ct !== 'taxi' && !isEv(ct), band: 'flat' },
  { key: 'PJI_TAXI', companyId: 'PJI', companyName: 'PJICO GIA ĐỊNH', detail: 'BH VCX Taxi (không bao gồm Vinasun và Xanh SM)', covers: ct => ct === 'taxi', band: 'flat' },
  { key: 'PJI_EV', companyId: 'PJI', companyName: 'PJICO GIA ĐỊNH', detail: 'BH VCX xe xanh, biển đỏ, biển ngoại giao, biển liên doanh', covers: isEv, band: 'flat' },

  { key: 'PVI_1', companyId: 'PVI', companyName: 'PVI THỦ ĐỨC', detail: 'VCX dưới 500TR', covers: all, band: 500000000 },
  { key: 'PVI_2', companyId: 'PVI', companyName: 'PVI THỦ ĐỨC', detail: 'VCX từ 500-700TR', covers: all, band: 700000000 },
  { key: 'PVI_3', companyId: 'PVI', companyName: 'PVI THỦ ĐỨC', detail: 'VCX từ 701TR - 1 tỷ', covers: all, band: 1000000000 },
  { key: 'PVI_4', companyId: 'PVI', companyName: 'PVI THỦ ĐỨC', detail: 'VCX trên 1 tỷ', covers: all, band: 'top' },

  { key: 'BM', companyId: 'BM', companyName: 'BẢO MINH NINH BÌNH', detail: 'VCX BMNB', covers: all, band: 'flat' },

  { key: 'BL_LOW', companyId: 'BL', companyName: 'BẢO LONG TSN', detail: 'VCX nhóm xe không hiệu quả', covers: ct => !BL_EFFICIENT.has(ct), band: 'flat' },
  { key: 'BL_HIGH', companyId: 'BL', companyName: 'BẢO LONG TSN', detail: 'VCX nhóm xe hiệu quả', covers: ct => BL_EFFICIENT.has(ct), band: 'flat' },

  { key: 'BV', companyId: 'BV', companyName: 'BẢO VIỆT NBD', detail: 'VCX BV', covers: all, band: 'flat' },

  { key: 'DBV', companyId: 'DBV', companyName: 'DBV KINH ĐÔ', detail: 'VCX DBV ST', covers: all, band: 'flat' },

  { key: 'MIC_1', companyId: 'MIC', companyName: 'MIC BSG', detail: 'VCX dưới 700TR không trình giảm phí (bình thường)', covers: ct => !isEv(ct), band: 700000000 },
  { key: 'MIC_2', companyId: 'MIC', companyName: 'MIC BSG', detail: 'VCX trên 700TR không trình giảm phí (bình thường)', covers: ct => !isEv(ct), band: 'top' },
  { key: 'MIC_EV1', companyId: 'MIC', companyName: 'MIC BSG', detail: 'Xe điện không KD - GTX dưới 700TR (bình thường)', covers: isEv, band: 700000000 },
  { key: 'MIC_EV2', companyId: 'MIC', companyName: 'MIC BSG', detail: 'Xe điện không KD - GTX trên 700TR (bình thường)', covers: isEv, band: 'top' },

  { key: 'PTI_1', companyId: 'PTI', companyName: 'PTI THỐNG NHẤT', detail: 'VCX dưới 800TR', covers: all, band: 800000000 },
  { key: 'PTI_2', companyId: 'PTI', companyName: 'PTI THỐNG NHẤT', detail: 'VCX từ 800TR', covers: all, band: 'top' },

  { key: 'TAS', companyId: 'TAS', companyName: 'TASCO', detail: 'VCX TASCO', covers: all, band: 'flat' },
  { key: 'VS', companyId: 'VS', companyName: 'VASS', detail: 'VCX VASS', covers: all, band: 'flat' },
  { key: 'LB', companyId: 'LB', companyName: 'LIBERTY', detail: 'VCX Liberty', covers: all, band: 'flat' }
];

/** Giá trị mặc định theo file "Hoa hồng VCX 2026" (đơn vị: tỷ lệ, 0.17 = 17%). */
export const DEFAULT_FORM_VALUES: Record<string, number> = {
  PJI_OTHER: 0.17, PJI_TAXI: 0.09, PJI_EV: 0.17,
  PVI_1: 0.11, PVI_2: 0.13, PVI_3: 0.15, PVI_4: 0.175,
  BM: 0.18, BL_LOW: 0.18, BL_HIGH: 0.19, BV: 0.13, DBV: 0.21,
  MIC_1: 0.14, MIC_2: 0.15, MIC_EV1: 0.06, MIC_EV2: 0.07,
  PTI_1: 0.15, PTI_2: 0.18, TAS: 0.21, VS: 0.17, LB: 0.14
};

export const ZERO_FORM_VALUES: Record<string, number> = Object.fromEntries(
  COMMISSION_FORM_ROWS.map(r => [r.key, 0])
);

export const COMMISSION_FORM_COMPANY_IDS = Array.from(new Set(COMMISSION_FORM_ROWS.map(r => r.companyId)));

/** Danh sách loại xe: danh mục xe + các mã xe điện. */
export const allCarTypes = (vehicleIds: string[]): string[] =>
  Array.from(new Set([...vehicleIds, ...EV_CAR_TYPES]));

/** Đọc giá trị của một dòng biểu mẫu từ lưới hoa hồng (loại xe đại diện = loại đầu tiên dòng đó bao phủ). */
export const readFormValues = (grid: CommissionGrid, vehicleIds: string[]): Record<string, number> => {
  const types = allCarTypes(vehicleIds);
  const out: Record<string, number> = {};
  for (const row of COMMISSION_FORM_ROWS) {
    const ct = types.find(t => row.covers(t) && grid[t] && grid[t][row.companyId] !== undefined);
    const cell = ct ? grid[ct][row.companyId] : undefined;
    if (cell === undefined || cell === null) { out[row.key] = 0; continue; }
    if (typeof cell === 'number') { out[row.key] = cell; continue; }
    if (!Array.isArray(cell) || cell.length === 0) { out[row.key] = 0; continue; }
    const sorted = [...cell].sort((a, b) => (a.maxVal ?? Infinity) - (b.maxVal ?? Infinity));
    if (row.band === 'flat') out[row.key] = sorted[0].rate;
    else if (row.band === 'top') out[row.key] = sorted[sorted.length - 1].rate;
    else out[row.key] = (sorted.find(r => r.maxVal === row.band) ?? sorted[0]).rate;
  }
  return out;
};

/** Ghi các giá trị biểu mẫu vào lưới (giữ nguyên các hãng không có trong biểu mẫu, vd PJI_STAR). */
export const applyFormValues = (
  grid: CommissionGrid,
  values: Record<string, number>,
  vehicleIds: string[]
): CommissionGrid => {
  const next: CommissionGrid = JSON.parse(JSON.stringify(grid || {}));
  for (const ct of allCarTypes(vehicleIds)) {
    for (const companyId of COMMISSION_FORM_COMPANY_IDS) {
      const rows = COMMISSION_FORM_ROWS.filter(r => r.companyId === companyId && r.covers(ct));
      if (rows.length === 0) continue;
      if (!next[ct]) next[ct] = {};
      const rate = (r: CommissionFormRow) => Number.isFinite(values[r.key]) ? values[r.key] : 0;
      if (rows.length === 1 && rows[0].band === 'flat') {
        next[ct][companyId] = rate(rows[0]);
      } else {
        const rules: CommissionRule[] = rows
          .filter(r => r.band !== 'flat')
          .map(r => ({ maxVal: r.band === 'top' ? null : (r.band as number), rate: rate(r) }))
          .sort((a, b) => (a.maxVal ?? Infinity) - (b.maxVal ?? Infinity));
        next[ct][companyId] = rules.length ? rules : rate(rows[0]);
      }
    }
  }
  return next;
};

/** Chuyển số người dùng nhập/Excel sang tỷ lệ: "17", "17%", "0.17" đều ra 0.17. */
export const parsePercentCell = (raw: unknown): number | null => {
  if (raw === undefined || raw === null || raw === '') return null;
  const s = String(raw).trim();
  const hasPct = s.includes('%');
  const n = parseFloat(s.replace('%', '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return null;
  const rate = hasPct ? n / 100 : n < 1 ? n : n / 100;
  return rate > 1 ? null : rate;
};
