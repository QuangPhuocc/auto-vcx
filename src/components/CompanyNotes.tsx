import React from 'react';
import { Plus, Trash2, AlertCircle, Lock } from 'lucide-react';
import type { CompanyNote, InsuranceCompany } from '../types';

const PERSONAL_CAR_TYPES = ['personal_under_9', 'personal_over_9'];

const removeAccents = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

export const noteApplies = (note: CompanyNote, carType: string) =>
  note.scope === 'all' ||
  (note.scope === 'personal' ? PERSONAL_CAR_TYPES.includes(carType) : note.scope === carType);

/** Trả về tên dòng xe bị hãng từ chối nếu có trong một trong các chuỗi mô tả xe. */
export const findBlockedModel = (company: InsuranceCompany, texts: string[]): string | null => {
  const haystack = removeAccents(texts.join(' | '));
  const blocked = (company.blockedModels || '').split(',').map(m => m.trim()).filter(Boolean);
  return blocked.find(m => haystack.includes(removeAccents(m))) || null;
};

export interface NoteLine {
  companyName: string;
  text: string;
}

export const collectNotes = (companies: InsuranceCompany[], carType: string, internal: boolean): NoteLine[] =>
  companies.flatMap(c =>
    (c.notes || [])
      .filter(n => n.internal === internal && noteApplies(n, carType))
      .map(n => ({ companyName: c.name, text: n.text }))
  );

/** Ghi chú cho khách: nằm trong vùng chụp ảnh báo giá. */
export const QuoteNotes: React.FC<{ lines: NoteLine[] }> = ({ lines }) => {
  if (lines.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-left">
      <h4 className="font-extrabold text-xs flex items-center gap-1.5 text-amber-800 uppercase tracking-tight mb-1">
        <AlertCircle size={14} className="shrink-0" />
        Lưu ý
      </h4>
      <ul className="list-disc pl-4 space-y-0.5 text-[11px] leading-snug text-slate-700 whitespace-normal">
        {lines.map((line, i) => (
          <li key={i}>
            <span className="font-bold">{line.companyName}:</span> {line.text}
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Ghi chú nội bộ: phải đặt ngoài vùng chụp ảnh. */
export const InternalNotes: React.FC<{ lines: NoteLine[] }> = ({ lines }) => {
  if (lines.length === 0) return null;
  return (
    <div className="max-w-[740px] mx-auto w-full rounded-2xl border border-dashed border-slate-400 bg-slate-100 p-3">
      <h4 className="font-extrabold text-xs flex items-center gap-1.5 text-slate-700 uppercase tracking-tight mb-1">
        <Lock size={13} className="shrink-0" />
        Ghi chú nội bộ (không nằm trong ảnh gửi khách)
      </h4>
      <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-600">
        {lines.map((line, i) => (
          <li key={i}>
            <span className="font-bold">{line.companyName}:</span> {line.text}
          </li>
        ))}
      </ul>
    </div>
  );
};

interface CompanyNotesEditorProps {
  notes: CompanyNote[];
  onNotesChange: (notes: CompanyNote[]) => void;
  blockedModels: string;
  onBlockedModelsChange: (value: string) => void;
  vehicles: Array<{ id: string; name: string }>;
}

const fieldClass = 'w-full px-3 py-2 bg-white border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-xs font-medium';

export const CompanyNotesEditor: React.FC<CompanyNotesEditorProps> = ({
  notes, onNotesChange, blockedModels, onBlockedModelsChange, vehicles
}) => {
  const update = (index: number, patch: Partial<CompanyNote>) =>
    onNotesChange(notes.map((n, i) => (i === index ? { ...n, ...patch } : n)));

  return (
    <div className="space-y-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
      <div className="space-y-1.5">
        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Dòng xe không nhận</label>
        <input
          type="text"
          value={blockedModels}
          onChange={e => onBlockedModelsChange(e.target.value)}
          placeholder="VD: Wuling, Bestune"
          className={fieldClass}
        />
        <p className="text-[10px] text-slate-400">Cách nhau bằng dấu phẩy. Gặp dòng xe này thì không báo giá hãng.</p>
      </div>

      <div className="space-y-2">
        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Ghi chú khi báo giá</span>
        {notes.map((note, i) => (
          <div key={i} className="space-y-1.5 p-2 bg-white rounded-xl border border-slate-200">
            <textarea
              value={note.text}
              onChange={e => update(i, { text: e.target.value })}
              rows={2}
              placeholder="Nội dung ghi chú"
              aria-label={`Nội dung ghi chú ${i + 1}`}
              className={fieldClass}
            />
            <select
              value={note.scope}
              onChange={e => update(i, { scope: e.target.value })}
              aria-label={`Loại xe áp dụng ghi chú ${i + 1}`}
              className={fieldClass}
            >
              <option value="all">Mọi loại xe</option>
              <option value="personal">Xe chở người không kinh doanh</option>
              {vehicles.map(v => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                <input type="checkbox" checked={note.internal} onChange={e => update(i, { internal: e.target.checked })} />
                Chỉ nội bộ (khách không thấy)
              </label>
              <button
                type="button"
                onClick={() => onNotesChange(notes.filter((_, j) => j !== i))}
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                title="Xoá ghi chú"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onNotesChange([...notes, { text: '', scope: 'all', internal: false }])}
          className="w-full py-2 border border-dashed border-slate-300 rounded-xl text-xs font-bold text-blue-600 hover:bg-blue-50 flex items-center justify-center gap-1"
        >
          <Plus size={13} /> Thêm ghi chú
        </button>
      </div>
    </div>
  );
};
