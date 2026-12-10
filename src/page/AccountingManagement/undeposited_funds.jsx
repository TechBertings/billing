import React, { useState, useEffect, useCallback, Fragment } from "react";
import { supabase } from "../../lib/supabaseClient";
import {
  FaCheckCircle,
  FaEye,
  FaEyeSlash,
  FaTimes,
} from "react-icons/fa";
import { completeActiveTask } from "../../lib/task_completion";
import PendingTasks from "../../components/pending_task";

const RECEIVING_BANKS = [
  { value: "bdo", label: "BDO" },
  { value: "chinabank", label: "Chinabank" },
];

function fmt(n) {
  return Number(n || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const AMOUNT_KEYS = ["amount", "income_amount", "remittance_amount"];

const Sk = ({ className = "", style }) => (
  <div className={`dash-shimmer rounded ${className}`} style={style} />
);

const PAGE_SIZES = [10, 25, 50, 100];

// Kinukuha ang LAHAT ng rows, batch by batch (lampas sa 1000 limit)
const fetchAllRows = async (buildQuery) => {
  let all = [];
  while (true) {
    const { data, error } = await buildQuery().range(
      all.length,
      all.length + 999,
    );
    if (error) throw error;
    if (!data.length) return all;
    all = all.concat(data);
  }
};

export default function UndepositedFunds({ currentUser }) {
  const [receipts, setReceipts] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [depositDate, setDepositDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [bankCode, setBankCode] = useState("bdo");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [clientNames, setClientNames] = useState({});
    const [openId, setOpenId] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [modal, setModal] = useState(null); // { receipt, items, loading, error }

   const fetchUndeposited = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAllRows(() =>
        supabase
          .from("official_receipts")
          .select("*")
          .eq("deposit_status", "undeposited")
          .order("payment_date", { ascending: true })
          .order("id", { ascending: true }),
      );
      setReceipts(data);

      const ids = [...new Set(data.map((r) => r.client_id).filter(Boolean))];
      if (ids.length) {
        // uuid/number = "id" column, kung hindi ay client code
        const col = /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27})$/i.test(String(ids[0]))
          ? "id"
          : "client_id";
        const names = {};
        // chunk para hindi masyadong mahaba ang request
        for (let i = 0; i < ids.length; i += 100) {
          const { data: clients } = await supabase
            .from("client_profile")
            .select("id, client_id, business_name, first_name, last_name")
            .in(col, ids.slice(i, i + 100));
          (clients || []).forEach((c) => {
            names[c[col]] =
              c.business_name ||
              [c.first_name, c.last_name].filter(Boolean).join(" ");
          });
        }
        setClientNames(names);
      }
    } catch (err) {
      console.error("Undeposited fetch error:", err);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchUndeposited();
  }, [fetchUndeposited]);

  // SOA number -> billing_statements -> billing_items
  const openBilling = async (receipt) => {
    setModal({ receipt, items: [], loading: true, error: "" });
    const { data: bill, error: billError } = await supabase
      .from("billing_statements")
      .select("id")
      .eq("soa_number", receipt.soa_number)
      .maybeSingle();

    let items = [];
    let error = billError?.message || (!bill ? "SOA not found.." : "");
    if (bill) {
      const res = await supabase
        .from("billing_items")
        .select("*")
        .eq("billing_id", bill.id);
      items = res.data || [];
      error = res.error?.message || "";
    }
    // huwag i-overwrite kung naisara na o iba na ang binuksan
    setModal((m) =>
      m?.receipt.id === receipt.id
        ? { receipt, items, loading: false, error }
        : m,
    );
  };

  const toggle = (id) =>
    setSelected((s) => {
      const next = new Set(s);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const total = receipts
    .filter((r) => selected.has(r.id))
    .reduce((s, r) => s + Number(r.amount || 0), 0);

  const markAsDeposited = async () => {
    if (selected.size === 0) return;
    setSaving(true);
    try {
      const batchId = crypto.randomUUID();
      const { error } = await supabase
        .from("official_receipts")
        .update({
          deposit_status: "deposited",
          deposited_date: depositDate,
          receiving_bank: bankCode,
          deposit_batch_id: batchId,
        })
        .in("id", Array.from(selected));
      if (error) throw error;
      await completeActiveTask("undeposited_funds", batchId);
      setSelected(new Set());
      await fetchUndeposited();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
    setSaving(false);
  };

     const totalPages = Math.max(1, Math.ceil(receipts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = receipts.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const undepositedTotal = receipts.reduce(
    (s, r) => s + Number(r.amount || 0),
    0,
  );

  const billedTotal = (modal?.items || []).reduce(
    (s, i) => s + Number(i.amount || 0),
    0,
  );
  const breakdown = Object.entries(modal?.receipt.remittance_breakdown || {});

  return (
     <div className="min-h-screen p-6 bg-gray-50">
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


          {/* HEADER */}
      <div
        className="relative mb-5 overflow-hidden rounded-2xl"
        style={{
          background:
            "linear-gradient(120deg, #14240a 0%, #2a4a0c 55%, #4d7c0f 130%)",
        }}
      >
        <div className="absolute rounded-full -right-10 -top-16 w-64 h-64 opacity-[0.07] bg-white" />
        <div className="absolute rounded-full right-40 -bottom-24 w-56 h-56 opacity-[0.05] bg-white" />

        <div className="relative flex flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-[11px] font-semibold tracking-widest uppercase text-white/50">
              Cash Management
            </p>
            <h1 className="mt-1 text-2xl font-semibold leading-tight text-white">
              Undeposited Funds
            </h1>
            <p className="text-sm text-white/60 mt-0.5">
              Cash and cheques collected but not yet deposited to the bank.
            </p>
          </div>

          <div className="flex gap-3">
            <div className="px-4 py-2 border rounded-xl bg-white/10 border-white/10 backdrop-blur">
              <p className="text-[11px] font-medium text-white/60">Items</p>
                          {loading ? (
                <Sk className="w-8 h-6 mt-0.5 !bg-white/20 !bg-none" />
              ) : (
                <p className="text-lg font-semibold text-white">
                  {receipts.length}
                </p>
              )}
            </div>
            <div className="px-4 py-2 border rounded-xl bg-white/10 border-white/10 backdrop-blur">
              <p className="text-[11px] font-medium text-white/60">
                Total undeposited
              </p>
                         {loading ? (
                <Sk className="h-6 mt-0.5 w-28 !bg-white/20 !bg-none" />
              ) : (
                <p className="font-mono text-lg font-semibold text-white">
                  ₱{fmt(undepositedTotal)}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mb-4">
        <PendingTasks
          taskType="undeposited_funds"
          currentUser={currentUser}
          refreshKey={saving}
        />
      </div>

      {/* DEPOSIT CONTROLS */}
      <div className="flex flex-wrap items-end gap-3 p-4 mb-4 bg-white border rounded-lg border-slate-200">
        <div>
          <label className="block mb-1 text-xs font-medium text-slate-500">
            Deposit date
          </label>
          <input
            type="date"
            value={depositDate}
            onChange={(e) => setDepositDate(e.target.value)}
            className="px-3 py-2 text-sm bg-white border rounded-md border-slate-200 focus:outline-none focus:border-slate-400"
          />
        </div>
        <div>
          <label className="block mb-1 text-xs font-medium text-slate-500">
            Deposit to bank
          </label>
          <select
            value={bankCode}
            onChange={(e) => setBankCode(e.target.value)}
            className="px-3 py-2 text-sm bg-white border rounded-md border-slate-200 focus:outline-none focus:border-slate-400"
          >
            {RECEIVING_BANKS.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 ml-auto">
          {selected.size > 0 && (
            <div className="text-right">
              <p className="text-[11px] text-slate-400">
                {selected.size} selected
              </p>
              <p className="font-mono text-sm font-semibold text-slate-700">
                ₱{fmt(total)}
              </p>
            </div>
          )}
          <button
            onClick={markAsDeposited}
            disabled={saving || selected.size === 0}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white rounded-md transition hover:opacity-90 disabled:opacity-50"
            style={{ background: "#14240a" }}
          >
            <FaCheckCircle size={12} />
            {saving ? "Saving..." : "Mark as deposited"}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto bg-white border border-gray-200 rounded-lg">
        <table className="w-full text-xs">
          <thead className="text-gray-500 bg-gray-50">
            <tr>
              <th className="w-8 px-3 py-2"></th>
              <th className="px-3 py-2 font-medium text-left">
                Date Collected
              </th>
              <th className="px-3 py-2 font-medium text-left">Invoice</th>
              <th className="px-3 py-2 font-medium text-left">Client</th>
              <th className="px-3 py-2 font-medium text-left">Method</th>
              <th className="px-3 py-2 font-medium text-left">
                Cheque No./Bank
              </th>
              <th className="px-3 py-2 font-medium text-right">Amount</th>
              <th className="w-10 px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
                        {loading ? (
              Array.from({ length: 5 }, (_, i) => (
                <tr key={i} className="border-t border-gray-50">
                  <td className="px-3 py-3"><Sk className="w-3.5 h-3.5" /></td>
                  <td className="px-3 py-3"><Sk className="w-20 h-3" /></td>
                  <td className="px-3 py-3"><Sk className="w-24 h-3" /></td>
                  <td className="px-3 py-3"><Sk className="w-40 h-3" /></td>
                  <td className="px-3 py-3"><Sk className="w-12 h-3" /></td>
                  <td className="px-3 py-3"><Sk className="w-16 h-3" /></td>
                  <td className="px-3 py-3"><Sk className="w-20 h-3 ml-auto" /></td>
                  <td className="px-3 py-3"><Sk className="w-4 h-4 ml-auto" /></td>
                </tr>
              ))
            ) : receipts.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-6 text-center text-gray-400">
                  No undeposited items.
                </td>
              </tr>
            ) : (
                        pageRows.map((r) => (
                <Fragment key={r.id}>
                  <tr className="border-t border-gray-50">
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={() => toggle(r.id)}
                        className="w-3.5 h-3.5 accent-green-700"
                      />
                    </td>
                    <td className="px-3 py-2">{r.payment_date}</td>
                    <td className="px-3 py-2 font-mono">{r.invoice_number}</td>
                    <td className="px-3 py-2">
                      {clientNames[r.client_id] || r.client_id || "—"}
                    </td>
                    <td className="px-3 py-2 capitalize">{r.payment_method}</td>
                    <td className="px-3 py-2">
                      {r.cheque_number
                        ? `${r.cheque_number} / ${r.cheque_bank || "—"}`
                        : "—"}
                    </td>
                    <td className="px-3 py-2 font-mono text-right">
                      ₱{fmt(r.amount)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => setOpenId(openId === r.id ? null : r.id)}
                        title={
                          openId === r.id ? "Hide details" : "View details"
                        }
                        aria-label={
                          openId === r.id ? "Hide details" : "View details"
                        }
                        className="p-1 text-gray-900"
                      >
                        {openId === r.id ? (
                          <FaEyeSlash size={13} />
                        ) : (
                          <FaEye size={13} />
                        )}
                      </button>
                    </td>
                  </tr>
                  {openId === r.id && (
                    <tr className="bg-gray-50">
                      <td colSpan={8} className="px-10 py-3">
                        <div className="grid grid-cols-3 gap-2">
                          {Object.entries(r)
                            .filter(
                              ([k, v]) =>
                                v !== null &&
                                v !== "" &&
                                k !== "remittance_breakdown" &&
                                !/(^id|_id)$/.test(k),
                            )
                            .map(([k, v]) => (
                              <div key={k}>
                                <p className="text-gray-400 capitalize">
                                  {k.replace(/_/g, " ")}
                                </p>
                                <p className="text-gray-700 break-words">
                                  {AMOUNT_KEYS.includes(k)
                                    ? `₱${fmt(v)}`
                                    : String(v)}
                                </p>
                              </div>
                            ))}
                          <div>
                            <p className="text-gray-400">Billing Details</p>
                            <button
                              onClick={() => openBilling(r)}
                              title="View billing details"
                              aria-label="View billing details"
                              className="p-1 text-gray-900"
                            >
                              <FaEye size={14} />
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))
            )}
          </tbody>
            </table>
      </div>

      {!loading && receipts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span>
              Showing {(safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, receipts.length)} of{" "}
              {receipts.length}
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2 py-1 bg-white border rounded-md border-slate-200"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(safePage - 1)}
              disabled={safePage <= 1}
              className="px-3 py-1 bg-white border rounded-md border-slate-200 hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <span>
              Page {safePage} of {totalPages}
            </span>
            <button
              onClick={() => setPage(safePage + 1)}
              disabled={safePage >= totalPages}
              className="px-3 py-1 bg-white border rounded-md border-slate-200 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-3xl bg-white rounded-lg shadow-xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-800">
                Billing Details — {modal.receipt.soa_number}
              </h2>
              <button
                onClick={() => setModal(null)}
                aria-label="Close"
                className="text-gray-400"
              >
                <FaTimes />
              </button>
            </div>

            <div className="p-5 overflow-auto text-xs">
              {modal.loading ? (
                <p className="text-center text-gray-400">Loading...</p>
              ) : modal.error ? (
                <p className="text-center text-red-600">{modal.error}</p>
              ) : (
                <>
                  <table className="w-full">
                    <thead className="text-gray-500 bg-gray-50">
                      <tr>
                        {[
                          "Code",
                          "Agency",
                          "Description",
                          "Period",
                          "Type",
                        ].map((h) => (
                          <th
                            key={h}
                            className="px-2 py-2 font-medium text-left"
                          >
                            {h}
                          </th>
                        ))}
                        <th className="px-2 py-2 font-medium text-right">
                          Billed
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {modal.items.map((i) => (
                        <tr key={i.id} className="border-t border-gray-100">
                          <td className="px-2 py-2 font-mono">
                            {i.account_code || "—"}
                          </td>
                          <td className="px-2 py-2">{i.agency || "—"}</td>
                          <td className="px-2 py-2">{i.description}</td>
                          <td className="px-2 py-2">
                            {i.period_covered || "—"}
                          </td>
                          <td className="px-2 py-2 capitalize">
                            {i.item_type}
                          </td>
                          <td className="px-2 py-2 font-mono text-right">
                            ₱{fmt(i.amount)}
                          </td>
                        </tr>
                      ))}
                      <tr className="font-semibold border-t-2 border-gray-200">
                        <td colSpan={5} className="px-2 py-2">
                          Total billed
                        </td>
                        <td className="px-2 py-2 font-mono text-right">
                          ₱{fmt(billedTotal)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {breakdown.length > 0 && (
                    <div className="mt-5">
                      <p className="mb-1 font-semibold text-gray-700">
                        Remittance paid in this receipt
                      </p>
                      {breakdown.map(([code, amount]) => (
                        <div
                          key={code}
                          className="flex justify-between gap-4 py-1 border-t border-gray-100"
                        >
                          <span>
                            <span className="font-mono">{code}</span>{" "}
                            {
                              modal.items.find((i) => i.account_code === code)
                                ?.description
                            }
                          </span>
                          <span className="font-mono">₱{fmt(amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end gap-6 pt-3 mt-3 font-semibold border-t border-gray-200">
                    <span>Income: ₱{fmt(modal.receipt.income_amount)}</span>
                    <span>
                      Remittance: ₱{fmt(modal.receipt.remittance_amount)}
                    </span>
                    <span>Paid: ₱{fmt(modal.receipt.amount)}</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
