import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

const peso = (n) =>
  "₱" + Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const must = ({ data, error }) => {
  if (error) throw error;
  return data;
};

// Kunin ang record gamit ang completed_ref_id ng task
async function loadRecord(task) {
  const ref = task.completed_ref_id;

  if (task.task_type === "create_billing") {
    const bill = must(
      await supabase.from("billing_statements").select("*").eq("soa_number", ref).maybeSingle()
    );
    if (!bill) return null;
    const items = must(await supabase.from("billing_items").select("*").eq("billing_id", bill.id)) || [];
    const total =
      items.reduce((s, i) => s + Number(i.amount || 0), 0) -
      Number(bill.down_payment || 0) -
      Number(bill.withholding_tax || 0);
    return {
      clientId: bill.client_id,
      info: [
        ["SOA No.", bill.soa_number],
        ["Bill to", bill.bill_to],
        ["SOA date", bill.soa_date],
        ["Due date", bill.due_date],
        ["SOA status", bill.status],
        ["Created by", bill.created_by_name],
        ["Total due", peso(total)],
      ],
      lines: items.map((i) => [i.id, `${i.description} ${i.period_covered || ""}`, i.amount]),
    };
  }

  if (task.task_type === "record_payment") {
    const r = must(
      await supabase.from("official_receipts").select("*").eq("invoice_number", ref).maybeSingle()
    );
    if (!r) return null;
    const reversal = must(
      await supabase
        .from("official_receipts")
        .select("invoice_number")
        .ilike("notes", `Reversal of Invoice ${ref} %`)
        .limit(1)
    );
    return {
      clientId: r.client_id,
      warning: reversal?.length ? `This has been reversed(${reversal[0].invoice_number}).` : "",
      info: [
        ["Invoice No.", r.invoice_number],
        ["SOA No.", r.soa_number || "General payment"],
        ["Payment date", r.payment_date],
        ["Method", r.payment_method],
        ["Reference", r.reference_number],
        ["Recorded by", r.recorded_by],
        ["Amount", peso(r.amount)],
      ],
      lines: [],
    };
  }

  if (task.task_type === "undeposited_funds") {
    const rows = must(await supabase.from("official_receipts").select("*").eq("deposit_batch_id", ref));
    if (!rows?.length) return null;
    return {
      info: [
        ["Deposit date", rows[0].deposited_date],
        ["Bank", rows[0].receiving_bank],
        ["Total", peso(rows.reduce((s, r) => s + Number(r.amount || 0), 0))],
      ],
      lines: rows.map((r) => [r.id, r.invoice_number, r.amount]),
    };
  }
  return null;
}

export default function TaskRecord({ task }) {
  const [state, setState] = useState({ loading: true, record: null, error: "" });

  useEffect(() => {
    let active = true;
    setState({ loading: true, record: null, error: "" });
    if (!task.completed_ref_id) return;
    loadRecord(task)
      .then((record) => active && setState({ loading: false, record, error: "" }))
      .catch((e) => active && setState({ loading: false, record: null, error: e.message }));
    return () => {
      active = false;
    };
  }, [task.id, task.completed_ref_id, task.task_type]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!task.completed_ref_id) return null;
  const { loading, record, error } = state;
  const wrongClient =
    record?.clientId && task.target_client_id && String(record.clientId) !== String(task.target_client_id);

  return (
    <div className="p-4 space-y-3 text-xs border border-gray-200 rounded-xl">
      <p className="font-semibold text-black">Created record</p>
      {loading && <p className="text-gray-400">Loading...</p>}
      {error && <p className="text-red-600">{error}</p>}
      {!loading && !error && !record && (
        <p className="text-red-600">No record found for Ref #{task.completed_ref_id}.</p>
      )}
      {record && (
        <>
          {wrongClient && <p className="font-semibold text-red-600">Client does not match the task.</p>}
          {record.warning && <p className="font-semibold text-red-600">{record.warning}</p>}
          <div className="grid grid-cols-2 gap-2">
            {record.info.map(([label, value]) => (
              <div key={label}>
                <p className="text-gray-400">{label}</p>
                <p className="text-gray-800 break-words">{value || "—"}</p>
              </div>
            ))}
          </div>
          {record.lines.map(([id, label, amount]) => (
            <div key={id} className="flex justify-between gap-4 pt-1 border-t border-gray-100">
              <span>{label}</span>
              <span className="font-mono">{peso(amount)}</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}