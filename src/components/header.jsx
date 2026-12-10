import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  FaBars,
  FaBell,
  FaSearch,
  FaCheck,
  FaTimes,
  FaFileInvoiceDollar,
  FaCheckCircle,
  FaPaperPlane,
  FaRegFileAlt,
  FaExternalLinkAlt,
  FaTasks,
  FaHourglassHalf,
  FaUndo,
} from "react-icons/fa";

import { supabase, notificationAPI } from "../lib/supabaseClient";
import { getAllMenuItems } from "../components/sidebar"; 
import { filterMenuByRole } from "../Maintenance/role_permission";

// ─── HELPERS ─────────────────────────────────────────────────────────────────
const timeAgo = (date) => {
  const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} mins ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  return `${Math.floor(s / 86400)} day(s) ago`;
};

const peso = (n) =>
  "₱" +
  Number(n || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// Handles both date-only (YYYY-MM-DD) and full ISO timestamps
const fmtDate = (d) =>
  d
    ? new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

const fmtPeriod = (p) => {
  if (!p) return "—";
  const m = /^(\d{4})-(\d{2})$/.exec(p);
  if (!m) return p;
  return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
  });
};

const daysLeft = (d) => {
  if (!d) return null;
  const due = new Date(d.slice(0, 10) + "T00:00:00");
  const now = new Date(new Date().toDateString());
  return Math.round((due - now) / 86400000);
};

// Plain monochrome: icon per notification type only
const typeIcons = {
  billing_pending_approval: FaFileInvoiceDollar,
  billing_submitted: FaPaperPlane,
  billing_approved: FaCheckCircle,
  billing_draft: FaRegFileAlt,
  task_assigned: FaTasks,
  task_for_review: FaHourglassHalf,
  task_approved: FaCheckCircle,
  task_returned: FaUndo,
};
const getIcon = (type) => typeIcons[type] || FaBell;

const typeTones = {
  billing_pending_approval: "bg-amber-50 text-amber-600",
  billing_submitted: "bg-sky-50 text-sky-600",
  billing_approved: "bg-[#f1f6e7] text-[#4d7c0f]",
  billing_draft: "bg-slate-100 text-slate-500",
  task_assigned: "bg-sky-50 text-sky-600",
  task_for_review: "bg-amber-50 text-amber-600",
  task_approved: "bg-[#f1f6e7] text-[#4d7c0f]",
  task_returned: "bg-red-50 text-red-600",
};
const getTone = (type) => typeTones[type] || "bg-slate-100 text-slate-600";

const pill = {
  light: "bg-white text-gray-600 border border-gray-300",
  mid: "bg-gray-200 text-gray-800 border border-gray-200",
  dark: "bg-gray-700 text-white border border-gray-700",
  black: "bg-black text-white border border-black",
};

const billingStatus = {
  draft: { label: "Draft", cls: pill.light },
  pending_approval: { label: "Pending Approval", cls: pill.mid },
  approved: { label: "Approved", cls: pill.black },
  unpaid: { label: "Unpaid", cls: pill.dark },
};

const taskStatus = {
  pending: { label: "Pending", cls: "bg-slate-100 text-slate-600 border border-slate-200" },
  in_progress: { label: "In Progress", cls: "bg-sky-50 text-sky-700 border border-sky-200" },
  for_review: { label: "For Review", cls: "bg-amber-50 text-amber-700 border border-amber-200" },
  done: { label: "Done", cls: "bg-[#f1f6e7] text-[#4d7c0f] border border-[#d9e8bd]" },
};

const taskPriority = {
  low: { label: "Low priority", cls: "bg-slate-100 text-slate-500 border border-slate-200" },
  normal: { label: "Normal priority", cls: "bg-white text-slate-600 border border-slate-300" },
  high: { label: "High priority", cls: "bg-red-50 text-red-600 border border-red-200" },
};

const taskTypeLabels = {
  create_billing: "Create Billing",
  record_payment: "Record Payment",
  undeposited_funds: "Undeposited Funds",
  other: "Other",
};

const isTaskNotif = (n) => String(n?.type || "").startsWith("task");
const isBillingNotif = (n) => String(n?.type || "").startsWith("billing");

// Older task notifications were saved without a reference_id.
// Recover the task title from the message text so we can still look it up.
const titleFromMessage = (n) => {
  const m = String(n?.message || "");
  const patterns = [
    /assigned you: (.+) \(due /,
    /approved your task: (.+)$/,
    /finished "(.+)" and is waiting/,
    /returned "(.+)": /,
  ];
  for (const re of patterns) {
    const hit = re.exec(m);
    if (hit) return hit[1];
  }
  return null;
};

const Pill = ({ meta }) => (
  <span className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-full whitespace-nowrap ${meta.cls}`}>
    {meta.label}
  </span>
);

// Simple label / value row used in both modals
const Row = ({ label, children }) => (
  <div className="grid grid-cols-3 gap-4 py-2.5 border-b border-gray-100 last:border-0">
    <dt className="text-xs text-gray-400">{label}</dt>
    <dd className="col-span-2 text-sm text-gray-800">{children}</dd>
  </div>
);

const Avatar = ({ user, size = "w-8 h-8", text = "text-xs" }) => {
  const name = user?.full_name || user?.fullName || "U";
  return user?.image_url ? (
    <img src={user.image_url} alt={name} className={`object-cover rounded-full ${size}`} />
  ) : (
    <div className={`flex items-center justify-center font-semibold text-white bg-black rounded-full ${size} ${text}`}>
      {name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
    </div>
  );
};

// ─── COMPONENT ───────────────────────────────────────────────────────────────

const Header = ({ toggleSidebar, sidebarOpen, user, onLogout, onNotificationClick, onNavigate }) => {
  const [showNotif, setShowNotif] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [ringing, setRinging] = useState(false);
  const [toast, setToast] = useState(null);
    const [photos, setPhotos] = useState({});

  useEffect(() => {
    supabase
      .from("users")
      .select("id, image_url")
      .then(({ data, error }) => {
        if (error) return console.error("load photos:", error);
        setPhotos(Object.fromEntries((data || []).map((u) => [String(u.id), u.image_url])));
      });
  }, []);

  // Detail modal
  const [detailNotif, setDetailNotif] = useState(null);
  // { kind: "billing", bill, items, creator } | { kind: "task", task }
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const toastTimer = useRef(null);
  const ringTimer = useRef(null);
  // Global menu search
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const searchRef = useRef(null);
  const searchBoxRef = useRef(null);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !user?.role) return [];
    const out = [];
    filterMenuByRole(getAllMenuItems(), user.role).forEach((item) => {
      if (item.path === "login") return;
      if (item.submenu) {
        item.submenu.forEach((s) => {
          const hit = [s.label, s.group, item.label].some((x) => (x || "").toLowerCase().includes(q));
          if (hit) out.push({ path: s.path, label: s.label, parent: item.label, icon: s.icon });
        });
      } else if (item.label.toLowerCase().includes(q)) {
        out.push({ path: item.path, label: item.label, parent: item.category || "Menu", icon: item.icon });
      }
    });
    return out.slice(0, 8);
  }, [query, user?.role]);

  const goTo = (path) => {
    onNavigate?.(path);
    setQuery("");
    setSearchOpen(false);
    searchRef.current?.blur();
  };

  const onSearchKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, searchResults.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && searchResults[activeIdx]) {
      goTo(searchResults[activeIdx].path);
    } else if (e.key === "Escape") {
      setQuery("");
      setSearchOpen(false);
      e.currentTarget.blur();
    }
  };

  // Ctrl/Cmd + K
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const displayName = user?.full_name || user?.fullName || "User";
    const unreadCount = notifications.filter((n) => !n.read).length;

  const [notifTab, setNotifTab] = useState("all");
  const shown = notifTab === "unread" ? notifications.filter((n) => !n.read) : notifications;
  const isToday = (n) => new Date(n.created_at).toDateString() === new Date().toDateString();
  const groups = [
    { label: "Today", items: shown.filter(isToday) },
    { label: "Earlier", items: shown.filter((n) => !isToday(n)) },
  ].filter((g) => g.items.length);

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return;
    const { data } = await notificationAPI.getByUser(user.id);
    if (data) setNotifications(data);
  }, [user?.id]);

  // Initial load + realtime
  useEffect(() => {
    if (!user?.id) return;
    loadNotifications();

    const channel = supabase
      .channel(`notif-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const n = payload.new;
          setNotifications((prev) => [n, ...prev]);

          // Bell ring
          setRinging(true);
          clearTimeout(ringTimer.current);
          ringTimer.current = setTimeout(() => setRinging(false), 1500);

          // Toast popup
          setToast(n);
          clearTimeout(toastTimer.current);
          toastTimer.current = setTimeout(() => setToast(null), 5000);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      clearTimeout(toastTimer.current);
      clearTimeout(ringTimer.current);
    };
  }, [user?.id, loadNotifications]);

  // Click outside
  useEffect(() => {
    const handler = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotif(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setShowProfile(false);
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) setSearchOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Escape closes the modal
  useEffect(() => {
    if (!detailNotif) return;
    const onKey = (e) => e.key === "Escape" && closeDetail();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [detailNotif]);

  const loadTaskDetail = async (n) => {
    let task = null;

    if (n.reference_id) {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("id", n.reference_id)
        .maybeSingle();
      if (error) throw error;
      task = data;
    } else {
      // Fallback for old notifications: match by title among my tasks
      const title = titleFromMessage(n);
      if (title && user?.id) {
        const { data, error } = await supabase
          .from("tasks")
          .select("*")
          .eq("title", title)
          .or(`assigned_to_id.eq."${user.id}",assigned_by_id.eq."${user.id}"`)
          .order("created_at", { ascending: false })
          .limit(1);
        if (error) throw error;
        task = data?.[0] || null;
      }
    }

    if (!task) throw new Error("not found");
    setDetail({ kind: "task", task });
  };

  const loadBillingDetail = async (n) => {
    const { data: bill, error } = await supabase
      .from("billing_statements")
      .select("*")
      .eq("id", n.reference_id)
      .single();
    if (error) throw error;

    const { data: items } = await supabase
      .from("billing_items")
      .select("*")
      .eq("billing_id", bill.id);

    let creator = null;
    if (bill.created_by) {
      const { data: u } = await supabase
        .from("users")
        .select("full_name, role")
        .eq("id", bill.created_by)
        .single();
      creator = u || null;
    }

    setDetail({ kind: "billing", bill, items: items || [], creator });
  };

  const loadDetail = async (n) => {
    setDetail(null);
    setDetailError("");

    const task = isTaskNotif(n);
    const billing = isBillingNotif(n) && n.reference_id;
    if (!task && !billing) return;

    setDetailLoading(true);
    try {
      if (task) await loadTaskDetail(n);
      else await loadBillingDetail(n);
    } catch (err) {
      setDetailError(
        task
          ? "Unable to load the task details. It may have been deleted."
          : "Unable to load the details. The billing may have been deleted."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const openDetail = async (n) => {
    if (!n.read) {
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      notificationAPI.markAsRead(n.id);
    }
    setShowNotif(false);
    setToast(null);
    setDetailNotif(n);
    loadDetail(n);
  };

  const closeDetail = () => {
    setDetailNotif(null);
    setDetail(null);
    setDetailError("");
  };

  const goToPage = () => {
    const n = detailNotif;
    closeDetail();
    onNotificationClick?.(n);
  };

  const markAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await notificationAPI.markAllAsRead(user.id);
  };

  // Billing totals
  const isBilling = detail?.kind === "billing";
  const subtotal = isBilling ? detail.items.reduce((s, i) => s + (parseFloat(i.amount) || 0), 0) : 0;
  const dp = isBilling ? parseFloat(detail.bill.down_payment) || 0 : 0;
  const wht = isBilling ? parseFloat(detail.bill.withholding_tax) || 0 : 0;
  const totalDue = subtotal - dp - wht;

  // ── Task detail body ──
  const renderTask = (t) => {
    const d = daysLeft(t.due_date);
    const overdue = t.status !== "done" && d !== null && d < 0;
    const showProof = (t.status === "for_review" || t.status === "done") && t.completed_at;
    const isImg = /\.(png|jpe?g|gif|webp)$/i.test(t.completed_attachment_name || t.completed_attachment_url || "");
    const typeLabel = t.task_type && t.task_type !== "other" ? taskTypeLabels[t.task_type] : null;

    return (
      <div className="space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-black">{t.title}</h3>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <Pill meta={taskStatus[t.status] || taskStatus.pending} />
            <Pill meta={taskPriority[t.priority] || taskPriority.normal} />
            {typeLabel && (
              <span className="px-2 py-0.5 text-[11px] font-semibold text-gray-700 bg-gray-100 border border-gray-200 rounded">
                {typeLabel}
              </span>
            )}
          </div>
        </div>

        {t.review_note && t.status === "in_progress" && (
          <div className="px-3 py-2 text-sm text-gray-800 border-l-4 border-black rounded-md bg-gray-50">
            <p className="text-[11px] font-semibold text-black uppercase">Returned — needs fixes</p>
            {t.review_note}
          </div>
        )}

              <div
          className={`flex items-center justify-between px-4 py-3 border rounded-xl ${
            overdue ? "bg-red-50 border-red-200" : "bg-[#f1f6e7] border-[#d9e8bd]"
          }`}
        >
          <div>
            <p className="text-[11px] font-semibold tracking-wide uppercase text-slate-500">Due date</p>
            <p className="text-base font-semibold text-slate-900">{fmtDate(t.due_date)}</p>
            <p className="text-[11px] text-slate-500">Started {fmtDate(t.start_date)}</p>
          </div>
          {t.status !== "done" && d !== null && (
            <span
              className={`px-3 py-1 text-xs font-bold bg-white rounded-full ${
                overdue ? "text-red-600" : "text-[#4d7c0f]"
              }`}
            >
              {d < 0 ? `${Math.abs(d)}d overdue` : d === 0 ? "Due today" : `${d}d left`}
            </span>
          )}
        </div>

        {t.target_client_name && (
          <div>
            <p className="mb-1 text-[11px] font-semibold tracking-wide uppercase text-slate-400">Client</p>
            <p className="text-sm font-semibold text-slate-900">{t.target_client_name}</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
                 {[
            ["Assigned by", t.assigned_by, t.assigned_by_id],
            ["Assigned to", t.assigned_to, t.assigned_to_id],
          ].map(([label, name, id]) => (
            <div key={label} className="p-3 border border-slate-200 rounded-xl">
              <p className="mb-2 text-[11px] font-semibold tracking-wide uppercase text-slate-400">{label}</p>
              <div className="flex items-center gap-2">
                                <Avatar user={{ full_name: name || "—", image_url: photos[id] }} size="w-7 h-7" text="text-[10px]" />
                <span className="text-sm font-medium truncate text-slate-800">{name || "—"}</span>
              </div>
            </div>
          ))}
        </div>

        {t.description && (
          <div>
            <p className="mb-1 text-[11px] font-semibold tracking-wide uppercase text-slate-400">Instructions</p>
            <p className="p-3 text-sm whitespace-pre-wrap rounded-xl bg-slate-50 text-slate-700">{t.description}</p>
          </div>
        )}

        {showProof && (
          <div className="p-4 border border-gray-200 rounded-lg">
            <p className="mb-1 text-xs font-semibold text-black">Proof of work</p>
            <dl>
              <Row label="Completed">
                {fmtDate(t.completed_at)}
                {t.completed_ref_id && (
                  <span className="ml-2 font-mono text-[11px] text-gray-500">Ref #{t.completed_ref_id}</span>
                )}
              </Row>
              {t.completed_remarks && (
                <Row label="Remarks">
                  <p className="whitespace-pre-wrap">{t.completed_remarks}</p>
                </Row>
              )}
              {t.completed_attachment_url && (
                <Row label="Attachment">
                  {isImg && (
                    <a href={t.completed_attachment_url} target="_blank" rel="noreferrer">
                      <img
                        src={t.completed_attachment_url}
                        alt={t.completed_attachment_name || "attachment"}
                        className="object-contain mb-2 border border-gray-200 rounded-md max-h-56"
                      />
                    </a>
                  )}
                  <a
                    href={t.completed_attachment_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-black hover:underline"
                  >
                    📎 {t.completed_attachment_name || "View attachment"}
                  </a>
                </Row>
              )}
            </dl>
          </div>
        )}
      </div>
    );
  };

  // ── Billing detail body ──
  const renderBilling = ({ bill, items, creator }) => (
    <div className="space-y-5">
      <dl>
        <Row label="SOA Number">
          <span className="font-mono font-semibold">{bill.soa_number}</span>
        </Row>
        <Row label="Status">
          <Pill meta={billingStatus[bill.status] || billingStatus.draft} />
        </Row>
        <Row label="Bill To">
          <p className="font-medium">{bill.bill_to}</p>
          {bill.address && <p className="text-xs text-gray-500">{bill.address}</p>}
        </Row>
        <Row label="SOA Date">{fmtDate(bill.soa_date)}</Row>
        <Row label="Due Date">{fmtDate(bill.due_date)}</Row>
        <Row label="Created by">
          {creator?.full_name || "—"}
          {creator?.role && <span className="ml-2 text-[11px] text-gray-400">{creator.role}</span>}
        </Row>
        <Row label="Approved by">
          {bill.approved_by || "—"}
          {bill.approved_at && (
            <span className="ml-2 text-[11px] text-gray-400">{fmtDate(bill.approved_at)}</span>
          )}
        </Row>
      </dl>

      <div>
        <p className="mb-2 text-xs font-semibold text-gray-500">Billing Items ({items.length})</p>
        <div className="overflow-hidden border border-gray-200 rounded-lg">
          <table className="w-full text-xs">
            <thead className="text-gray-500 bg-gray-50">
              <tr>
                <th className="px-3 py-2 font-medium text-left">Code</th>
                <th className="px-3 py-2 font-medium text-left">Description</th>
                <th className="px-3 py-2 font-medium text-left">Period</th>
                <th className="px-3 py-2 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-gray-400">
                    No items
                  </td>
                </tr>
              ) : (
                items.map((it, i) => (
                  <tr key={it.id || i} className="border-t border-gray-100">
                    <td className="px-3 py-2 font-mono text-gray-500">{it.account_code || "—"}</td>
                    <td className="px-3 py-2 text-gray-700">
                      {it.description}
                      {it.agency && <span className="block text-[10px] text-gray-400">{it.agency}</span>}
                    </td>
                    <td className="px-3 py-2 text-gray-500">{fmtPeriod(it.period_covered)}</td>
                    <td className="px-3 py-2 font-mono text-right text-gray-700">{peso(it.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ml-auto space-y-1.5 text-sm w-full max-w-xs">
        <div className="flex justify-between">
          <span className="text-gray-500">Subtotal</span>
          <span className="font-mono text-gray-800">{peso(subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Less: Down Payment</span>
          <span className="font-mono text-gray-800">{peso(dp)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Less: Withholding Tax</span>
          <span className="font-mono text-gray-800">{peso(wht)}</span>
        </div>
        <div className="flex justify-between pt-2 border-t border-gray-200">
          <span className="font-semibold text-black">Total Amount Due</span>
          <span className="font-mono text-base font-bold text-black">{peso(totalDue)}</span>
        </div>
      </div>
    </div>
  );

  const DetailIcon = detailNotif ? getIcon(detailNotif.type) : FaBell;

  return (
    <>
      <style>{`
        @keyframes bellRing {
          0%, 100% { transform: rotate(0); }
          15% { transform: rotate(18deg); }
          30% { transform: rotate(-16deg); }
          45% { transform: rotate(12deg); }
          60% { transform: rotate(-8deg); }
          75% { transform: rotate(4deg); }
        }
        @keyframes badgePop {
          0% { transform: scale(0); }
          60% { transform: scale(1.35); }
          100% { transform: scale(1); }
        }
        @keyframes pingDot {
          0% { transform: scale(1); opacity: .7; }
          100% { transform: scale(2.2); opacity: 0; }
        }
        @keyframes dropIn {
          from { opacity: 0; transform: translateY(-8px) scale(.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes toastIn {
          from { opacity: 0; transform: translateX(40px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes modalIn {
          from { opacity: 0; transform: translateY(16px) scale(.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes itemIn {
          from { opacity: 0; transform: translateX(-8px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes shrinkBar { from { width: 100%; } to { width: 0%; } }
        .anim-bell { animation: bellRing 1.2s ease-in-out; transform-origin: top center; }
        .anim-badge { animation: badgePop .35s ease-out; }
        .anim-ping { animation: pingDot 1.4s ease-out infinite; }
        .anim-drop { animation: dropIn .18s ease-out; transform-origin: top right; }
        .anim-toast { animation: toastIn .3s ease-out; }
        .anim-fade { animation: fadeIn .2s ease-out; }
        .anim-modal { animation: modalIn .25s ease-out; }
        .anim-item { animation: itemIn .25s ease-out both; }
        .anim-bar { animation: shrinkBar 5s linear forwards; }
  // AFTER
      `}</style>

      <header className="fixed top-0 left-0 right-0 z-30 flex items-center h-16 pr-6 text-gray-700 bg-white border-b border-gray-200">
        {/* Brand zone: kasing-lapad ng sidebar */}
        <div
          className={`flex items-center h-full shrink-0 border-r border-gray-200 transition-[width] duration-300 ${
            sidebarOpen ? "w-72 px-5 gap-2.5" : "w-20 justify-center"
          }`}
        >
          <img src="/DATS_LOGO.png" alt="DATS" className="object-contain w-8 h-8" />
          {sidebarOpen && <h1 className="text-base font-semibold text-black">DATS</h1>}
        </div>

        <button
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
          className="p-2 mx-4 text-lg text-gray-400 transition-colors duration-150 rounded-lg hover:bg-gray-100 hover:text-black"
        >
          <FaBars />
        </button>

        {/* Global menu search */}
        <div className="items-center flex-1 hidden max-w-md md:flex">
          <div className="relative w-full" ref={searchBoxRef}>
            <FaSearch className="absolute text-xs text-gray-400 -translate-y-1/2 pointer-events-none left-3 top-1/2" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={onSearchKey}
              placeholder="Search pages... (Ctrl K)"
              className="w-full py-2 pr-4 text-sm text-gray-700 placeholder-gray-400 transition-colors border border-gray-200 rounded-lg pl-9 bg-gray-50 focus:outline-none focus:border-black focus:bg-white"
            />

            {searchOpen && query.trim() && (
              <div className="absolute left-0 right-0 mt-2 overflow-hidden bg-white border border-gray-200 shadow-xl rounded-xl anim-drop">
                {searchResults.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-center text-gray-400">No pages match "{query}"</p>
                ) : (
                  searchResults.map((r, i) => (
                    <button
                      key={r.path}
                      onMouseEnter={() => setActiveIdx(i)}
                      onClick={() => goTo(r.path)}
                      className={`flex items-center w-full gap-3 px-4 py-2.5 text-left ${
                        i === activeIdx ? "bg-gray-100" : ""
                      }`}
                    >
                      <span className="text-xs text-gray-400 shrink-0">{r.icon}</span>
                      <span className="flex-1 text-sm text-black">{r.label}</span>
                      <span className="text-[11px] text-gray-400">{r.parent}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 ml-auto">
                   {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => {
                setShowNotif((v) => !v);
                setShowProfile(false);
              }}
              aria-label="Notifications"
              className={`relative p-2.5 rounded-full transition-colors ${
                showNotif ? "bg-[#f1f6e7]" : "hover:bg-gray-100"
              }`}
            >
              <FaBell
                className={`text-base ${showNotif || unreadCount ? "text-[#4d7c0f]" : "text-gray-400"} ${
                  ringing ? "anim-bell" : ""
                }`}
              />
              {unreadCount > 0 && (
                <span
                  key={unreadCount}
                  className="absolute top-0.5 right-0.5 flex items-center justify-center min-w-[17px] h-[17px] px-1 text-[10px] font-bold text-white bg-red-600 border-2 border-white rounded-full anim-badge"
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {showNotif && (
              <div className="absolute right-0 mt-3 w-[400px] max-w-[calc(100vw-2rem)] overflow-hidden bg-white border border-slate-200 shadow-2xl rounded-2xl anim-drop">
                <div className="px-4 pt-4 pb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-[#14240a]">Notifications</h3>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllAsRead}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4d7c0f] hover:underline"
                      >
                        <FaCheck size={10} /> Mark all as read
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5 mt-3">
                    {[
                      { k: "all", label: "All", count: notifications.length },
                      { k: "unread", label: "Unread", count: unreadCount },
                    ].map((t) => (
                      <button
                        key={t.k}
                        onClick={() => setNotifTab(t.k)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-full transition ${
                          notifTab === t.k
                            ? "bg-[#14240a] text-white"
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                        }`}
                      >
                        {t.label} <span className="opacity-60">{t.count}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-y-auto max-h-[420px]">
                  {groups.length === 0 ? (
                    <div className="px-4 text-center py-14">
                      <span className="flex items-center justify-center w-12 h-12 mx-auto mb-3 rounded-full bg-[#f1f6e7]">
                        <FaBell className="text-[#4d7c0f]" />
                      </span>
                      <p className="text-sm font-semibold text-slate-700">You're all caught up</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {notifTab === "unread" ? "No unread notifications." : "No notifications yet."}
                      </p>
                    </div>
                  ) : (
                    groups.map((g) => (
                      <div key={g.label}>
                        <p className="sticky top-0 z-10 px-4 py-1.5 text-[10px] font-semibold tracking-wider uppercase text-slate-400 bg-slate-50/95">
                          {g.label}
                        </p>
                        {g.items.map((n) => {
                          const Icon = getIcon(n.type);
                          return (
                            <button
                              key={n.id}
                              onClick={() => openDetail(n)}
                              className={`flex items-start w-full gap-3 px-4 py-3 text-left transition-colors border-b border-slate-100 ${
                                n.read ? "hover:bg-slate-50" : "bg-[#f8fbf2] hover:bg-[#f1f6e7]"
                              }`}
                            >
                              <span className={`flex items-center justify-center w-10 h-10 rounded-xl shrink-0 ${getTone(n.type)}`}>
                                <Icon size={15} />
                              </span>
                              <span className="flex-1 min-w-0">
                                <span className={`block text-sm ${n.read ? "text-slate-600" : "font-semibold text-slate-900"}`}>
                                  {n.title}
                                </span>
                                {n.message && (
                                  <span className="text-xs text-slate-500 line-clamp-2">{n.message}</span>
                                )}
                                <span
                                  className={`block mt-1 text-[11px] ${
                                    n.read ? "text-slate-400" : "font-semibold text-[#4d7c0f]"
                                  }`}
                                >
                                  {timeAgo(n.created_at)}
                                </span>
                              </span>
                              {!n.read && <span className="w-2 h-2 mt-1.5 rounded-full bg-[#4d7c0f] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile */}
          <div className="relative" ref={profileRef}>
            <button
              onClick={() => {
                setShowProfile((v) => !v);
                setShowNotif(false);
              }}
              className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-gray-100 transition-colors duration-150"
            >
              <Avatar user={user} />
              <div className="hidden text-left md:block">
                <p className="text-sm font-medium leading-tight text-black">{displayName}</p>
                <p className="text-[11px] leading-tight text-gray-400">{user?.role}</p>
              </div>
            </button>

            {showProfile && (
              <div className="absolute right-0 w-56 mt-2 bg-white border border-gray-200 shadow-lg rounded-xl anim-drop">
                <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200">
                  <Avatar user={user} size="w-10 h-10" text="text-sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-black truncate">{displayName}</p>
                    <p className="text-xs text-gray-400 truncate">{user?.email}</p>
                    <p className="text-[11px] font-medium text-gray-600">{user?.role}</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowProfile(false);
                    onLogout?.();
                  }}
                  className="w-full px-4 py-2.5 text-sm text-left text-gray-600 hover:bg-gray-100 rounded-b-xl"
                >
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ───────── Toast popup (new notification) ───────── */}
      {toast && (
        <div className="fixed z-50 top-20 right-6 anim-toast">
          <button
            onClick={() => openDetail(toast)}
            className="relative block overflow-hidden text-left bg-white border border-gray-200 shadow-2xl w-80 rounded-xl"
          >
            <div className="flex items-start gap-3 p-3.5">
              {(() => {
                const Icon = getIcon(toast.type);
                return (
                  <span className="flex items-center justify-center text-gray-700 bg-gray-100 rounded-full w-9 h-9 shrink-0">
                    <Icon size={14} />
                  </span>
                );
              })()}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-black">{toast.title}</p>
                {toast.message && <p className="text-xs text-gray-500 line-clamp-2">{toast.message}</p>}
                <p className="mt-1 text-[11px] font-medium text-gray-700">Click to view details</p>
              </div>
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  setToast(null);
                }}
                className="p-1 text-gray-300 hover:text-black"
              >
                <FaTimes size={11} />
              </span>
            </div>
            <div className="h-0.5 bg-black anim-bar" key={toast.id} />
          </button>
        </div>
      )}

      {/* ───────── Detail modal (billing + task) ───────── */}
      {detailNotif && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 anim-fade"
          onClick={(e) => e.target === e.currentTarget && closeDetail()}
        >
          <div className="w-full max-w-xl bg-white shadow-2xl rounded-xl max-h-[90vh] flex flex-col overflow-hidden anim-modal">
            {/* Top */}
            <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-gray-200">
              <div className="flex items-start gap-3">
                              <span className={`flex items-center justify-center w-10 h-10 rounded-xl shrink-0 ${getTone(detailNotif.type)}`}>
                  <DetailIcon size={15} />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-black">{detailNotif.title}</h2>
                  <p className="text-xs text-gray-500">{detailNotif.message}</p>
                  <p className="mt-0.5 text-[11px] text-gray-400">{timeAgo(detailNotif.created_at)}</p>
                </div>
              </div>
              <button onClick={closeDetail} className="p-1.5 text-gray-400 rounded-lg hover:bg-gray-100 hover:text-black">
                <FaTimes size={14} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 px-6 py-5 overflow-y-auto">
              {detailLoading && (
                <div className="flex items-center justify-center py-12">
                  <div className="w-6 h-6 border-2 border-black rounded-full border-t-transparent animate-spin" />
                </div>
              )}

              {!detailLoading && detailError && (
                <p className="py-10 text-sm text-center text-gray-400">{detailError}</p>
              )}

              {!detailLoading && !detailError && !detail && (
                <p className="py-10 text-sm text-center text-gray-400">
                  No additional details for this notification.
                </p>
              )}

              {!detailLoading && detail?.kind === "task" && renderTask(detail.task)}
              {!detailLoading && detail?.kind === "billing" && renderBilling(detail)}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2 px-6 py-3 border-t border-gray-200">
              <button
                onClick={closeDetail}
                className="h-9 px-4 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-100"
              >
                Close
              </button>
              <button
                onClick={goToPage}
                className="inline-flex items-center gap-2 h-9 px-4 text-sm font-semibold text-white bg-[#14240a] rounded-lg hover:bg-[#2a4a0c]"              >
                <FaExternalLinkAlt size={11} /> {isTaskNotif(detailNotif) ? "Open task page" : "Open page"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Header;