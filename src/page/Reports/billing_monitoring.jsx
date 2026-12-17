import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "../../lib/supabaseClient";
import { FaFileCsv, FaPrint, FaSyncAlt, FaSearch } from "react-icons/fa";

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const peso = (n) => `₱${fmt(n)}`;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sum = (rows, key) => r2(rows.reduce((s, r) => s + (Number(r[key]) || 0), 0));
const ymd = (d) => d.toLocaleDateString("en-CA"); // local YYYY-MM-DD

// approved + lahat ng kasunod na status
const APPROVED = ["approved", "unpaid", "paid"];
const BANKS = { bdo: "BDO", chinabank: "Chinabank" };
const PAGE_SIZES = [10, 25, 50, 100];

// lampas sa 1000-row limit ng Supabase
const fetchAll = async (table, columns) => {
  let all = [];
  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order("id", { ascending: true })
      .range(all.length, all.length + 999);
    if (error) throw error;
    if (!data.length) return all;
    all = all.concat(data);
  }
};

const statusLabel = (s) => {
  if (s.status === "paid") return "Paid";
  if (APPROVED.includes(s.status)) return s.emailed_at ? "Approved" : "Not emailed";
  if (s.status === "pending_approval") return "Pending";
  return s.rejected_at ? "Rejected" : "Draft";
};

const STATUS_CLS = {
  Paid: "bg-green-100 text-green-700",
  Approved: "bg-blue-100 text-blue-700",
  Pending: "bg-amber-100 text-amber-700",
  "Not emailed": "bg-orange-100 text-orange-700",
  Rejected: "bg-red-100 text-red-600",
  Draft: "bg-gray-100 text-gray-500",
};

// "Approved" sa report = approved AT na-email na
const isSent = (s) => s.isApproved && !!s.emailed_at;

const SOA_FILTERS = {
  all: ["All billed", () => true],
  approved: ["Approved (emailed)", isSent],
  notApproved: ["Not approved / not emailed", (s) => !isSent(s)],
  notEmailed: ["Approved, not emailed", (s) => s.isApproved && !s.emailed_at],
  open: ["Uncollected", (s) => s.balance > 0.005],
   overdue: ["Overdue", (s) => s.overdue],
  notDue: ["Not yet due", (s) => s.balance > 0.005 && !s.overdue],
};

const DEPOSIT_FILTERS = {
  all: ["All collections", () => true],
  deposited: ["Deposited", (r) => r.deposit_status === "deposited"],
  undeposited: ["Undeposited", (r) => r.deposit_status !== "deposited"],
};

// [header, key, type]
const COLUMNS = {
  soa: [
    ["SOA No.", "soa_number"],
    ["Client", "client"],
    ["SOA Date", "soa_date"],
    ["Due Date", "due_date"],
    ["Status", "statusText", "status"],
    ["Approved By", "approved_by"],
    ["Emailed", "emailedDate"],
    ["Billed", "billed", "money"],
    ["Amount Due", "due", "money"],
    ["Paid", "paid", "money"],
    ["Balance", "balance", "money"],
  ],
  deposits: [
    ["Invoice", "invoice_number"],
    ["Client", "client"],
    ["SOA No.", "soa_number"],
    ["Collected", "payment_date"],
    ["Method", "method"],
    ["Collected By", "collected_by"],
    ["Deposit", "depositText"],
    ["Date Deposited", "deposited_date"],
    ["Bank", "bank"],
    ["Amount", "amount", "money"],
  ],
  clients: [
    ["Client", "client"],
    ["No. of SOA", "count"],
    ["Billed (approved)", "billed", "money"],
    ["Paid", "paid", "money"],
    ["Balance", "balance", "money"],
    ["Overdue", "overdueAmount", "money"],
  ],
};

const TABS = [
  ["soa", "Billing / SOA"],
  ["deposits", "Collections & Deposits"],
  ["clients", "Per Client"],
];

export default function BillingReports() {
  const [soas, setSoas] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("soa");
  const [soaFilter, setSoaFilter] = useState("all");
  const [depFilter, setDepFilter] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statements, items, ors, clients] = await Promise.all([
        fetchAll("billing_statements", "*"),
        fetchAll("billing_items", "id, billing_id, amount"),
        fetchAll("official_receipts", "*"),
        fetchAll("client_profile", "id, client_id, business_name, first_name, last_name"),
      ]);

      const names = {};
      clients.forEach((c) => {
        names[c.client_id] =
          c.business_name || [c.first_name, c.last_name].filter(Boolean).join(" ");
      });

      const charges = {};
      items.forEach((i) => {
        charges[i.billing_id] = (charges[i.billing_id] || 0) + (Number(i.amount) || 0);
      });
      const paidMap = {};
      ors.forEach((r) => {
        if (r.billing_id)
          paidMap[r.billing_id] = (paidMap[r.billing_id] || 0) + (Number(r.amount) || 0);
      });

      const today = ymd(new Date());
      setSoas(
        statements.map((s) => {
          const isApproved = APPROVED.includes(s.status);
          const due = r2(
            (charges[s.id] || 0) -
              (Number(s.down_payment) || 0) -
              (Number(s.withholding_tax) || 0),
          );
          const paid = r2(paidMap[s.id]);
          // charges - paid, kapareho ng Record Payment at Billing Summary
          const billed = r2(charges[s.id]);
          const balance =
            isApproved && s.status !== "paid" ? Math.max(r2(billed - paid), 0) : 0;
          return {
            ...s,
            client: s.bill_to || names[s.client_id] || s.client_id,
            isApproved,
            statusText: statusLabel(s),
            emailedDate: s.emailed_at ? ymd(new Date(s.emailed_at)) : "",
            due,
            billed,
            paid,
            balance,
            overdue: balance > 0.005 && !!s.due_date && s.due_date < today,
          };
        }),
      );

      // "credit" = galing sa client credit, walang perang idedeposito
      setReceipts(
        ors
          .filter((r) => r.payment_method !== "credit")
          .map((r) => ({
            ...r,
            client: names[r.client_id] || r.client_id,
            method: (r.payment_method || "").replace(/_/g, " "),
            depositText:
              r.deposit_status === "deposited" ? "Deposited" : "Undeposited",
            bank: BANKS[r.receiving_bank] || r.receiving_bank || "",
          })),
      );
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [tab, soaFilter, depFilter, from, to, search, pageSize]);

  // ── Filtering ──
  const inRange = (d) => (!from || (d && d >= from)) && (!to || (d && d <= to));
  const q = search.trim().toLowerCase();
  const matches = (...values) =>
    !q || values.some((v) => String(v || "").toLowerCase().includes(q));

  const periodSoas = soas.filter(
    (s) => inRange(s.soa_date) && matches(s.client, s.soa_number, s.client_id),
  );
  const periodReceipts = receipts.filter((r) =>
    matches(r.client, r.invoice_number, r.soa_number, r.client_id),
  );
  const collected = periodReceipts.filter((r) => inRange(r.payment_date));
  // Deposited = petsa ng deposit; Undeposited = petsa ng koleksyon
 // Collected = Deposited + Undeposited (petsa ng koleksyon ang basehan)
const deposited = collected.filter(DEPOSIT_FILTERS.deposited[1]);
  const undeposited = collected.filter(DEPOSIT_FILTERS.undeposited[1]);

  const byClient = {};
  periodSoas
    .filter((s) => s.isApproved)
    .forEach((s) => {
      const c = (byClient[s.client_id] ||= {
        id: s.client_id,
        client: s.client,
        count: 0,
        billed: 0,
        paid: 0,
        balance: 0,
        overdueAmount: 0,
      });
      c.count += 1;
      c.billed = r2(c.billed + s.billed);
      c.paid = r2(c.paid + s.paid);
      c.balance = r2(c.balance + s.balance);
      if (s.overdue) c.overdueAmount = r2(c.overdueAmount + s.balance);
    });

  let rows;
  if (tab === "soa") {
    rows = periodSoas
      .filter(SOA_FILTERS[soaFilter][1])
      .sort((a, b) => String(b.soa_number).localeCompare(String(a.soa_number)));
  } else if (tab === "deposits") {
    const source = { all: collected, deposited, undeposited }[depFilter];
    rows = [...source].sort((a, b) =>
      String(b.payment_date).localeCompare(String(a.payment_date)),
    );
  } else {
    rows = Object.values(byClient).sort((a, b) => b.balance - a.balance);
  }

  const columns = COLUMNS[tab];
   const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const filters = tab === "soa" ? SOA_FILTERS : tab === "deposits" ? DEPOSIT_FILTERS : null;
  const activeFilter = tab === "soa" ? soaFilter : depFilter;
  const setFilter = tab === "soa" ? setSoaFilter : setDepFilter;
  const title = `${TABS.find((t) => t[0] === tab)[1]}${
    filters ? ` - ${filters[activeFilter][0]}` : ""
  }`;

  // ── Summary cards (clickable) ──
  const soaItem = (label, key, field, color) => {
    const list = periodSoas.filter(SOA_FILTERS[key][1]);
    return {
      label,
      color,
      amount: sum(list, field),
      note: `${list.length} SOA`,
      active: tab === "soa" && soaFilter === key,
      onClick: () => {
        setTab("soa");
        setSoaFilter(key);
      },
    };
  };
  const depItem = (label, key, list, color) => ({
    label,
    color,
    amount: sum(list, "amount"),
    note: `${list.length} receipt(s)`,
    active: tab === "deposits" && depFilter === key,
    onClick: () => {
      setTab("deposits");
      setDepFilter(key);
    },
  });
  const cards = [
    {
      total: soaItem("Total billed", "all", "billed"),
      parts: [
        soaItem("Approved", "approved", "billed", "bg-blue-500"),
        soaItem("Not approved", "notApproved", "billed", "bg-orange-400"),
      ],
    },
    {
      total: soaItem("Uncollected", "open", "balance"),
      parts: [
        soaItem("Overdue", "overdue", "balance", "bg-red-500"),
        soaItem("Not yet due", "notDue", "balance", "bg-amber-400"),
      ],
    },
    {
      total: depItem("Collected", "all", collected),
      parts: [
        depItem("Deposited", "deposited", deposited, "bg-green-500"),
        depItem("Undeposited", "undeposited", undeposited, "bg-amber-400"),
      ],
    },
  ];

  // ── Export ──
  const exportCSV = () => {
    const cell = (v) => {
      let s = String(v ?? "");
      // iwas formula injection sa Excel
      if (typeof v === "string" && /^[=+\-@]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [
      columns.map((c) => cell(c[0])),
      ...rows.map((r) => columns.map((c) => cell(r[c[1]]))),
      columns.map((c, i) =>
        cell(c[2] === "money" ? sum(rows, c[1]) : i === 0 ? "TOTAL" : ""),
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.map((l) => l.join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/[^a-z0-9]+/gi, "_")}_${ymd(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const thisMonth = () => {
    const now = new Date();
    setFrom(ymd(new Date(now.getFullYear(), now.getMonth(), 1)));
    setTo(ymd(now));
  };

  const inputCls =
    "px-3 py-2 text-sm bg-white border rounded-md border-slate-200 focus:outline-none focus:border-slate-400";
  const btnCls =
    "flex items-center gap-2 px-3 py-2 text-sm bg-white border rounded-md border-slate-200 hover:bg-slate-50 disabled:opacity-40";

  return (
    <div className="min-h-screen p-6 bg-gray-50">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .report-print, .report-print * { visibility: visible; }
          .report-print { position: absolute; top: 0; left: 0; width: 100%; overflow: visible; }
          @page { size: A4 landscape; margin: 8mm; }
        }
      `}</style>

      {/* HEADER */}
      <div
        className="px-6 py-5 mb-5 rounded-2xl"
        style={{
          background: "linear-gradient(120deg, #14240a 0%, #2a4a0c 55%, #4d7c0f 130%)",
        }}
      >
        <p className="text-[11px] font-semibold tracking-widest uppercase text-white/50">
          Reports
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-white">Billing Reports</h1>
        <p className="text-sm text-white/60">
          Billing, approval, email, collection at deposit status.
        </p>
      </div>

      {/* DATE + SEARCH */}
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <label className="text-xs text-slate-500">
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`block mt-1 ${inputCls}`} />
        </label>
        <label className="text-xs text-slate-500">
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`block mt-1 ${inputCls}`} />
        </label>
        <button onClick={thisMonth} className={btnCls}>This month</button>
        <button
          onClick={() => {
            setFrom("");
            setTo("");
          }}
          className={btnCls}
        >
          All time
        </button>
        <div className="relative ml-auto">
          <FaSearch size={11} className="absolute -translate-y-1/2 left-3 top-1/2 text-slate-300" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Client, SOA, invoice..."
            className={`w-64 !pl-8 ${inputCls}`}
          />
        </div>
        <button onClick={load} disabled={loading} className={btnCls} title="Refresh">
          <FaSyncAlt size={12} className={loading ? "animate-spin" : ""} />
        </button>
        <button onClick={exportCSV} disabled={loading || !rows.length} className={btnCls}>
          <FaFileCsv size={12} /> Excel (CSV)
        </button>
        <button onClick={() => window.print()} disabled={loading || !rows.length} className={btnCls}>
          <FaPrint size={12} /> Print
        </button>
      </div>

      {error && (
        <p className="px-4 py-3 mb-4 text-sm text-red-700 border-l-4 border-red-500 rounded-md bg-red-50">
          {error}
        </p>
      )}

         {/* CARDS */}
      <div className="grid grid-cols-1 gap-4 mb-5 lg:grid-cols-3">
        {cards.map(({ total, parts }) => (
          <div key={total.label} className="p-2 bg-white border shadow-sm rounded-xl border-slate-200">
            <button
              onClick={total.onClick}
              className={`w-full p-3 text-left rounded-lg hover:bg-slate-50 ${
                total.active ? "bg-green-50 ring-1 ring-green-600" : ""
              }`}
            >
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-500">{total.label}</span>
                <span className="text-slate-400">{loading ? "" : total.note}</span>
              </div>
              <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-slate-800">
                {loading ? "..." : peso(total.amount)}
              </p>
            </button>

            <div className="flex h-1.5 mx-3 my-1 overflow-hidden rounded-full bg-slate-100">
              {!loading &&
                total.amount > 0 &&
                parts.map((p) => (
                  <div key={p.label} className={p.color} style={{ width: `${(p.amount / total.amount) * 100}%` }} />
                ))}
            </div>

            <div className="flex items-stretch gap-1 mt-2">
              {parts.map((p, i) => (
                <React.Fragment key={p.label}>
                  {i > 0 && <span className="self-center text-lg text-slate-300">+</span>}
                  <button
                    onClick={p.onClick}
                    className={`flex-1 min-w-0 p-3 text-left rounded-lg hover:bg-slate-50 ${
                      p.active ? "bg-green-50 ring-1 ring-green-600" : ""
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span className={`w-2 h-2 rounded-full ${p.color}`} />
                      {p.label}
                    </div>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-slate-700">
                      {loading ? "..." : peso(p.amount)}
                    </p>
                    <p className="text-[11px] text-slate-400">{loading ? "\u00a0" : p.note}</p>
                  </button>
                </React.Fragment>
              ))}
            </div>
          </div>
        ))}
      </div>
      {/* TABS + FILTERS */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex gap-1 p-1 bg-white border rounded-lg border-slate-200">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                tab === key ? "bg-gray-800 text-white" : "text-gray-500 hover:bg-gray-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {filters && (
          <select value={activeFilter} onChange={(e) => setFilter(e.target.value)} className={inputCls}>
            {Object.entries(filters).map(([key, [label]]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        )}
      </div>

      {/* TABLE (lahat ng rows kasama sa print, page lang sa screen) */}
      <div className="overflow-x-auto bg-white border border-gray-200 rounded-lg report-print">
        <p className="hidden p-2 text-sm font-semibold print:block">
          Fortiserv - {title} ({from || "start"} to {to || "present"})
        </p>
        <table className="w-full text-xs">
          <thead className="text-gray-500 bg-gray-50">
            <tr>
              {columns.map(([header, , type]) => (
                <th key={header} className={`px-3 py-2 font-medium ${type === "money" ? "text-right" : "text-left"}`}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading || !rows.length ? (
              <tr>
                <td colSpan={columns.length} className="py-8 text-center text-gray-400">
                  {loading ? "Loading..." : "Walang record."}
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr
                  key={r.id}
                  className={`border-t border-gray-100 ${
                    Math.floor(i / pageSize) === currentPage - 1 ? "" : "hidden print:table-row"
                  }`}
                >
                  {columns.map(([header, key, type]) => (
                    <td key={header} className={`px-3 py-2 ${type === "money" ? "text-right font-mono" : ""} ${key === "method" ? "capitalize" : ""}`}>
                      {type === "money" ? (
                        peso(r[key])
                      ) : type === "status" ? (
                        <span className={`px-2 py-0.5 rounded-full font-medium ${STATUS_CLS[r[key]]}`}>
                          {r[key]}
                        </span>
                      ) : (
                        r[key] || "—"
                      )}
                    </td>
                  ))}
                </tr>
              ))
            )}
            {!loading && rows.length > 0 && (
              <tr className="font-semibold border-t-2 border-gray-200">
                {columns.map(([header, key, type], i) => (
                  <td key={header} className={`px-3 py-2 ${type === "money" ? "text-right font-mono" : ""}`}>
                    {type === "money" ? peso(sum(rows, key)) : i === 0 ? "TOTAL" : ""}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>

        {!loading && rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Rows per page</span>
            <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className={inputCls}>
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <span>
              {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, rows.length)} of {rows.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} className={btnCls}>
              Previous
            </button>
            <span>Page {currentPage} of {totalPages}</span>
            <button onClick={() => setPage(currentPage + 1)} disabled={currentPage === totalPages} className={btnCls}>
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}