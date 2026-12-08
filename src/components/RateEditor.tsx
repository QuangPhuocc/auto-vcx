import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Copy, Link2, Plus, Search, Trash2 } from 'lucide-react';
import type { InsuranceCompany, RateRule, RateSubRule } from '../types';
import { EV_MODELS } from '../constants';

interface Vehicle {
  id: string;
  name: string;
  group: string;
}

interface RateEditorProps {
  rates: RateRule[];
  onChange: (updater: (prev: RateRule[]) => RateRule[]) => void;
  vehicles: Vehicle[];
  companies: InsuranceCompany[];
  companyId: string;
  onCompanyChange: (id: string) => void;
  isEV: boolean;
  onEngineChange: (isEV: boolean) => void;
}

const AGE_LABELS = ['< 3 năm', '3 – 6 năm', '6 – 10 năm', '10 – 15 năm', '15 – 20 năm', '> 20 năm'];

const modelKey = (m?: string | null) => (!m || m === 'Mọi dòng xe' ? '' : m);
const emptyBand = (): RateSubRule => ({ maxVal: null, rates: [0, 0, 0, 0], minPremium: null, deductible: null });
const tidy = (v: number) => Number(v.toFixed(4));
const hasRate = (records: RateRule[]) => records.some(r => r.rules.some(s => s.rates.some(x => Number(x) > 0)));

// Two vehicle types share a rate table when every number in it is the same.
const signature = (records: RateRule[]) =>
  JSON.stringify(
    [...records]
      .sort((a, b) => modelKey(a.evModel).localeCompare(modelKey(b.evModel)))
      .map(r => [
        modelKey(r.evModel),
        r.rules.map(s => [
          s.maxVal,
          AGE_LABELS.map((_, i) => {
            const v = s.rates[i] ?? s.rates[s.rates.length - 1] ?? 0;
            return tidy(Number(v));
          }),
          s.minPremium || 0,
          s.deductible || 0,
          s.year || 0,
          s.lowerDeductibleFactor || 0
        ])
      ])
  );

const sortBands = (bands: RateSubRule[]) =>
  [...bands].sort((a, b) => (a.maxVal ?? Infinity) - (b.maxVal ?? Infinity));

// Index 4 and 5 may be absent: the quote engine then reuses the last stored rate.
const setAgeRate = (rates: number[], index: number, value: number | null): number[] => {
  const next = [...rates];
  if (value === null && index >= 4) {
    if (index === next.length - 1) return next.slice(0, index);
    if (index < next.length) next[index] = next[index - 1] ?? 0;
    return next;
  }
  while (next.length < index) next.push(next[next.length - 1] ?? 0);
  next[index] = value ?? 0;
  return next;
};

// Text input that keeps what the user is typing ("0," or "1.") and accepts a decimal comma.
function NumberCell({ value, onCommit, placeholder, className, format, parse, label }: {
  value: number | null;
  onCommit: (v: number | null) => void;
  placeholder?: string;
  className: string;
  format: (v: number) => string;
  parse: (text: string) => number | null;
  label: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={draft ?? (value === null ? '' : format(value))}
      placeholder={placeholder}
      onFocus={e => {
        setDraft(value === null ? '' : format(value));
        const el = e.target;
        requestAnimationFrame(() => el.select());
      }}
      onChange={e => {
        setDraft(e.target.value);
        onCommit(parse(e.target.value));
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
      className={className}
    />
  );
}

const parsePercent = (text: string) => {
  const n = parseFloat(text.replace('%', '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const formatPercent = (v: number) => String(tidy(v)).replace('.', ',');
const parseMoney = (text: string) => {
  const digits = text.replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : null;
};
const formatMoney = (v: number) => v.toLocaleString('vi-VN');

// Upper limit of a value band, in millions. Committed on blur so rows do not jump while typing.
function LimitInput({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label="Ngưỡng giá trị xe (triệu)"
      value={draft ?? String(value / 1e6)}
      onFocus={() => setDraft(String(value / 1e6))}
      onChange={e => setDraft(e.target.value.replace(/\D/g, ''))}
      onBlur={() => {
        const millions = parseInt(draft ?? '', 10);
        if (millions > 0) onCommit(millions * 1e6);
        setDraft(null);
      }}
      onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
      className="w-14 text-center rounded-md border border-slate-300 bg-white py-0.5 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
    />
  );
}

export default function RateEditor({
  rates, onChange, vehicles, companies, companyId, onCompanyChange, isEV, onEngineChange
}: RateEditorProps) {
  const [selectedId, setSelectedId] = useState('');
  const [model, setModel] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'filled' | 'empty'>('all');
  const [linkedIds, setLinkedIds] = useState<string[]>([]);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyTargets, setCopyTargets] = useState<string[]>([]);

  const selected = vehicles.find(v => v.id === selectedId) ?? vehicles[0];

  useEffect(() => {
    setLinkedIds([]);
    setCopyOpen(false);
    setCopyTargets([]);
    setModel('');
  }, [selected?.id, companyId, isEV]);

  const recordsByVehicle = useMemo(() => {
    const map = new Map<string, RateRule[]>();
    rates.forEach(r => {
      if (r.companyId !== companyId || r.isEV !== isEV) return;
      map.set(r.carType, [...(map.get(r.carType) ?? []), r]);
    });
    return map;
  }, [rates, companyId, isEV]);

  // Number the distinct tables in list order, so identical ones are visible at a glance.
  const tableNumbers = useMemo(() => {
    const numberBySignature = new Map<string, number>();
    const result = new Map<string, number>();
    vehicles.forEach(v => {
      const records = recordsByVehicle.get(v.id) ?? [];
      if (!hasRate(records)) return;
      const sig = signature(records);
      if (!numberBySignature.has(sig)) numberBySignature.set(sig, numberBySignature.size + 1);
      result.set(v.id, numberBySignature.get(sig)!);
    });
    return result;
  }, [vehicles, recordsByVehicle]);

  if (!selected) return null;

  const records = recordsByVehicle.get(selected.id) ?? [];
  const models = records.map(r => modelKey(r.evModel));
  const activeModel = models.includes(model) ? model : (models.includes('') ? '' : models[0] ?? '');
  const record = records.find(r => modelKey(r.evModel) === activeModel);
  const bands = record?.rules.length ? record.rules : [emptyBand()];
  const byYear = bands.some(b => b.year);
  const addableModels = EV_MODELS.filter(m => m.id !== 'gas' && m.id !== 'other' && !models.includes(m.id));

  const sameTableIds = vehicles
    .filter(v => v.id !== selected.id && tableNumbers.has(v.id) && tableNumbers.get(v.id) === tableNumbers.get(selected.id))
    .map(v => v.id);

  const cloneBands = (source: RateSubRule[]) => source.map(s => ({ ...s, rates: [...s.rates] }));

  // Writes the given bands to every target vehicle type, creating the record when missing.
  const writeBands = (targets: string[], nextBands: RateSubRule[]) => {
    onChange(prev => {
      const result = [...prev];
      targets.forEach(carType => {
        const index = result.findIndex(r =>
          r.companyId === companyId && r.carType === carType && r.isEV === isEV && modelKey(r.evModel) === activeModel
        );
        if (index >= 0) {
          result[index] = { ...result[index], rules: cloneBands(nextBands) };
        } else {
          result.push({
            id: `${carType}_${companyId}${isEV ? '_ev' : ''}${activeModel ? '_' + activeModel : ''}`,
            carType,
            companyId,
            isEV,
            evModel: activeModel || null,
            rules: cloneBands(nextBands)
          });
        }
      });
      return result;
    });
  };

  const save = (nextBands: RateSubRule[]) => writeBands([selected.id, ...linkedIds], nextBands);
  const patchBand = (index: number, patch: Partial<RateSubRule>) =>
    save(bands.map((b, i) => (i === index ? { ...b, ...patch } : b)));

  const addYear = () => {
    const years = bands.map(b => b.year ?? 0);
    const oldest = bands.reduce((a, b) => ((b.year ?? 0) < (a.year ?? 0) ? b : a));
    save([...bands, { ...oldest, rates: [...oldest.rates], year: Math.min(...years) - 1 }]);
  };

  // A new per-model table starts with the current year and no rate, so nothing changes until filled in.
  const addModelTable = (id: string) => {
    if (!id) return;
    onChange(prev => [...prev, {
      id: `${selected.id}_${companyId}_ev_${id}`,
      carType: selected.id,
      companyId,
      isEV: true,
      evModel: id,
      rules: [{ maxVal: null, rates: [0], minPremium: null, deductible: null, year: new Date().getFullYear() }]
    }]);
    setModel(id);
  };

  const removeModelTable = () => {
    if (!window.confirm(`Xoá bảng phí riêng của ${activeModel}?`)) return;
    onChange(prev => prev.filter(r => r !== record));
  };

  const addBand = () => {
    const limits = bands.map(b => b.maxVal).filter((v): v is number => v !== null);
    const nextLimit = limits.length ? Math.max(...limits) + 200e6 : 500e6;
    const template = bands.find(b => b.maxVal === null) ?? bands[bands.length - 1];
    save(sortBands([...bands, { ...template, rates: [...template.rates], maxVal: nextLimit }]));
  };

  const warnings: string[] = [];
  const limitKeys = bands.map(b => (byYear ? `${b.year}|${b.maxVal}` : b.maxVal));
  if (byYear) {
    if (new Set(limitKeys).size !== limitKeys.length) warnings.push('Có năm sản xuất bị trùng: app chỉ tính theo dòng đầu tiên.');
  } else if (!limitKeys.includes(null)) {
    warnings.push('Chưa có khoảng "trở lên": xe có giá trị cao hơn ngưỡng cuối sẽ không ra phí.');
  }
  if (!byYear && new Set(limitKeys).size !== limitKeys.length) {
    warnings.push('Có nhiều dòng trùng khoảng giá trị: app chỉ tính theo dòng đầu tiên, các dòng sau không được dùng.');
  }

  const maxRate = Math.max(0, ...bands.flatMap(b => b.rates.map(Number)));
  const minRate = Math.min(maxRate, ...bands.flatMap(b => b.rates.map(Number)).filter(v => v > 0));
  const heat = (v: number) => {
    if (!v) return undefined;
    const t = maxRate === minRate ? 0.35 : (v - minRate) / (maxRate - minRate);
    return { backgroundColor: `hsl(${215 - t * 190} 90% ${95 - t * 12}%)` };
  };

  const rangeText = (index: number) => {
    const from = index === 0 ? null : bands[index - 1].maxVal;
    const to = bands[index].maxVal;
    if (to === null) return from === null ? 'Mọi giá trị xe' : `Từ ${from / 1e6} triệu trở lên`;
    return from === null ? 'Dưới' : `Từ ${from / 1e6} đến dưới`;
  };

  const needle = search.trim().toLowerCase();
  const visible = vehicles.filter(v => {
    if (needle && !v.name.toLowerCase().includes(needle)) return false;
    if (filter === 'filled') return tableNumbers.has(v.id);
    if (filter === 'empty') return !tableNumbers.has(v.id);
    return true;
  });
  const groups = [...new Set(vehicles.map(v => v.group))];
  const nameOf = (id: string) => vehicles.find(v => v.id === id)?.name ?? id;

  const toggleTargets = (ids: string[], on: boolean) =>
    setCopyTargets(prev => (on ? [...new Set([...prev, ...ids])] : prev.filter(id => !ids.includes(id))));

  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
      active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
    }`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {companies.map(c => (
          <button key={c.id} type="button" onClick={() => onCompanyChange(c.id)} className={chip(c.id === companyId)}>
            {c.name}
          </button>
        ))}
        <div className="ml-auto flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
          {[false, true].map(ev => (
            <button
              key={String(ev)}
              type="button"
              onClick={() => onEngineChange(ev)}
              className={`px-3 py-1.5 rounded-lg ${isEV === ev ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
            >
              {ev ? 'Xe điện' : 'Xe xăng/dầu'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {/* Vehicle type list */}
        <aside className="w-full lg:w-80 shrink-0 rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-2 space-y-2 border-b border-slate-100 bg-slate-50">
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2">
              <Search size={13} className="text-slate-400" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Tìm loại xe..."
                className="w-full py-1.5 text-xs outline-none"
              />
            </div>
            <div className="flex gap-1">
              {([['all', `Tất cả ${vehicles.length}`], ['filled', `Có phí ${tableNumbers.size}`], ['empty', `Trống ${vehicles.length - tableNumbers.size}`]] as const).map(([key, text]) => (
                <button key={key} type="button" onClick={() => setFilter(key)} className={`flex-1 ${chip(filter === key)} !px-1 !py-1`}>
                  {text}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-72 lg:max-h-[600px] overflow-y-auto">
            {groups.map(group => {
              const items = visible.filter(v => v.group === group);
              if (!items.length) return null;
              return (
                <div key={group}>
                  <div className="sticky top-0 bg-slate-100 px-3 py-1 text-[10px] font-extrabold text-slate-500 uppercase">{group}</div>
                  {items.map(v => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedId(v.id)}
                      className={`w-full flex items-center gap-2 text-left px-3 py-2 text-xs border-l-4 ${
                        v.id === selected.id ? 'border-blue-600 bg-blue-50 font-bold text-blue-900' : 'border-transparent hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="flex-1">{v.name}</span>
                      {tableNumbers.has(v.id) ? (
                        <span
                          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black"
                          style={{
                            backgroundColor: `hsl(${(tableNumbers.get(v.id)! * 67) % 360} 75% 90%)`,
                            color: `hsl(${(tableNumbers.get(v.id)! * 67) % 360} 70% 28%)`
                          }}
                        >
                          Bảng {tableNumbers.get(v.id)}
                        </span>
                      ) : (
                        <span className="shrink-0 text-[10px] font-bold text-slate-400">Trống</span>
                      )}
                    </button>
                  ))}
                </div>
              );
            })}
            {!visible.length && <p className="p-4 text-center text-xs text-slate-400">Không có loại xe phù hợp</p>}
          </div>
        </aside>

        {/* Rate table of the selected vehicle type */}
        <section className="flex-1 min-w-0 w-full space-y-3">
          <div>
            <h4 className="font-black text-slate-800 text-base">{selected.name}</h4>
            <p className="text-xs text-slate-500">
              {sameTableIds.length
                ? `Đang giống hệt ${sameTableIds.length} loại xe khác: ${sameTableIds.map(nameOf).join('; ')}`
                : tableNumbers.has(selected.id) ? 'Bảng phí riêng của loại xe này.' : 'Chưa có phí. Thêm khoảng giá trị và nhập tỉ lệ bên dưới.'}
            </p>
          </div>

          {(sameTableIds.length > 0 || linkedIds.length > 0) && (
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={linkedIds.length > 0}
                onChange={e => setLinkedIds(e.target.checked ? sameTableIds : [])}
              />
              <Link2 size={13} />
              Sửa một lần, áp dụng luôn cho {linkedIds.length || sameTableIds.length} loại xe cùng bảng
            </label>
          )}

          {isEV && (
            <div className="flex flex-wrap items-center gap-1.5">
              {models.length > 1 && models.map(m => (
                <button key={m} type="button" onClick={() => setModel(m)} className={chip(m === activeModel)}>
                  {m || 'Mọi dòng xe'}
                </button>
              ))}
              <select
                value=""
                aria-label="Thêm phí riêng cho dòng xe"
                onChange={e => addModelTable(e.target.value)}
                className="rounded-lg border border-dashed border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-500 outline-none"
              >
                <option value="">+ Phí riêng theo dòng xe</option>
                {addableModels.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          )}

          {warnings.map(w => (
            <p key={w} className="flex items-start gap-2 text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              <AlertTriangle size={14} className="shrink-0" /> {w}
            </p>
          ))}

          {byYear ? (
            <>
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-[11px] font-bold border-b border-slate-200">
                      <th className="p-2 text-left">Năm sản xuất</th>
                      <th className="p-2 text-center text-blue-700">Tỉ lệ phí (%)</th>
                      <th className="p-2 text-center">Phí tối thiểu (đ)</th>
                      <th className="p-2 text-center">Khấu trừ (đ)</th>
                      <th className="p-2 text-center" title="Nhân vào tỉ lệ khi khách chọn khấu trừ thấp hơn mức chuẩn">Hệ số giảm khấu trừ</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {bands.map((band, index) => (
                      <tr key={`${selected.id}-${activeModel}-${index}`} className="border-b border-slate-100 last:border-0">
                        <td className="p-2 font-black text-slate-700">{band.year}</td>
                        <td className="p-0.5">
                          <div style={heat(Number(band.rates[0] ?? 0))} className="rounded-lg border border-slate-200 focus-within:ring-2 focus-within:ring-blue-500">
                            <NumberCell
                              label={`Tỉ lệ năm ${band.year}`}
                              value={Number(band.rates[0]) || null}
                              placeholder="–"
                              format={formatPercent}
                              parse={parsePercent}
                              onCommit={v => patchBand(index, { rates: [v ?? 0] })}
                              className="w-full min-w-[4rem] bg-transparent py-2 text-center text-sm font-bold text-slate-800 outline-none"
                            />
                          </div>
                        </td>
                        {(['minPremium', 'deductible', 'lowerDeductibleFactor'] as const).map(field => (
                          <td key={field} className="p-0.5 text-center">
                            <NumberCell
                              label={`${field} năm ${band.year}`}
                              value={band[field] ?? null}
                              placeholder={field === 'lowerDeductibleFactor' ? '–' : 'mặc định'}
                              format={field === 'lowerDeductibleFactor' ? formatPercent : formatMoney}
                              parse={field === 'lowerDeductibleFactor' ? parsePercent : parseMoney}
                              onCommit={v => patchBand(index, { [field]: v })}
                              className="w-24 rounded-lg border border-slate-200 py-2 text-center font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </td>
                        ))}
                        <td className="p-1 text-center">
                          {bands.length > 1 && (
                            <button type="button" title="Xoá năm này" onClick={() => save(bands.filter((_, i) => i !== index))} className="p-1 text-slate-300 hover:text-red-600">
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-500">
                Bảng riêng của {activeModel}. Năm sản xuất không có trong bảng thì app tính theo phí "Mọi dòng xe".
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={addYear} className={`${chip(false)} flex items-center gap-1.5`}>
                  <Plus size={13} /> Thêm năm cũ hơn
                </button>
                <button type="button" onClick={() => save([{ ...bands[0], rates: [...bands[0].rates], year: Math.max(...bands.map(b => b.year ?? 0)) + 1 }, ...bands])} className={`${chip(false)} flex items-center gap-1.5`}>
                  <Plus size={13} /> Thêm năm mới hơn
                </button>
                <button type="button" onClick={() => setCopyOpen(o => !o)} className={`${chip(copyOpen)} flex items-center gap-1.5`}>
                  <Copy size={13} /> Chép bảng này sang loại xe khác
                </button>
                <button type="button" onClick={removeModelTable} className={`${chip(false)} flex items-center gap-1.5`}>
                  <Trash2 size={13} /> Xoá bảng riêng
                </button>
              </div>
            </>
          ) : (
          <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-[11px] font-bold">
                  <th className="p-2 text-left min-w-[170px]" rowSpan={2}>Giá trị xe (triệu)</th>
                  <th className="pt-2 text-center text-blue-700" colSpan={6}>Tỉ lệ phí (%) theo tuổi xe</th>
                  <th className="p-2 text-center" rowSpan={2}>Phí tối thiểu (đ)</th>
                  <th className="p-2 text-center" rowSpan={2}>Khấu trừ (đ)</th>
                  <th rowSpan={2} />
                </tr>
                <tr className="bg-slate-50 text-blue-700 text-[11px] font-bold border-b border-slate-200">
                  {AGE_LABELS.map(label => <th key={label} className="p-1.5 whitespace-nowrap">{label}</th>)}
                </tr>
              </thead>
              <tbody>
                {bands.map((band, index) => (
                  <tr key={`${selected.id}-${activeModel}-${index}`} className="border-b border-slate-100 last:border-0">
                    <td className="p-2 font-bold text-slate-700 whitespace-nowrap">
                      {rangeText(index)}
                      {band.maxVal !== null && (
                        <span className="ml-1.5">
                          <LimitInput
                            value={band.maxVal}
                            onCommit={maxVal => save(sortBands(bands.map((b, i) => (i === index ? { ...b, maxVal } : b))))}
                          />
                        </span>
                      )}
                    </td>
                    {AGE_LABELS.map((label, age) => {
                      const stored = band.rates[age];
                      const inherited = stored === undefined ? Number(band.rates[band.rates.length - 1] ?? 0) : null;
                      return (
                        <td key={label} className="p-0.5">
                          <div style={heat(Number(stored ?? 0))} className="rounded-lg border border-slate-200 focus-within:ring-2 focus-within:ring-blue-500">
                            <NumberCell
                              label={`Tỉ lệ ${label}`}
                              value={stored === undefined || Number(stored) === 0 ? null : Number(stored)}
                              placeholder={inherited ? formatPercent(inherited) : '–'}
                              format={formatPercent}
                              parse={parsePercent}
                              onCommit={v => patchBand(index, { rates: setAgeRate(band.rates, age, v) })}
                              className="w-full min-w-[3.5rem] bg-transparent py-2 text-center text-sm font-bold text-slate-800 outline-none placeholder:font-medium placeholder:italic placeholder:text-slate-300"
                            />
                          </div>
                        </td>
                      );
                    })}
                    {(['minPremium', 'deductible'] as const).map(field => (
                      <td key={field} className="p-0.5">
                        <NumberCell
                          label={field === 'minPremium' ? 'Phí tối thiểu' : 'Mức khấu trừ'}
                          value={band[field] ?? null}
                          placeholder="mặc định"
                          format={formatMoney}
                          parse={parseMoney}
                          onCommit={v => patchBand(index, { [field]: v })}
                          className="w-24 rounded-lg border border-slate-200 py-2 text-center font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </td>
                    ))}
                    <td className="p-1 text-center">
                      {bands.length > 1 && (
                        <button
                          type="button"
                          title="Xoá khoảng giá trị này"
                          onClick={() => save(bands.filter((_, i) => i !== index))}
                          className="p-1 text-slate-300 hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-slate-500">
            Màu càng ấm là tỉ lệ càng cao. Số mờ in nghiêng: ô chưa nhập, app dùng theo cột trước. Gõ được cả dấu phẩy lẫn dấu chấm.
          </p>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addBand} className={`${chip(false)} flex items-center gap-1.5`}>
              <Plus size={13} /> Thêm khoảng giá trị
            </button>
            <button type="button" onClick={() => setCopyOpen(o => !o)} className={`${chip(copyOpen)} flex items-center gap-1.5`}>
              <Copy size={13} /> Chép bảng này sang loại xe khác
            </button>
          </div>
          </>
          )}

          {copyOpen && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto">
                {groups.map(group => {
                  const ids = vehicles.filter(v => v.group === group && v.id !== selected.id).map(v => v.id);
                  if (!ids.length) return null;
                  return (
                    <div key={group} className="space-y-1">
                      <label className="flex items-center gap-2 text-[11px] font-extrabold text-slate-600 uppercase cursor-pointer">
                        <input type="checkbox" checked={ids.every(id => copyTargets.includes(id))} onChange={e => toggleTargets(ids, e.target.checked)} />
                        {group}
                      </label>
                      {ids.map(id => (
                        <label key={id} className="flex items-start gap-2 pl-4 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={copyTargets.includes(id)} onChange={e => toggleTargets([id], e.target.checked)} />
                          {nameOf(id)}
                        </label>
                      ))}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={!copyTargets.length}
                onClick={() => {
                  writeBands(copyTargets, bands);
                  setCopyTargets([]);
                  setCopyOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold disabled:opacity-40"
              >
                Chép sang {copyTargets.length} loại xe
              </button>
              <span className="ml-3 text-[11px] text-slate-500">Bảng cũ của các loại xe được chọn sẽ bị thay thế. Nhớ bấm Lưu.</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
