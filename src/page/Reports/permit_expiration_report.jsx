import React, { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "../../lib/supabaseClient";
import {
  FaSearch,
  FaTimes,
  FaPrint,
  FaSyncAlt,
  FaFileExcel,
  FaFilePdf,
  FaIdCard,
} from "react-icons/fa";
import { exportTablePDF } from "../../utils/report_pdf";
import PageHeader, { HeaderButton } from "../../components/page_header";
import { Sk } from "../../components/skeleton";

const GREEN = "#1a5c2e";
const LIGHT_GREEN = "#e8f5ec";
const RED = "#dc2626";
const AMBER = "#b45309";

const inputCls =
  "w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 bg-white transition";
const labelCls = "block text-xs font-medium text-gray-500 mb-1";

// ─── STATES ───────────────────────────────────────────────────────────────────
// Order here = order of groups on screen and in the PDF
const STATES = [
  { key: "expired", label: "Expired", color: RED, bg: "#fdecec" },
  { key: "expiring", label: "Expiring soon", color: AMBER, bg: "#fef3c7" },
  { key: "valid", label: "Valid", color: GREEN, bg: LIGHT_GREEN },
];

const WARN_OPTIONS = [30, 60, 90];

const SORT_OPTIONS = [
  { value: "days_asc", label: "Expiration (soonest first)" },
  { value: "days_desc", label: "Expiration (latest first)" },
  { value: "name_asc", label: "Client A→Z" },
  { value: "name_desc", label: "Client Z→A" },
];

const COLS = [
  { key: "client_id", label: "Client ID", mono: true },
  { key: "name", label: "Client / Business" },
  { key: "business_registration", label: "Registration Type" },
  { key: "dti_registration", label: "DTI Registration", mono: true },
  { key: "account", label: "Account" },
  { key: "date_of_expiration", label: "Expiration Date", date: true },
  { key: "days_label", label: "Time Left" },
];

// relative column widths for the PDF (default 1)
const PDF_W = {
  client_id: 1.1, name: 2.6, business_registration: 1.5,
  dti_registration: 1.6, account: 1.2, date_of_expiration: 1.3, days_label: 1.4,
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────
// "YYYY-MM-DD" parsed as local date → no timezone shift
const parseDay = (d) => new Date(String(d).slice(0, 10) + "T00:00:00");

function fmtDate(d) {
  if (!d) return "—";
  return parseDay(d).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

const daysUntil = (d) => {
  if (!d) return null;
  const today = new Date(new Date().toDateString());
  return Math.round((parseDay(d) - today) / (1000 * 60 * 60 * 24));
};

const daysLabel = (days) =>
  days < 0 ? `Expired ${Math.abs(days)}d ago` : days === 0 ? "Expires today" : `${days}d left`;

const clientName = (c) =>
  c.business_name ||
  c.trade_name ||
  [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(" ") ||
  c.client_id;

const cell = (r, c) => {
  if (c.date) return fmtDate(r[c.key]);
  return r[c.key] || "—";
};

function sortRows(arr, val) {
  const [field, dir] = val.split("_");
  const sign = dir === "asc" ? 1 : -1;
  return [...arr].sort((a, b) =>
    field === "days"
      ? sign * (a.days - b.days)
      : sign * a.name.localeCompare(b.name),
  );
}

// bypass Supabase 1000-row limit
async function fetchAllPermits() {
  const BATCH = 1000;
  let all = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from("client_profile")
      .select(
        "id, client_id, business_name, trade_name, first_name, middle_name, last_name, business_registration, dti_registration, date_of_expiration, account, approval_status",
      )
      .eq("approval_status", "approved")
      .not("date_of_expiration", "is", null)
      .order("date_of_expiration", { ascending: true })
      .range(from, from + BATCH - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < BATCH) break;
    from += BATCH;
  }
  return all;
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
export default function PermitExpirationReport() {
  const [permits, setPermits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("all"); // all | expired | expiring | valid
  const [accountFilter, setAccountFilter] = useState("all");
  const [warnDays, setWarnDays] = useState(30);
  const [sortVal, setSortVal] = useState("days_asc");
  const [pdfBusy, setPdfBusy] = useState(false);

  // SheetJS for Excel export
  useEffect(() => {
    const src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
    if (document.querySelector(`script[src="${src}"]`)) return;
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    document.head.appendChild(s);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setPermits(await fetchAllPermits());
    } catch (err) {
      setError(err.message || "Failed to load report.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // every permit with computed days/state (before filters) — used for the summary counts
  const allRows = useMemo(
    () =>
      permits.map((p) => {
        const days = daysUntil(p.date_of_expiration);
        const state = days < 0 ? "expired" : days <= warnDays ? "expiring" : "valid";
        return {
          ...p,
          name: clientName(p),
          days,
          state,
          days_label: daysLabel(days),
        };
      }),
    [permits, warnDays],
  );

  const counts = useMemo(() => {
    const c = { expired: 0, expiring: 0, valid: 0 };
    allRows.forEach((r) => c[r.state]++);
    return c;
  }, [allRows]);

  const accounts = useMemo(
    () => [...new Set(permits.map((p) => p.account).filter(Boolean))].sort(),
    [permits],
  );

  // groups: [{ state, rows }]
  const groups = useMemo(() => {
    const t = search.trim().toLowerCase();
    const filtered = allRows.filter((r) => {
      if (stateFilter !== "all" && r.state !== stateFilter) return false;
      if (accountFilter !== "all" && r.account !== accountFilter) return false;
      if (!t) return true;
      return [r.name, r.client_id, r.dti_registration, r.account].some((v) =>
        (v || "").toLowerCase().includes(t),
      );
    });
    return STATES.map((s) => ({
      state: s,
      rows: sortRows(filtered.filter((r) => r.state === s.key), sortVal),
    })).filter((g) => g.rows.length > 0);
  }, [allRows, search, stateFilter, accountFilter, sortVal]);

  const total = groups.reduce((s, g) => s + g.rows.length, 0);
  const hasFilters = search || stateFilter !== "all" || accountFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setStateFilter("all");
    setAccountFilter("all");
  };

  const today = new Date().toISOString().split("T")[0];

  const exportExcel = () => {
    const XLSX = window.XLSX;
    if (!XLSX) {
      alert("SheetJS not loaded yet, please try again in a moment.");
      return;
    }
    const aoa = [["Status", ...COLS.map((c) => c.label)]];
    groups.forEach(({ state, rows }) =>
      rows.forEach((r) =>
        aoa.push([
          state.label,
          ...COLS.map((c) => (c.date ? fmtDate(r[c.key]) : r[c.key] || "")),
        ]),
      ),
    );
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = aoa[0].map((h) => ({ wch: Math.max(String(h).length + 6, 16) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Permit Expiration");
    XLSX.writeFile(wb, `permit_expiration_report_${today}.xlsx`);
  };

  const exportPDF = async () => {
    setPdfBusy(true);
    try {
      const subtitle = [
        stateFilter === "all"
          ? "All permits"
          : STATES.find((s) => s.key === stateFilter)?.label,
        `Expiring = within ${warnDays} days`,
        accountFilter !== "all" ? `Account: ${accountFilter}` : "",
        search ? `"${search}"` : "",
      ]
        .filter(Boolean)
        .join("  |  ");
      await exportTablePDF({
        title: "Permit Expiration Report",
        subtitle,
        cols: COLS.map((c) => ({ label: c.label, w: PDF_W[c.key] || 1 })),
        groups: groups.map(({ state, rows }) => ({
          label: state.label,
          sublabel:
            state.key === "expiring"
              ? `Within ${warnDays} days`
              : state.key === "expired"
              ? "Past expiration date"
              : `More than ${warnDays} days left`,
          countLabel: `${rows.length} permit${rows.length === 1 ? "" : "s"}`,
          rows: rows.map((r) => COLS.map((c) => cell(r, c))),
        })),
        fileName: `permit_expiration_report_${today}.pdf`,
      });
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="print:hidden">
        <PageHeader
          eyebrow="Reports"
          title="Permit Expiration Report"
          subtitle="Client permits grouped by expired, expiring soon and valid."
          loading={loading}
          stats={[
            { label: "Shown", value: total.toLocaleString() },
            { label: "Expired", value: counts.expired.toLocaleString() },
            { label: `Expiring (${warnDays}d)`, value: counts.expiring.toLocaleString() },
          ]}
        >
          <HeaderButton
            icon={<FaSyncAlt size={12} className={loading ? "animate-spin" : ""} />}
            onClick={load}
            disabled={loading}
          >
            Refresh
          </HeaderButton>
          <HeaderButton
            icon={<FaFileExcel size={12} />}
            onClick={exportExcel}
            disabled={loading || total === 0}
          >
            Excel
          </HeaderButton>
          <HeaderButton
            icon={<FaFilePdf size={12} />}
            onClick={exportPDF}
            disabled={loading || pdfBusy || total === 0}
          >
            {pdfBusy ? "Generating..." : "PDF"}
          </HeaderButton>
          <HeaderButton
            variant="solid"
            icon={<FaPrint size={12} />}
            onClick={() => window.print()}
            disabled={loading || total === 0}
          >
            Print
          </HeaderButton>
        </PageHeader>
      </div>

      {error && (
        <div className="flex items-center justify-between px-4 py-2.5 mx-6 mt-4 text-sm text-red-700 border-l-4 border-red-500 rounded-md bg-red-50 print:hidden">
          {error}
          <button onClick={() => setError("")}>
            <FaTimes size={11} />
          </button>
        </div>
      )}

      <div className="p-6 space-y-5">
        {/* Print-only header */}
        <div className="hidden print:block">
          <h1 className="text-lg font-bold">Permit Expiration Report</h1>
          <p className="text-xs text-gray-500">
            Expiring = within {warnDays} days · Generated {new Date().toLocaleString("en-PH")}
          </p>
        </div>

        {/* Summary cards — click to filter */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 print:hidden">
          {STATES.map((s) => {
            const active = stateFilter === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setStateFilter(active ? "all" : s.key)}
                className="p-4 text-left transition bg-white border rounded-xl hover:shadow-sm"
                style={{ borderColor: active ? s.color : "#f3f4f6" }}
              >
                <p className="text-xs font-medium text-gray-500">{s.label}</p>
                <p className="mt-1 text-2xl font-bold" style={{ color: s.color }}>
                  {counts[s.key]}
                </p>
              </button>
            );
          })}
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-end gap-3 print:hidden">
          <div className="relative w-64">
            <label className={labelCls}>Search</label>
            <FaSearch className="absolute text-gray-400 left-3 bottom-3" size={11} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Client, ID, DTI no..."
              className={`${inputCls} pl-8`}
            />
          </div>

          <div>
            <label className={labelCls}>Status</label>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className={`${inputCls} !w-auto`}
            >
              <option value="all">All</option>
              {STATES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Expiring window</label>
            <select
              value={warnDays}
              onChange={(e) => setWarnDays(Number(e.target.value))}
              className={`${inputCls} !w-auto`}
            >
              {WARN_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  Within {d} days
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Account</label>
            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className={`${inputCls} !w-auto max-w-xs`}
            >
              <option value="all">All accounts</option>
              {accounts.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Arrange by</label>
            <select
              value={sortVal}
              onChange={(e) => setSortVal(e.target.value)}
              className={`${inputCls} !w-auto`}
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="flex items-center gap-1.5 pb-2.5 text-xs font-medium text-gray-400 hover:text-gray-700"
            >
              <FaTimes size={10} /> Clear all
            </button>
          )}
        </div>

        {/* Groups */}
           {loading ? (
          Array.from({ length: 2 }, (_, g) => (
            <div key={g} className="overflow-hidden bg-white border border-gray-100 rounded-xl">
              <div
                className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100"
                style={{ background: LIGHT_GREEN }}
              >
                <Sk className="w-32 h-3.5" />
                <Sk className="w-16 h-3" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-gray-500 bg-gray-50">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-semibold">#</th>
                      {COLS.map((c) => (
                        <th key={c.key} className="px-3 py-2.5 text-left font-semibold whitespace-nowrap">
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {Array.from({ length: 4 }, (_, i) => (
                      <tr key={i}>
                        <td className="px-3 py-3"><Sk className="w-4 h-3" /></td>
                        {COLS.map((c) => (
                          <td key={c.key} className="px-3 py-3">
                            <Sk className={`h-3 ${c.key === "name" ? "w-44" : "w-24"}`} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        ) : groups.length === 0 ? (
          <div className="py-16 text-center bg-white border border-gray-100 rounded-xl">
            <p className="text-sm text-gray-400">
              {permits.length === 0
                ? "No permits with an expiration date yet."
                : "No permits match your filters."}
            </p>
          </div>
        ) : (
          groups.map(({ state, rows }) => (
            <div
              key={state.key}
              className="overflow-hidden bg-white border border-gray-100 rounded-xl break-inside-avoid-page"
            >
              <div
                className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100"
                style={{ background: state.bg }}
              >
                <p className="text-sm font-semibold" style={{ color: state.color }}>
                  {state.label}
                  {state.key === "expiring" && (
                    <span className="ml-2 text-xs font-normal text-gray-500">
                      within {warnDays} days
                    </span>
                  )}
                </p>
                <span className="text-xs font-semibold" style={{ color: state.color }}>
                  {rows.length} permit{rows.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-gray-500 bg-gray-50">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-semibold">#</th>
                      {COLS.map((c) => (
                        <th
                          key={c.key}
                          className="px-3 py-2.5 text-left font-semibold whitespace-nowrap"
                        >
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {rows.map((r, i) => (
                      <tr key={r.id} className="transition hover:bg-gray-50/60">
                        <td className="px-3 py-2 text-gray-300">{i + 1}</td>
                        {COLS.map((c) => (
                          <td
                            key={c.key}
                            className={`px-3 py-2 whitespace-nowrap ${
                              c.mono ? "font-mono" : ""
                            } ${c.key === "name" ? "font-medium text-gray-800" : "text-gray-700"}`}
                            style={
                              c.key === "days_label" && state.key !== "valid"
                                ? { color: state.color, fontWeight: 600 }
                                : undefined
                            }
                          >
                            {cell(r, c)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}