import React, { useState, useEffect, useMemo } from 'react';
import {
  FiFileText, FiAward, FiCheckCircle, FiClock, FiAlertTriangle,
  FiSearch, FiChevronLeft, FiChevronRight, FiX, FiCheckSquare, FiGrid,
  FiFolder, FiArrowUpRight, FiCalendar,
} from 'react-icons/fi';
import { supabase } from '../lib/supabaseClient';
import { getDataScope } from '../Maintenance/role_permission';

// ─── PALETTE ──────────────────────────────────────────────────────────────────
const INK = '#14240a';          // darkest green
const PRIMARY = '#4d7c0f';      // main green
const PRIMARY_LIGHT = '#65a30d';
const TINT = '#f1f6e7';         // soft green background
const RED = '#dc2626';
const RED_SOFT = '#fdecec';
const AMBER = '#d97706';
const AMBER_SOFT = '#fef3e2';
const SKY = '#0284c7';
const SKY_SOFT = '#e6f4fb';
const SLATE = '#64748b';
const GRAY_SOFT = '#f1f5f9';
const PERMIT_WARN_DAYS = 30;

const HATCH_GRAY = 'repeating-linear-gradient(135deg, #e6e9ee 0, #e6e9ee 3px, #f5f6f8 3px, #f5f6f8 6px)';
const HATCH_GREEN = 'repeating-linear-gradient(135deg, #4d7c0f 0, #4d7c0f 3px, #5f9014 3px, #5f9014 6px)';
const CARD = 'bg-white border border-slate-200/70 rounded-2xl shadow-[0_1px_2px_rgba(16,24,40,0.04),0_4px_16px_-6px_rgba(16,24,40,0.06)]';

// ─── CUSTOM WALLET ICON (replaces the dollar sign) ────────────────────────────
const WalletIcon = ({ size = 24, strokeWidth = 1.6, className = '', style }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} style={style}>
    <path d="M19 7V5.5A1.5 1.5 0 0 0 17.5 4h-12A2.5 2.5 0 0 0 3 6.5v11A2.5 2.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16" />
    <path d="M3 6.5A2.5 2.5 0 0 0 5.5 9H20a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3.5a2.5 2.5 0 0 1 0-5H21" />
    <circle cx="16.8" cy="13" r=".6" fill="currentColor" />
  </svg>
);

// ─── DATA SCOPE ───────────────────────────────────────────────────────────────
const OWNER_COLS = {
  billing_statements: ['created_by', 'approved_by'],
  fund_requests: ['requested_by', 'approved_by'],
  client_profile: ['created_by', 'approved_by'],
};
const applyScope = (query, table, scope, name) => {
  if (scope !== 'own') return query;
  const safe = String(name || '').replace(/"/g, '\\"');
  return query.or(OWNER_COLS[table].map((c) => `${c}.eq."${safe}"`).join(','));
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const fmtPeso = (n) =>
  '₱' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtPesoShort = (n) => {
  const v = Number(n || 0);
  if (v >= 1e6) return '₱' + (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return '₱' + (v / 1e3).toFixed(1) + 'K';
  return '₱' + v.toFixed(0);
};
const fmtDate = (d) => {
  if (!d) return '—';
  const s = String(d);
  const date = s.length === 10 ? new Date(s + 'T00:00:00') : new Date(d);
  return date.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
};
const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
const daysUntil = (d) => {
  if (!d) return null;
  const target = new Date(String(d).slice(0, 10) + 'T00:00:00');
  return Math.round((target - new Date(new Date().toDateString())) / 86400000);
};
const clientDisplayName = (c) =>
  !c ? 'Unknown client'
    : c.business_name || c.trade_name ||
      [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(' ') || 'Unknown client';
const niceMax = (v) => {
  if (v <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
};

function computeBillingStatus(charge, paid, dueDate) {
  if (Math.max(0, charge - paid) <= 0.005) return 'paid';
  if (paid > 0.005) return 'partial';
  if (dueDate && new Date(dueDate) < new Date(new Date().toDateString())) return 'overdue';
  return 'unpaid';
}

async function fetchBillingSummary(scope, ownerName) {
  let q = supabase
    .from('billing_statements')
    .select('id, soa_number, client_id, soa_date, due_date, status')
    .not('status', 'in', '(draft,pending_approval)')
    .order('due_date', { ascending: true });
  q = applyScope(q, 'billing_statements', scope, ownerName);
  const { data: statements, error } = await q;
  if (error) throw error;

  const ids = (statements || []).map((s) => s.id);
  const clientIds = [...new Set((statements || []).map((s) => s.client_id))];
  const charges = {}, paids = {}, clientMap = {};

  if (ids.length) {
    const [{ data: items }, { data: receipts }] = await Promise.all([
      supabase.from('billing_items').select('billing_id, amount').in('billing_id', ids),
      supabase.from('official_receipts').select('billing_id, amount').in('billing_id', ids),
    ]);
    (items || []).forEach((i) => { charges[i.billing_id] = (charges[i.billing_id] || 0) + (Number(i.amount) || 0); });
    (receipts || []).forEach((r) => { if (r.billing_id) paids[r.billing_id] = (paids[r.billing_id] || 0) + (Number(r.amount) || 0); });
  }
  if (clientIds.length) {
    const { data: clients } = await supabase
      .from('client_profile')
      .select('client_id, business_name, trade_name, first_name, middle_name, last_name')
      .in('client_id', clientIds);
    (clients || []).forEach((c) => { clientMap[c.client_id] = c; });
  }
  return (statements || []).map((s) => {
    const charge = charges[s.id] || 0, paid = paids[s.id] || 0;
    return {
      id: s.id, soa_number: s.soa_number, client_name: clientDisplayName(clientMap[s.client_id]),
      due_date: s.due_date, balance: Math.max(0, charge - paid),
      status: computeBillingStatus(charge, paid, s.due_date),
    };
  });
}

// ─── UI PIECES ────────────────────────────────────────────────────────────────
const PILL = {
  approved: [TINT, PRIMARY, 'Approved'], pending: [GRAY_SOFT, SLATE, 'Pending'],
  rejected: [RED_SOFT, RED, 'Rejected'], overdue: [RED_SOFT, RED, 'Overdue'],
  unpaid: [GRAY_SOFT, SLATE, 'Unpaid'], partial: [AMBER_SOFT, AMBER, 'Partial'],
};
const Pill = ({ status }) => {
  const [bg, color, label] = PILL[status] || PILL.pending;
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-1 rounded-full shrink-0" style={{ background: bg, color }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />{label}
    </span>
  );
};
const Tag = ({ bg, color, children }) => (
  <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full shrink-0 whitespace-nowrap" style={{ background: bg, color }}>{children}</span>
);
const Empty = ({ label }) => (
  <div className="flex flex-col items-center justify-center py-12 text-sm text-center text-slate-400">
    <div className="flex items-center justify-center w-10 h-10 mb-2 rounded-full bg-slate-50"><FiFolder size={16} /></div>
    {label}
  </div>
);
// Plain icon chip: one neutral color everywhere (status is shown by the tags/pills instead)
const ICON_BG = '#f1f5f9';
const ICON_COLOR = '#475569';
const Chip = ({ icon: Icon, size = 'w-9 h-9' }) => (
  <div className={`flex items-center justify-center rounded-xl shrink-0 ${size}`} style={{ background: ICON_BG }}>
    <Icon size={15} strokeWidth={1.8} style={{ color: ICON_COLOR }} />
  </div>
);
const Row = ({ children, onClick }) => (
  <div onClick={onClick} className={`flex items-center gap-3 px-2.5 py-2.5 transition rounded-xl hover:bg-slate-50 ${onClick ? 'cursor-pointer' : ''}`}>{children}</div>
);
const ArrowBtn = ({ onClick }) => (
  <button onClick={onClick} className="flex items-center justify-center w-8 h-8 transition bg-white border rounded-full border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800 shrink-0">
    <FiArrowUpRight size={14} strokeWidth={1.8} />
  </button>
);
const Peso = ({ n, className = '' }) => {
  const [i, d] = fmtPeso(n).split('.');
  return <span className={className}>{i}<span className="text-slate-300">.{d}</span></span>;
};

// Panel: card with title/subtitle; only its body scrolls
const Panel = ({ title, subtitle, count, right, children, className = '', bodyClass = '' }) => (
  <section className={`flex flex-col min-h-0 ${CARD} ${className}`}>
    <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100 shrink-0">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold truncate text-slate-900">{title}</h2>
          {count !== undefined && <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-slate-100 text-slate-500">{count}</span>}
        </div>
        {subtitle && <p className="mt-0.5 text-[11px] text-slate-400 truncate">{subtitle}</p>}
      </div>
      {right}
    </header>
    <div className={`flex-1 min-h-0 px-3 py-3 overflow-y-auto ${bodyClass}`}>{children}</div>
  </section>
);

// KPI card: colored icon chip, big number, soft label
const Kpi = ({ icon: Icon, label, value, sub, onClick }) => (
  <button onClick={onClick} className={`relative flex flex-col p-5 overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-lg ${CARD}`}>
    <div className="flex items-center justify-between">
      <div className="flex items-center justify-center w-10 h-10 rounded-xl" style={{ background: ICON_BG }}>
        <Icon size={20} strokeWidth={1.6} style={{ color: ICON_COLOR }} />
      </div>
      <FiArrowUpRight size={14} className="text-slate-300" />
    </div>
    <p className="mt-4 text-[28px] font-semibold leading-none tracking-tight text-slate-900 truncate">{value}</p>
    <p className="mt-2 text-xs font-medium leading-snug text-slate-500">{label}</p>
    <p className="mt-1 text-[11px] truncate" style={{ color: sub?.alert ? RED : '#94a3b8' }}>{sub?.text || ' '}</p>
  </button>
);

// Segmented half-circle gauge
const Gauge = ({ pct }) => {
  const N = 15, cx = 110, cy = 108, r1 = 68, r2 = 94;
  const filled = Math.round((pct / 100) * N);
  return (
    <svg viewBox="0 0 220 124" className="w-full max-w-[240px] mx-auto">
      {Array.from({ length: N }, (_, i) => {
        const a = Math.PI - (i / (N - 1)) * Math.PI;
        return (
          <line key={i}
                x1={cx + r1 * Math.cos(a)} y1={cy - r1 * Math.sin(a)}
                x2={cx + r2 * Math.cos(a)} y2={cy - r2 * Math.sin(a)}
                stroke={i < filled ? PRIMARY : '#e5e7eb'} strokeWidth="9" strokeLinecap="round" />
        );
      })}
      <text x={cx} y={cy - 8} textAnchor="middle" fontSize="28" fontWeight="600" fill="#0f172a">{pct}%</text>
      <text x={cx} y={cy + 10} textAnchor="middle" fontSize="10" fill="#94a3b8">completed</text>
    </svg>
  );
};

// Hatched bar chart (billing aging)
const AgingChart = ({ buckets }) => {
  const [hover, setHover] = useState(null);
  const max = niceMax(Math.max(...buckets.map((b) => b.total), 0));
  const top = buckets.reduce((bi, b, i, arr) => (b.total > arr[bi].total ? i : bi), 0);
  const active = hover ?? top;
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => f * max);
  return (
    <div className="px-5 pb-5">
      <div className="relative h-[210px] mt-3">
        {ticks.map((t, i) => (
          <div key={i} className="absolute left-0 right-0 flex items-center translate-y-1/2" style={{ bottom: `${(t / max) * 100}%` }}>
            <span className="w-12 text-[10px] text-slate-400">{fmtPesoShort(t)}</span>
            <div className="flex-1 border-t border-dotted border-slate-200" />
          </div>
        ))}
        <div className="absolute inset-y-0 right-0 grid left-12" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}>
          {buckets.map((b, i) => {
            const pct = b.total > 0 ? Math.max((b.total / max) * 100, 3) : 0;
            const on = i === active;
            return (
              <div key={b.label} className="relative flex items-end justify-center h-full"
                   onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                {on && b.total > 0 && (
                  <div className="absolute z-10 px-2.5 py-1.5 text-[10px] bg-white border rounded-lg shadow-md left-1/2 -translate-x-1/2 whitespace-nowrap border-slate-100"
                       style={{ bottom: `calc(${pct}% + 8px)` }}>
                    <p className="font-semibold text-slate-800">{fmtPeso(b.total)}</p>
                    <p className="text-slate-400">{b.count} statement{b.count === 1 ? '' : 's'}</p>
                  </div>
                )}
                <div className="w-[62%] max-w-[64px] rounded-lg transition-all"
                     style={{ height: `${pct}%`, background: on ? HATCH_GREEN : HATCH_GRAY }} />
              </div>
            );
          })}
        </div>
      </div>
      <div className="grid pl-12 mt-2" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}>
        {buckets.map((b) => <span key={b.label} className="text-[10px] text-center text-slate-400">{b.label}</span>)}
      </div>
    </div>
  );
};

// ─── TASKS ────────────────────────────────────────────────────────────────────
// Each status has its own color + meaning (used by the calendar legend)
const TASK_STATUS = {
  pending:     { label: 'Pending',     color: SLATE, soft: GRAY_SOFT,  meaning: 'Not yet started' },
  in_progress: { label: 'In Progress', color: SKY,   soft: SKY_SOFT,   meaning: 'Currently being worked on' },
  for_review:  { label: 'For Review',  color: AMBER, soft: AMBER_SOFT, meaning: 'Waiting for approval' },
  done:        { label: 'Done',        color: PRIMARY, soft: TINT,     meaning: 'Completed' },
};
const OVERDUE_META = { label: 'Overdue', color: RED, soft: RED_SOFT, meaning: 'Past due date, not yet done' };
const TASK_TYPE_LABEL = {
  create_billing: 'Create Billing', record_payment: 'Record Payment',
  undeposited_funds: 'Undeposited Funds', other: 'Other',
};
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const WEEKDAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const pad = (n) => String(n).padStart(2, '0');
const toKey = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const isOverdueTask = (t) => t.status !== 'done' && t.due_date && daysUntil(t.due_date) < 0;
const taskColor = (t) => (isOverdueTask(t) ? RED : TASK_STATUS[t.status]?.color || SLATE);
const taskSoft = (t) => (isOverdueTask(t) ? RED_SOFT : TASK_STATUS[t.status]?.soft || GRAY_SOFT);
const taskKind = (t) => (isOverdueTask(t) ? 'overdue' : TASK_STATUS[t.status] ? t.status : 'pending');
const LEGEND = [
  { key: 'pending', ...TASK_STATUS.pending },
  { key: 'in_progress', ...TASK_STATUS.in_progress },
  { key: 'for_review', ...TASK_STATUS.for_review },
  { key: 'done', ...TASK_STATUS.done },
  { key: 'overdue', ...OVERDUE_META },
];

const DetailRow = ({ label, children }) => (
  <div>
    <p className="text-[10px] font-semibold tracking-wide uppercase text-slate-400">{label}</p>
    <div className="text-sm text-slate-800 mt-0.5">{children}</div>
  </div>
);

function TaskModal({ task, onClose, onNavigate }) {
  if (!task) return null;
  const st = isOverdueTask(task) ? OVERDUE_META : TASK_STATUS[task.status];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-md bg-white shadow-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between px-5 pt-5 pb-3 border-b border-slate-100">
          <div>
            <p className="text-[10px] font-semibold tracking-wide uppercase text-slate-400">{TASK_TYPE_LABEL[task.task_type] || 'Task'}</p>
            <h3 className="text-base font-semibold text-slate-900">{task.title}</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"><FiX size={16} strokeWidth={1.8} /></button>
        </div>
        <div className="p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Tag bg={st?.soft || GRAY_SOFT} color={st?.color}>{st?.label || task.status}</Tag>
            <Tag bg={GRAY_SOFT} color={SLATE}>{task.priority || 'normal'} priority</Tag>
          </div>
          {task.target_client_name && <DetailRow label="Client">{task.target_client_name}</DetailRow>}
          {task.description && <DetailRow label="Description"><span className="whitespace-pre-line">{task.description}</span></DetailRow>}
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50">
            <DetailRow label="Assigned by">{task.assigned_by || '—'}</DetailRow>
            <DetailRow label="Assigned to">{task.assigned_to || '—'}</DetailRow>
            <DetailRow label="Start">{fmtDate(task.start_date)}</DetailRow>
            <DetailRow label="Due">{fmtDate(task.due_date)}</DetailRow>
          </div>
          {task.review_note && task.status === 'in_progress' && <DetailRow label="Returned note"><span style={{ color: RED }}>{task.review_note}</span></DetailRow>}
          {task.completed_at && <DetailRow label="Completed">{fmtDate(task.completed_at)}{task.completed_ref_id ? ` · Ref #${task.completed_ref_id}` : ''}</DetailRow>}
          {task.completed_remarks && <DetailRow label="Remarks">{task.completed_remarks}</DetailRow>}
          {task.completed_attachment_url && (
            <DetailRow label="Attachment">
              <a href={task.completed_attachment_url} target="_blank" rel="noreferrer" className="font-semibold hover:underline" style={{ color: PRIMARY }}>📎 {task.completed_attachment_name || 'View attachment'}</a>
            </DetailRow>
          )}
          <button onClick={() => { onClose(); onNavigate?.('JobPosting'); }} className="w-full py-2.5 mt-2 text-xs font-semibold text-white transition rounded-xl hover:opacity-90" style={{ background: INK }}>
            Open in Job Posting
          </button>
        </div>
      </div>
    </div>
  );
}

function CalendarPanel({ tasks, onOpen, className = '' }) {
  const now = new Date();
  const todayKey = toKey(now.getFullYear(), now.getMonth(), now.getDate());
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(todayKey);

  const byDate = useMemo(() => {
    const o = {};
    tasks.forEach((t) => { if (t.due_date) (o[String(t.due_date).slice(0, 10)] ||= []).push(t); });
    return o;
  }, [tasks]);

  // Count of tasks per status for the visible month (shown in legend)
  const monthCounts = useMemo(() => {
    const c = { pending: 0, in_progress: 0, for_review: 0, done: 0, overdue: 0 };
    const prefix = `${cursor.y}-${pad(cursor.m + 1)}-`;
    tasks.forEach((t) => {
      if (t.due_date && String(t.due_date).startsWith(prefix)) c[taskKind(t)] += 1;
    });
    return c;
  }, [tasks, cursor]);

  const first = new Date(cursor.y, cursor.m, 1).getDay();
  const dim = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  const rows = Math.ceil(cells.length / 7);
  const prev = () => setCursor(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }));
  const next = () => setCursor(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }));
  const day = byDate[selected] || [];

  return (
    <Panel
      className={className}
      title="Task Calendar" subtitle="Due dates of your tasks, color-coded by status" count={tasks.length} bodyClass="flex flex-col !overflow-hidden"
      right={
        <div className="flex items-center gap-1">
          <span className="mr-2 text-sm font-semibold text-slate-700">{MONTHS[cursor.m]} {cursor.y}</span>
          <button onClick={() => { setCursor({ y: now.getFullYear(), m: now.getMonth() }); setSelected(todayKey); }} className="px-3 py-1.5 text-[11px] font-semibold border rounded-full border-slate-200 text-slate-600 hover:bg-slate-50">Today</button>
          <button onClick={prev} className="p-2 rounded-full text-slate-500 hover:bg-slate-100"><FiChevronLeft size={14} strokeWidth={2} /></button>
          <button onClick={next} className="p-2 rounded-full text-slate-500 hover:bg-slate-100"><FiChevronRight size={14} strokeWidth={2} /></button>
        </div>
      }
    >
      <div className="grid grid-cols-7 mb-1.5">
        {WEEKDAYS.map((w) => <div key={w} className="text-[10px] font-semibold tracking-wide text-center uppercase text-slate-400">{w}</div>)}
      </div>
      <div className="grid flex-1 min-h-0 grid-cols-7 gap-1.5" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {cells.map((d, i) => {
          if (!d) return <div key={`b${i}`} />;
          const key = toKey(cursor.y, cursor.m, d);
          const items = byDate[key] || [];
          const sel = key === selected;
          const isToday = key === todayKey;
          return (
            <button key={key} onClick={() => setSelected(key)}
                    className="flex flex-col items-start p-1.5 overflow-hidden text-left transition border rounded-xl hover:border-slate-300"
                    style={{ borderColor: sel ? PRIMARY : '#eef1f5', background: sel ? TINT : '#fff', boxShadow: sel ? `0 0 0 1px ${PRIMARY}` : 'none' }}>
              <div className="flex items-center justify-between w-full">
                <span className="inline-flex items-center justify-center w-5 h-5 text-[11px] font-semibold rounded-full"
                      style={isToday ? { background: INK, color: '#fff' } : { color: '#475569' }}>{d}</span>
                {items.length > 0 && <span className="text-[9px] font-semibold text-slate-400">{items.length}</span>}
              </div>
              <div className="flex flex-wrap gap-0.5 mt-1">
                {items.slice(0, 4).map((t) => <span key={t.id} className="w-1.5 h-1.5 rounded-full" style={{ background: taskColor(t) }} />)}
                {items.length > 4 && <span className="text-[9px] font-semibold text-slate-400">+{items.length - 4}</span>}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected day */}
      <div className="flex items-center gap-2 pt-2.5 mt-2.5 overflow-x-auto border-t border-slate-100 shrink-0">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 shrink-0"><FiCalendar size={12} />{fmtDate(selected)}</span>
        {day.length === 0 ? <span className="text-[11px] text-slate-400">No tasks</span> : day.map((t) => (
          <button key={t.id} onClick={() => onOpen(t)} className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border rounded-full hover:opacity-80 shrink-0 max-w-[200px]"
                  style={{ background: taskSoft(t), borderColor: 'transparent', color: taskColor(t) }}>
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: taskColor(t) }} />
            <span className="truncate">{t.title}</span>
          </button>
        ))}
      </div>

      {/* Legend: color = meaning */}
      <div className="grid grid-cols-2 pt-3 mt-3 border-t gap-x-4 gap-y-2 border-slate-100 shrink-0 sm:grid-cols-3 lg:grid-cols-5">
        {LEGEND.map((l) => (
          <div key={l.key} className="flex items-start min-w-0 gap-2" title={l.meaning}>
            <span className="w-2.5 h-2.5 mt-[3px] rounded-full shrink-0" style={{ background: l.color }} />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold leading-tight text-slate-700 truncate">
                {l.label} <span className="font-medium text-slate-400">· {monthCounts[l.key]}</span>
              </p>
              <p className="text-[10px] leading-tight text-slate-400 truncate">{l.meaning}</p>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

// ─── SKELETON LOADING (Facebook-style shimmer) ────────────────────────────────
const Sk = ({ className = '', style }) => (
  <div className={`dash-shimmer rounded-lg ${className}`} style={style} />
);

const SkRow = () => (
  <div className="flex items-center gap-3 px-2.5 py-2.5">
    <Sk className="w-9 h-9 !rounded-xl shrink-0" />
    <div className="flex-1 space-y-2">
      <Sk className="w-3/5 h-3" />
      <Sk className="h-2.5 w-2/5" />
    </div>
    <Sk className="h-5 w-16 !rounded-full" />
  </div>
);

const DashboardSkeleton = () => (
  <div className="w-full px-6 py-6 space-y-5 bg-[#f6f8f5] min-h-[calc(100vh-5rem)]">
    <style>{`
      @keyframes dashShimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
      .dash-shimmer {
        background: #e9edf1;
        background-image: linear-gradient(90deg, #e9edf1 0px, #f6f8fa 80px, #e9edf1 160px);
        background-size: 800px 100%;
        background-repeat: no-repeat;
        animation: dashShimmer 1.4s linear infinite;
      }
    `}</style>

    {/* Hero */}
    <div className={`flex flex-wrap items-center justify-between gap-4 px-6 py-5 ${CARD}`}>
      <div className="space-y-2.5">
        <Sk className="h-2.5 w-20" />
        <Sk className="w-56 h-6" />
        <Sk className="h-3 w-44" />
      </div>
      <Sk className="h-10 w-72 !rounded-full" />
    </div>

    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <div className="space-y-5 xl:col-span-9">
        {/* KPIs */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={`p-5 ${CARD}`}>
              <Sk className="w-10 h-10 !rounded-xl" />
              <Sk className="w-24 mt-4 h-7" />
              <Sk className="w-32 h-3 mt-3" />
              <Sk className="h-2.5 w-20 mt-2" />
            </div>
          ))}
        </div>

        {/* Aging chart */}
        <div className={`p-5 ${CARD}`}>
          <Sk className="w-32 h-4" />
          <Sk className="h-2.5 w-52 mt-2" />
          <div className="flex gap-4 mt-4">
            <Sk className="flex-1 h-[72px] !rounded-xl" />
            <Sk className="flex-1 h-[72px] !rounded-xl" />
          </div>
          <div className="flex items-end justify-around gap-6 h-[210px] mt-6 px-6">
            {[40, 75, 55, 30, 18].map((h, i) => (
              <Sk key={i} className="w-14" style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>
      </div>

      {/* Right column */}
      <div className="flex flex-col gap-5 xl:col-span-3">
        <div className={`p-5 ${CARD}`}>
          <Sk className="h-4 w-28" />
          <Sk className="h-2.5 w-20 mt-2" />
          <Sk className="w-full mt-4 h-7" />
          <Sk className="h-16 w-full mt-4 !rounded-xl" />
          <Sk className="w-full mt-4 h-9" />
        </div>
        <div className={`flex-1 p-5 ${CARD}`}>
          <Sk className="w-32 h-4" />
          <Sk className="h-2.5 w-24 mt-2" />
          <Sk className="w-40 h-20 mx-auto mt-8 !rounded-t-full" />
          <Sk className="h-2.5 w-36 mx-auto mt-5" />
        </div>
      </div>
    </div>

    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Calendar */}
      <div className={`xl:col-span-8 h-[560px] p-5 ${CARD}`}>
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Sk className="h-4 w-28" />
            <Sk className="h-2.5 w-48" />
          </div>
          <Sk className="h-8 w-44 !rounded-full" />
        </div>
        <div className="grid grid-cols-7 gap-1.5 mt-6">
          {Array.from({ length: 35 }, (_, i) => <Sk key={i} className="h-[56px] !rounded-xl" />)}
        </div>
      </div>
      {/* Task list */}
      <div className={`xl:col-span-4 h-[560px] p-3 overflow-hidden ${CARD}`}>
        <div className="px-2 pt-1 pb-3 space-y-2">
          <Sk className="w-24 h-4" />
          <Sk className="h-2.5 w-40" />
        </div>
        {Array.from({ length: 7 }, (_, i) => <SkRow key={i} />)}
      </div>
    </div>
  </div>
);

// ─── MAIN ─────────────────────────────────────────────────────────────────────
export default function Dashboard({ currentUser, onNavigate }) {
  const [billing, setBilling] = useState([]);
  const [fundRequests, setFundReqs] = useState([]);
  const [permits, setPermits] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview'); // overview | records
  const [permitFilter, setPermitFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);

  const ownerName = currentUser?.fullName || currentUser?.full_name || '';
  const scope = getDataScope(currentUser?.role, 'dashboard');

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [billingData, frRes, pmRes] = await Promise.all([
          fetchBillingSummary(scope, ownerName),
          applyScope(supabase.from('fund_requests').select('*').order('created_at', { ascending: false }).limit(30), 'fund_requests', scope, ownerName),
          applyScope(
            supabase.from('client_profile').select('id,client_id,business_name,date_of_expiration,account')
              .not('date_of_expiration', 'is', null).order('date_of_expiration', { ascending: true }).limit(50),
            'client_profile', scope, ownerName),
        ]);
        setBilling(billingData || []);
        setFundReqs(frRes.data || []);
        setPermits(pmRes.data || []);
      } catch (e) {
        console.error('Dashboard fetch error:', e);
      } finally {
        setLoading(false);
      }
    })();
  }, [scope, ownerName]);

  useEffect(() => {
    (async () => {
      const myId = currentUser?.id != null ? String(currentUser.id) : '';
      const conds = [];
      if (myId) conds.push(`assigned_to_id.eq."${myId}"`, `assigned_by_id.eq."${myId}"`);
      if (ownerName) conds.push(`assigned_to.eq."${ownerName}"`, `assigned_by.eq."${ownerName}"`);
      if (!conds.length) { setTasks([]); return; }
      const { data, error } = await supabase.from('tasks').select('*').or(conds.join(',')).order('due_date', { ascending: true });
      if (error) console.error('Dashboard tasks error:', error);
      setTasks(data || []);
    })();
  }, [currentUser?.id, ownerName]);

  // ⚠ Logs: i-adjust ang table/column names kung iba sa database mo.
  useEffect(() => {
    (async () => {
      let q = supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(30);
      if (scope === 'own' && ownerName) q = q.eq('user_name', ownerName);
      const { data, error } = await q;
      if (error) console.error('Dashboard logs error:', error);
      setLogs(data || []);
    })();
  }, [scope, ownerName]);

  // ── Derived ──
  const outstanding = billing.filter((b) => b.status !== 'paid')
    .sort((a, b) => (a.status === 'overdue' ? 0 : 1) - (b.status === 'overdue' ? 0 : 1));
  const overdueCount = outstanding.filter((b) => b.status === 'overdue').length;
  const pendingBillCount = outstanding.length - overdueCount;
  const outstandingTotal = outstanding.reduce((s, b) => s + b.balance, 0);

  const pendingFRList = fundRequests.filter((f) => f.status === 'pending');
  const pendingFRAmount = pendingFRList.reduce((s, f) => s + Number(f.amount || 0), 0);
  const expiringCount = permits.filter((p) => { const d = daysUntil(p.date_of_expiration); return d !== null && d >= 0 && d <= PERMIT_WARN_DAYS; }).length;
  const expiredCount = permits.filter((p) => { const d = daysUntil(p.date_of_expiration); return d !== null && d < 0; }).length;

  const openTasks = tasks.filter((t) => t.status !== 'done')
    .sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')));
  const overdueTaskCount = openTasks.filter(isOverdueTask).length;
  const doneCount = tasks.length - openTasks.length;
  const completionPct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
  const nextDue = openTasks.find((t) => t.due_date && !isOverdueTask(t));

  // Billing aging buckets
  const aging = useMemo(() => {
    const b = [
      { label: 'Overdue', total: 0, count: 0 },
      { label: '0–7 days', total: 0, count: 0 },
      { label: '8–30 days', total: 0, count: 0 },
      { label: '31–60 days', total: 0, count: 0 },
      { label: '60+ days', total: 0, count: 0 },
    ];
    outstanding.forEach((x) => {
      const d = daysUntil(x.due_date);
      const i = d === null ? 4 : d < 0 ? 0 : d <= 7 ? 1 : d <= 30 ? 2 : d <= 60 ? 3 : 4;
      b[i].total += x.balance;
      b[i].count += 1;
    });
    return b;
  }, [billing]); // eslint-disable-line
  const overdueTotal = aging[0].total;
  const notDueTotal = outstandingTotal - overdueTotal;

  const filteredPermits = permits.filter((p) => {
    const d = daysUntil(p.date_of_expiration);
    if (permitFilter === 'expired') return d !== null && d < 0;
    if (permitFilter === 'expiring') return d !== null && d >= 0 && d <= PERMIT_WARN_DAYS;
    return true;
  }).filter((p) => !search || (p.business_name || '').toLowerCase().includes(search.toLowerCase()));

  const TABS = [
    { id: 'overview', label: 'Overview', icon: FiGrid, badge: overdueTaskCount },
    { id: 'records', label: 'Billing & Records', icon: FiFolder, badge: overdueCount + expiredCount + expiringCount },
  ];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = String(currentUser?.fullName || currentUser?.full_name || currentUser?.username || '').trim().split(' ')[0];

  if (loading) return <DashboardSkeleton />;

  // ── Panels ──
  const taskList = (
    <Panel title="Task List" subtitle="Open tasks, earliest due first" count={openTasks.length} className="h-[560px]">
      {openTasks.length === 0 ? <Empty label="No open tasks" /> : openTasks.map((t) => (
        <Row key={t.id} onClick={() => setDetail(t)}>
          <Chip icon={FiCheckSquare} bg={taskSoft(t)} color={taskColor(t)} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate text-slate-800">{t.title}</p>
            <p className="text-xs truncate text-slate-400">{TASK_TYPE_LABEL[t.task_type] || 'Task'} · Due {fmtDate(t.due_date)}</p>
          </div>
          <Tag bg={taskSoft(t)} color={taskColor(t)}>{isOverdueTask(t) ? 'Overdue' : TASK_STATUS[t.status]?.label || 'Pending'}</Tag>
        </Row>
      ))}
    </Panel>
  );

  const billingPanel = (
    <Panel title="Outstanding Billing" subtitle="Unpaid statements" count={outstanding.length} className="h-[480px]"
           right={<span className="text-xs text-slate-500">Balance <b className="text-slate-900">{fmtPeso(outstandingTotal)}</b></span>}>
      <div className="grid grid-cols-2 gap-2 px-2 mb-2">
        <div className="p-3 rounded-xl" style={{ background: RED_SOFT }}>
          <p className="text-lg font-semibold leading-none" style={{ color: RED }}>{overdueCount}</p>
          <p className="text-[11px] mt-1 text-slate-500">Overdue</p>
        </div>
        <div className="p-3 rounded-xl" style={{ background: GRAY_SOFT }}>
          <p className="text-lg font-semibold leading-none text-slate-700">{pendingBillCount}</p>
          <p className="text-[11px] mt-1 text-slate-500">Pending</p>
        </div>
      </div>
      {outstanding.length === 0 ? <Empty label="Walang overdue o pending billing 🎉" /> : outstanding.map((b) => (
        <Row key={b.id}>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate text-slate-800">{b.client_name}</p>
            <p className="text-[11px] text-slate-400">{b.soa_number} · Due <span style={{ color: b.status === 'overdue' ? RED : undefined }}>{fmtDate(b.due_date)}</span></p>
          </div>
          <p className="text-sm font-semibold text-slate-800">{fmtPeso(b.balance)}</p>
          <Pill status={b.status} />
        </Row>
      ))}
    </Panel>
  );

  const fundsPanel = (
    <Panel title="Fund Requests" subtitle="Latest 30 requests" count={fundRequests.length} className="h-[480px]">
      {fundRequests.length === 0 ? <Empty label="No fund requests" /> : fundRequests.map((f, i) => (
        <Row key={f.id || i}>
          <Chip icon={f.status === 'approved' ? FiCheckCircle : f.status === 'rejected' ? FiAlertTriangle : FiClock}
                bg={f.status === 'rejected' ? RED_SOFT : TINT} color={f.status === 'rejected' ? RED : PRIMARY} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate text-slate-800">{f.title || f.description || `Request #${f.id}`}</p>
            <p className="text-xs truncate text-slate-400">{f.requested_by || '—'} · {fmtDate(f.created_at)}</p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <p className="text-sm font-semibold text-slate-800">{fmtPeso(f.amount)}</p>
            <Pill status={f.status || 'pending'} />
          </div>
        </Row>
      ))}
    </Panel>
  );

  const permitsPanel = (
    <Panel title="Permits Expiration" subtitle="Client permit due dates" count={filteredPermits.length} className="h-[480px]"
           right={
             <div className="flex gap-1 p-0.5 rounded-full bg-slate-100">
               {[['all', 'All'], ['expiring', '≤30d'], ['expired', 'Expired']].map(([v, l]) => (
                 <button key={v} onClick={() => setPermitFilter(v)}
                         className={`px-3 py-1 text-[10px] font-semibold rounded-full transition ${permitFilter === v ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{l}</button>
               ))}
             </div>
           }>
      <div className="relative px-2 mb-2">
        <FiSearch className="absolute -translate-y-1/2 top-1/2 text-slate-400" style={{ left: 18 }} size={13} strokeWidth={2} />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search client..."
               className="w-full py-2 pl-8 pr-3 text-xs border rounded-full bg-slate-50 border-slate-200 focus:bg-white focus:outline-none focus:border-slate-400" />
      </div>
      {filteredPermits.length === 0 ? <Empty label="No permits to show" /> : filteredPermits.map((p, i) => {
        const d = daysUntil(p.date_of_expiration);
        const urgent = d !== null && d <= PERMIT_WARN_DAYS;
        return (
          <Row key={p.id || i}>
            <Chip icon={FiAward} bg={urgent ? RED_SOFT : TINT} color={urgent ? RED : PRIMARY} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate text-slate-800">{p.business_name || p.client_id}</p>
              <p className="text-xs text-slate-400">{p.account ? `${p.account} · ` : ''}{fmtDate(p.date_of_expiration)}</p>
            </div>
            <Tag bg={urgent ? RED_SOFT : TINT} color={urgent ? RED : PRIMARY}>{d < 0 ? `${Math.abs(d)}d ago` : d === 0 ? 'Today' : `${d}d left`}</Tag>
          </Row>
        );
      })}
    </Panel>
  );

  const logsPanel = (
    <Panel title="Activity Logs" subtitle="Recent actions" count={logs.length} className="h-[480px]">
      {logs.length === 0 ? <Empty label="No activity logged yet" /> : logs.map((l, i) => (
        <Row key={l.id || i}>
          <div className="flex items-center justify-center w-9 shrink-0"><div className="w-2 h-2 rounded-full" style={{ background: PRIMARY_LIGHT }} /></div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate text-slate-800">{l.action || l.description || 'Activity'}</p>
            <p className="text-xs truncate text-slate-400">{l.user_name || '—'}{l.module ? ` · ${l.module}` : ''}</p>
          </div>
          <span className="text-[10px] text-slate-400 shrink-0">{fmtDateTime(l.created_at)}</span>
        </Row>
      ))}
    </Panel>
  );

  return (
    <div className="w-full px-6 py-6 space-y-5 bg-[#f6f8f5] min-h-[calc(100vh-5rem)]">
      {/* Hero header + tabs */}
      <div className="relative overflow-hidden rounded-2xl" style={{ background: `linear-gradient(120deg, ${INK} 0%, #2a4a0c 55%, ${PRIMARY} 130%)` }}>
        <div className="absolute rounded-full -right-10 -top-16 w-64 h-64 opacity-[0.07] bg-white" />
        <div className="absolute rounded-full right-40 -bottom-24 w-56 h-56 opacity-[0.05] bg-white" />
        <div className="relative flex flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-[11px] font-semibold tracking-widest uppercase text-white/50">Dashboard</p>
            <h1 className="mt-1 text-2xl font-semibold leading-tight text-white">{greeting}{firstName ? `, ${firstName}` : ''}!</h1>
            <p className="text-sm text-white/60 mt-0.5">
              {new Date().toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              {scope === 'own' && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-white/10">My activity only</span>}
            </p>
          </div>
          <nav className="flex p-1 border rounded-full bg-white/10 border-white/10 backdrop-blur">
            {TABS.map((t) => {
              const on = tab === t.id;
              return (
                <button key={t.id} onClick={() => setTab(t.id)}
                        className="flex items-center gap-2 px-4 py-2 text-xs font-semibold transition rounded-full"
                        style={on ? { background: '#fff', color: INK } : { color: 'rgba(255,255,255,.75)' }}>
                  <t.icon size={14} strokeWidth={1.8} /> {t.label}
                  {t.badge > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full"
                          style={{ background: RED, color: '#fff' }}>
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Overview */}
      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left: KPIs + chart */}
            <div className="space-y-5 xl:col-span-9">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Kpi icon={FiCheckSquare} label="Open tasks" value={openTasks.length}
                     accent={SKY} accentSoft={SKY_SOFT}
                     sub={{ text: overdueTaskCount ? `${overdueTaskCount} overdue` : 'All on schedule', alert: overdueTaskCount > 0 }}
                     onClick={() => onNavigate?.('JobPosting')} />
                <Kpi icon={FiFileText} label="Outstanding balance" value={fmtPesoShort(outstandingTotal)}
                     accent={RED} accentSoft={RED_SOFT}
                     sub={{ text: overdueCount ? `${overdueCount} overdue statement${overdueCount > 1 ? 's' : ''}` : `${outstanding.length} unpaid`, alert: overdueCount > 0 }}
                     onClick={() => setTab('records')} />
                <Kpi icon={WalletIcon} label="Fund requests pending" value={pendingFRList.length}
                     accent={PRIMARY} accentSoft={TINT}
                     sub={{ text: fmtPeso(pendingFRAmount) }} onClick={() => setTab('records')} />
                <Kpi icon={FiAward} label="Permits expiring in 30 days" value={expiringCount}
                     accent={AMBER} accentSoft={AMBER_SOFT}
                     sub={{ text: expiredCount ? `${expiredCount} already expired` : 'None expired', alert: expiredCount > 0 }}
                     onClick={() => { setPermitFilter('expiring'); setTab('records'); }} />
              </div>

              <section className={CARD}>
                <header className="flex items-start justify-between gap-3 px-5 pt-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Billing Aging</h2>
                    <p className="mt-0.5 text-[11px] text-slate-400">Unpaid balance grouped by due date</p>
                  </div>
                  <ArrowBtn onClick={() => setTab('records')} />
                </header>
                <div className="flex flex-wrap gap-4 px-5 mt-4">
                  <div className="flex-1 min-w-[200px] p-4 rounded-xl" style={{ background: RED_SOFT }}>
                    <p className="text-[11px] font-medium text-slate-500">Overdue</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Peso n={overdueTotal} className="text-2xl font-semibold text-slate-900" />
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white" style={{ color: RED }}>{overdueCount} bills</span>
                    </div>
                  </div>
                  <div className="flex-1 min-w-[200px] p-4 rounded-xl" style={{ background: TINT }}>
                    <p className="text-[11px] font-medium text-slate-500">Not yet due</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Peso n={notDueTotal} className="text-2xl font-semibold text-slate-900" />
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white" style={{ color: PRIMARY }}>{pendingBillCount} bills</span>
                    </div>
                  </div>
                </div>
                <AgingChart buckets={aging} />
              </section>
            </div>

            {/* Right: progress + gauge */}
            <div className="flex flex-col gap-5 xl:col-span-3">
              <section className={`p-5 ${CARD}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Task progress</h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">{openTasks.length ? 'In progress' : 'All caught up'}</p>
                  </div>
                  <ArrowBtn onClick={() => onNavigate?.('JobPosting')} />
                </div>
                <div className="mt-4 overflow-hidden rounded-lg h-7" style={{ background: '#eef1f5' }}>
                  <div className="h-full transition-all rounded-lg" style={{ width: `${completionPct}%`, background: HATCH_GREEN }} />
                </div>
                <div className="p-3 mt-4 rounded-xl bg-slate-50">
                  <p className="text-[10px] font-semibold tracking-wide uppercase text-slate-400">Next deadline</p>
                  <p className="mt-1 text-xs font-medium text-slate-700">{nextDue ? nextDue.title : 'No upcoming due dates'}</p>
                  {nextDue && <p className="mt-0.5 text-[11px] text-slate-400">{fmtDate(nextDue.due_date)}</p>}
                </div>
                <button onClick={() => onNavigate?.('JobPosting')} className="w-full py-2.5 mt-4 text-xs font-semibold text-white transition rounded-lg hover:opacity-90" style={{ background: INK }}>
                  View tasks
                </button>
              </section>

              <section className={`flex flex-col flex-1 p-5 ${CARD}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Completion rate</h2>
                    <p className="mt-0.5 text-[11px] text-slate-400">Tasks done vs. total</p>
                  </div>
                  <ArrowBtn onClick={() => onNavigate?.('JobPosting')} />
                </div>
                <div className="flex items-center justify-center flex-1 py-3">
                  <Gauge pct={completionPct} />
                </div>
                <p className="text-[11px] text-center text-slate-400">{doneCount} of {tasks.length} tasks completed</p>
                <div className="grid grid-cols-2 gap-3 pt-4 mt-4 text-center border-t border-slate-100">
                  <div>
                    <p className="text-[11px] text-slate-400">Open</p>
                    <p className="text-lg font-semibold text-slate-900">{openTasks.length}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Overdue</p>
                    <p className="text-lg font-semibold" style={{ color: overdueTaskCount ? RED : '#0f172a' }}>{overdueTaskCount}</p>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-8 h-[560px] flex flex-col min-h-0 [&>section]:flex-1">
              <CalendarPanel tasks={tasks} onOpen={setDetail} />
            </div>
            <div className="xl:col-span-4">{taskList}</div>
          </div>
        </>
      )}

      {/* Billing & Records */}
      {tab === 'records' && (
        <>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-7">{billingPanel}</div>
            <div className="xl:col-span-5">{fundsPanel}</div>
          </div>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-7">{permitsPanel}</div>
            <div className="xl:col-span-5">{logsPanel}</div>
          </div>
        </>
      )}

      <TaskModal task={detail} onClose={() => setDetail(null)} onNavigate={onNavigate} />
    </div>
  );
}