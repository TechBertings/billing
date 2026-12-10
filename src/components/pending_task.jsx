import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { setActiveTask, getActiveTask } from "../lib/task_completion";

export default function PendingTasks({ taskType, currentUser, selectedClient, refreshKey, onPick }) {
  const [tasks, setTasks] = useState([]);
  const userId = currentUser?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    supabase
      .from("tasks")
      .select("*")
      .eq("assigned_to_id", String(userId))
      .eq("task_type", taskType)
      .in("status", ["pending", "in_progress"])
      .order("due_date", { ascending: true })
      .then(({ data, error }) => {
        if (error) console.error("pending tasks:", error);
        if (active) setTasks(data || []);
      });
    return () => {
      active = false;
    };
  }, [userId, taskType, refreshKey]);

   const start = async (task) => {
    if (
      task.completed_ref_id &&
      !window.confirm(
        `This task already has a record (Ref #${task.completed_ref_id}). Create a new one only if it was removed or voided. Continue?`
      )
    )
      return;

    let client = null;
    if (task.target_client_id) {
      const { data, error } = await supabase
        .from("client_profile")
        .select(
          "id, client_id, business_name, trade_name, first_name, middle_name, last_name, registered_business_address, approval_status, email_address"
        )
        .eq("client_id", task.target_client_id)
        .maybeSingle();
      if (error || !data) return alert(error?.message || "Client not found.");
      client = data;
    }

    setActiveTask({ ...task, target_client: client });
    if (task.status === "pending")
      await supabase.from("tasks").update({ status: "in_progress" }).eq("id", task.id);
    setTasks((p) => p.map((t) => (t.id === task.id ? { ...t, status: "in_progress" } : t)));
    if (client) onPick?.(client);
  };

  if (!tasks.length) return null;
  const activeId = getActiveTask()?.id;
  const today = new Date().toLocaleDateString("en-CA");

  return (
    <div className="p-5 bg-white border rounded-lg border-amber-200">
      <p className="mb-3 text-sm font-semibold text-gray-800">Pending Tasks ({tasks.length})</p>
      <div className="overflow-y-auto divide-y divide-gray-100 max-h-60">
        {tasks.map((t) => {
          const current =
            t.id === activeId &&
            (!t.target_client_id || String(selectedClient?.client_id) === String(t.target_client_id));
          return (
            <div key={t.id} className="flex items-center justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-800">{t.target_client_name || t.title}</p>
                <p className={`text-xs ${t.due_date < today ? "text-red-600" : "text-gray-500"}`}>
                  {t.title}, due {t.due_date}
                  {t.due_date < today ? " (overdue)" : ""}
                </p>
                {t.description && <p className="text-xs text-gray-400">{t.description}</p>}
                {t.review_note && <p className="text-xs text-red-600">Returned: {t.review_note}</p>}
              </div>
              <button
                onClick={() => start(t)}
                disabled={current}
                className="px-3 py-1.5 text-xs font-semibold text-white rounded-md shrink-0 bg-[#14240a] disabled:bg-gray-300"
              >
                {current ? "In progress" : "Start"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}