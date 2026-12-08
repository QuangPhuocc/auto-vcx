// Quy tắc riêng của từng hãng mà bảng tỉ lệ phí không diễn tả được.
// Sửa ở đây khi hãng ra công văn / chương trình mới.
import type { NoteLine } from '../components/CompanyNotes';

export interface QuoteContext {
  carType: string;
  carValue: number;
  age: number;
  ageBracket: number;
  evModel: string; // mã trong EV_MODELS
}

export const HYBRID = 'hybrid';
export const isPureEV = (model: string) => model !== 'gas' && model !== HYBRID;

/** Hãng tính xe hybrid theo biểu phí xe điện. Hãng khác không có bảng hybrid thì tính theo xe xăng. */
export const HYBRID_AS_EV = ['DBV'];

/** Hãng ghi mốc giá trị xe kiểu "≤ 500 triệu": xe đúng bằng mốc vẫn thuộc khoảng dưới. */
export const INCLUSIVE_BOUNDS = ['PVI'];

/** Một dòng báo giá thêm (hoặc thay thế) ngoài dòng tính theo biểu phí. */
export interface ProgramLine {
  suffix: string;
  deductible: number;
  rate?: number; // % giá trị xe
  flatPremium?: number; // phí trọn gói, đã gồm VAT
  minPremium?: number;
}

const millions = 1_000_000;
const money = (v: number) => `${new Intl.NumberFormat('vi-VN').format(v)}đ`;

// DBV: chương trình ODO cho xe điện / hybrid không kinh doanh.
const dbvOdoLine = ({ carType, carValue, age, ageBracket, evModel }: QuoteContext): ProgramLine | null => {
  if (evModel === 'gas' || !['personal_under_9', 'training'].includes(carType)) return null;
  if (age >= 10 || carValue < 400 * millions || carValue >= 800 * millions) return null;
  const rates = carValue < 600 * millions ? [1.4, 1.5, 1.8] : [1.25, 1.35, 1.7];
  return { suffix: 'ODO', rate: rates[ageBracket], minPremium: 6 * millions, deductible: 500_000 };
};

// Bảo Việt SG: VF2, VF3, Minio Green dưới 3 năm bán theo gói, thay cho tỉ lệ phí.
const bvPackages = ({ carType, age, evModel }: QuoteContext): ProgramLine[] => {
  if (age >= 3 || !['VF2', 'VF3', 'Minio Green'].includes(evModel)) return [];
  if (!['personal_under_9', 'grab'].includes(carType)) return [];
  return [
    { suffix: 'PA1', flatPremium: 5 * millions, deductible: carType === 'grab' ? millions : 500_000 },
    { suffix: 'PA2', flatPremium: 4_400_000, deductible: millions },
  ];
};

/** `replacesBase` = true thì bỏ dòng tính theo biểu phí, chỉ hiện các dòng trả về. */
export const programLines = (companyId: string, ctx: QuoteContext): { lines: ProgramLine[]; replacesBase: boolean } => {
  if (companyId === 'DBV') {
    const odo = dbvOdoLine(ctx);
    return { lines: odo ? [odo] : [], replacesBase: false };
  }
  if (companyId === 'BV') {
    const lines = bvPackages(ctx);
    return { lines, replacesBase: lines.length > 0 };
  }
  return { lines: [], replacesBase: false };
};

/** PTI: xe kinh doanh chở người và Grab dưới 3 năm có khấu trừ 500k. */
export const deductibleOverride = (companyId: string, { carType, age }: QuoteContext): number | null =>
  companyId === 'PTI' && age < 3 && ['commercial_under_9', 'commercial_over_9', 'grab'].includes(carType)
    ? 500_000
    : null;

export const MAZDA_MIN_PREMIUM = 6_500_000;

/** PVI: xe Mazda giảm theo mức riêng trên biểu phí gốc. Trả về null nếu loại xe không áp dụng. */
export const mazdaDiscount = ({ carType, carValue, evModel }: QuoteContext): number | null => {
  if (/^(truck|trailer|tractor)/.test(carType)) return null;
  if (carValue <= 500 * millions) {
    const familyType = ['personal_under_9', 'personal_over_9', 'money_car', 'pickup', 'van_minivan', 'pickup_other'].includes(carType);
    return isPureEV(evModel) || (familyType && carValue <= 300 * millions) ? 0 : 0.05;
  }
  if (carValue <= 700 * millions) return 0.1;
  if (carValue <= 800 * millions) return 0.25;
  return 0.35;
};

// DBV: các ô xe xăng/dầu trên biểu phí chỉ ghi BS01, BS06.
const dbvWithoutBS02 = ({ carType, carValue, ageBracket }: QuoteContext): boolean => {
  if (['taxi', 'self_drive'].includes(carType)) return false;
  if (carType === 'personal_under_9') return ageBracket >= (carValue < 800 * millions ? 2 : 3);
  if (['commercial_under_9', 'grab'].includes(carType)) return ageBracket >= (carValue < 500 * millions ? 1 : 2);
  if (['commercial_interprovincial', 'bus_interprovincial'].includes(carType)) return ageBracket >= 2;
  if (['pickup', 'van_minivan', 'pickup_other'].includes(carType)) return ageBracket >= (carValue < 500 * millions ? 2 : 3);
  return ageBracket >= 3;
};

// MIC (từ 01/06/2026): mức giảm tối đa cho xe kinh doanh chở người, phải trình duyệt.
const micMaxDiscount = ({ carType, age }: QuoteContext): { percent: number; floor: number } | null => {
  if (['commercial_under_9', 'grab'].includes(carType)) {
    return age >= 3 && age < 6 ? { percent: 10, floor: 6 * millions } : null;
  }
  if (['taxi', 'commercial_interprovincial', 'bus_interprovincial'].includes(carType)) return { percent: 10, floor: 0 };
  if (carType === 'commercial_over_9') return { percent: age < 3 ? 5 : 10, floor: 0 };
  return null;
};

interface QuotedLine {
  company: { id: string; name: string };
  lineId: string;
  basePremium: number;
}

/** Ghi chú sinh ra theo đúng xe đang báo giá. `customer` nằm trong ảnh gửi khách, `internal` thì không. */
export const programNotes = (quoted: QuotedLine[], ctx: QuoteContext): { customer: NoteLine[]; internal: NoteLine[] } => {
  const customer: NoteLine[] = [];
  const internal: NoteLine[] = [];
  const find = (lineId: string) => quoted.find(q => q.lineId === lineId);
  const add = (list: NoteLine[], q: QuotedLine, text: string) => list.push({ companyName: q.company.name, text });

  const odo = find('DBV:ODO');
  if (odo) add(customer, odo, 'chỉ áp dụng khi xe chạy không quá 3.600 km/tháng (tính theo đồng hồ ODO). Xe mới 100% không cần kiểm tra.');

  const dbv = find('DBV');
  if (dbv && ctx.evModel === 'gas' && dbvWithoutBS02(ctx)) {
    add(customer, dbv, 'mức phí này chỉ gồm điều khoản bổ sung BS01, BS06 (không có BS02).');
  }

  const pti = find('PTI');
  if (pti && isPureEV(ctx.evModel)) add(customer, pti, 'giá trị xe điện tham gia bảo hiểm phải gồm cả giá trị pin.');
  if (pti && /^truck_(commercial|non_commercial)/.test(ctx.carType)) {
    add(internal, pti, 'biểu phí chia theo mốc 3 / 8 / 15 tấn, app chia mốc 10 tấn. Xe dưới 3 tấn (6–10 năm là 1,2%) và xe từ 15 tấn (10–15 năm là 1,75%) cần đối chiếu lại.');
  }

  const pvi = find('PVI');
  if (pvi) add(internal, pvi, 'hạn chế khai thác tại TP Thái Nguyên và toàn tỉnh Khánh Hòa.');

  const bv = quoted.find(q => q.company.id === 'BV');
  if (bv && ctx.evModel !== 'gas' && ctx.age < 6) {
    add(internal, bv, 'phí VinFast / Hybrid theo công văn Bảo Việt SG, chỉ áp dụng khu vực TP.HCM (gồm Vũng Tàu, Bình Dương).');
  }

  const mic = find('MIC');
  const discount = mic && micMaxDiscount(ctx);
  if (mic && discount) {
    const reduced = Math.max(discount.floor, Math.round(mic.basePremium * (100 - discount.percent) / 100));
    if (reduced < mic.basePremium) {
      add(internal, mic, `có thể giảm tối đa ${discount.percent}%, còn ${money(reduced)}. Phải trình duyệt, không áp dụng GSM (Xanh SM) và đơn cấp qua OPES.`);
    }
  }

  return { customer, internal };
};
