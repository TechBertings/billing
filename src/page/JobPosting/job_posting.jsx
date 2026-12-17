import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  createContext,
  useContext,
} from "react";
import {
  FaPlus,
  FaTimes,
  FaSearch,
  FaEdit,
  FaTrash,
  FaTasks,
  FaCheckCircle,
  FaClock,
  FaExclamationTriangle,
  FaExternalLinkAlt,
  FaCheck,
  FaUndo,
  FaHourglassHalf,
  FaEye,
  FaChevronLeft,
  FaChevronRight,
  FaRegCalendarAlt,
  FaInbox,
  FaPaperclip,
} from "react-icons/fa";
import Swal from "sweetalert2";
import { supabase, userAPI, notificationAPI } from "../../lib/supabaseClient";
import { setActiveTask } from "../../lib/task_completion";
import { useApprovalPermission } from "../../hooks/approval_permission";
import TaskRecord from "./task_record";

// ─── CONFIG ──────────────────────────────────────────────────────────────────
// Same palette as Dashboard
const INK = "#14240a";
const PRIMARY = "#4d7c0f";
const TINT = "#f1f6e7";
const RED = "#dc2626";
const ACCENT = INK;
const HATCH_GREEN =
  "repeating-linear-gradient(135deg, #4d7c0f 0, #4d7c0f 3px, #5f9014 3px, #5f9014 6px)";

const TASK_TYPES = [
  { value: "create_billing", label: "Create Billing", page: "CreateBilling" },
  { value: "record_payment", label: "Record Payment", page: "RecordPayment" },
  {
    value: "undeposited_funds",
    label: "Undeposited Funds",
    page: "UndepositedFunds",
  },
  { value: "other", label: "Other", page: null },
];

const DEPARTMENTS = [
  { value: "accounts", label: "Accounts" },
  { value: "finance", label: "Finance" },
  { value: "administration", label: "Administration" },
];
const FINANCE_TYPES = ["create_billing", "undeposited_funds", "record_payment"];

const jobLabel = (t) =>
  t.job_type ||
  (t.task_type !== "other"
    ? TASK_TYPES.find((x) => x.value === t.task_type)?.label
    : "") ||
  "";

const PRIORITIES = [
  {
    value: "low",
    label: "Low",
    cls: "bg-slate-100 text-slate-500 border border-slate-200",
  },
  {
    value: "normal",
    label: "Normal",
    cls: "bg-white text-slate-700 border border-slate-300",
  },
  {
    value: "high",
    label: "High",
    cls: "bg-[#14240a] text-white border border-[#14240a]",
  },
];

const STATUSES = [
  {
    value: "pending",
    label: "Pending",
    cls: "bg-slate-100 text-slate-600 border border-slate-200",
  },
  {
    value: "in_progress",
    label: "In Progress",
    cls: "bg-sky-50 text-sky-700 border border-sky-200",
  },
  {
    value: "for_review",
    label: "For Review",
    cls: "bg-amber-50 text-amber-700 border border-amber-200",
  },
  {
    value: "done",
    label: "Done",
    cls: "bg-[#f1f6e7] text-[#4d7c0f] border border-[#d9e8bd]",
  },
];

const CARD =
  "bg-white border border-slate-200/70 rounded-2xl shadow-[0_1px_2px_rgba(16,24,40,0.04),0_4px_16px_-6px_rgba(16,24,40,0.06)]";

const inputCls =
  "w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#4d7c0f] focus:ring-2 focus:ring-[#f1f6e7] bg-white transition";
const labelCls =
  "block text-[11px] font-semibold tracking-wide text-slate-500 uppercase mb-1.5";
const filterCls =
  "h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#4d7c0f] focus:ring-2 focus:ring-[#f1f6e7] transition";
// Shared button styles so all buttons share the same height and look
const btnBase =
  "inline-flex items-center justify-center gap-1.5 h-8 px-3 text-[11px] font-semibold rounded-lg whitespace-nowrap transition disabled:opacity-40 disabled:cursor-not-allowed";
const btnPrimary = `${btnBase} text-white bg-[#14240a] hover:bg-[#2a4a0c] shadow-sm`;
const btnOutline = `${btnBase} text-slate-800 bg-white border border-slate-300 hover:bg-slate-50`;
const iconBtn =
  "inline-flex items-center justify-center w-8 h-8 text-slate-400 rounded-lg hover:text-[#4d7c0f] hover:bg-[#f1f6e7] transition";

const todayStr = () => new Date().toISOString().split("T")[0];

const fmtDate = (d) =>
  d
    ? new Date(
        (d.length > 10 ? d.slice(0, 10) : d) + "T00:00:00",
      ).toLocaleDateString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";
const CLIENT_PAGE = 20;
const CLIENT_COLS =
  "client_id, business_name, trade_name, first_name, middle_name, last_name, tagged_user_ids";

// Highlights the part of the text that matches the search
const Highlight = ({ text, term }) => {
  const t = (term || "").trim();
  if (!t) return <>{text}</>;
  const i = text.toLowerCase().indexOf(t.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="px-0 bg-[#f1f6e7] text-[#14240a] font-semibold rounded-sm">
        {text.slice(i, i + t.length)}
      </mark>
      {text.slice(i + t.length)}
    </>
  );
};
const clientLabel = (c) =>
  c.business_name ||
  [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(" ") ||
  c.client_id;

const initials = (name) =>
  String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";

const NEEDS_CLIENT = ["create_billing", "record_payment"];
// Auto-completed via page event: manual Mark Done / status changes are not allowed
const AUTO_COMPLETE = ["create_billing", "record_payment", "undeposited_funds"];

const daysLeft = (d) => {
  if (!d) return null;
  const due = new Date(d + "T00:00:00");
  const now = new Date(new Date().toDateString());
  return Math.round((due - now) / 86400000);
};

// completed_at (UTC ISO) → local YYYY-MM-DD, so the comparison with due_date is correct (PH time)
const localDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("en-CA") : null;

// Bypass Supabase's 1000-row default limit: fetches in chunks using .range()
// Make sure the query has a deterministic .order() (including a unique column).
const fetchAll = async (buildQuery, pageSize = 1000) => {
  let all = [];
  let from = 0;
  while (true) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) return { data: null, error };
    all = all.concat(data || []);
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }
  return { data: all, error: null };
};

const emptyForm = {
  id: null,
  title: "",
  department: "accounts",
  job_type: "",
  task_type: "other",
  description: "",
  assigned_to: "",
  start_date: todayStr(),
  due_date: "",
  priority: "normal",
  target_client_name: "",
};

const STORAGE_KEYS = [
  "currentUser",
  "user",
  "loggedInUser",
  "authUser",
  "dats_user",
  "session",
  "auth",
];

const readStoredUser = () => {
  if (typeof window === "undefined") return null;
  for (const store of [window.localStorage, window.sessionStorage]) {
    for (const key of STORAGE_KEYS) {
      try {
        const raw = store.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const u = parsed?.user || parsed;
        if (u && (u.id || u.username || u.full_name || u.fullName)) return u;
      } catch {
        /* ignore bad JSON */
      }
    }
  }
  return null;
};

// ─── SKELETON (shimmer) ──────────────────────────────────────────────────────
const SHIMMER_CSS = `
  @keyframes jpShimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  .jp-shimmer {
    background: #e9edf1;
    background-image: linear-gradient(90deg, #e9edf1 0px, #f6f8fa 80px, #e9edf1 160px);
    background-size: 800px 100%;
    background-repeat: no-repeat;
    animation: jpShimmer 1.4s linear infinite;
  }
`;

const Sk = ({ className = "", style }) => (
  <div className={`jp-shimmer rounded-md ${className}`} style={style} />
);

const StatSkeleton = () => (
  <div className={`p-4 ${CARD}`}>
    <div className="flex items-center gap-2">
      <Sk className="w-7 h-7 !rounded-lg" />
      <Sk className="w-16 h-3" />
    </div>
    <Sk className="w-12 mt-3 h-7" />
  </div>
);

const TaskRowSkeleton = () => (
  <tr className="border-t border-gray-100">
    <td className="px-5 py-4">
      <Sk className="h-3.5 w-48" />
      <Sk className="w-24 h-3 mt-2" />
      <Sk className="w-40 h-3 mt-2" />
    </td>
    <td className="px-4 py-4">
      <div className="flex items-center gap-2">
        <Sk className="w-7 h-7 !rounded-full" />
        <Sk className="w-24 h-3" />
      </div>
    </td>
    <td className="px-4 py-4">
      <Sk className="w-20 h-3" />
    </td>
    <td className="px-4 py-4">
      <Sk className="w-20 h-3" />
      <Sk className="h-2.5 w-14 mt-2" />
    </td>
    <td className="px-4 py-4">
      <Sk className="h-5 w-16 !rounded-full" />
    </td>
    <td className="px-4 py-4">
      <Sk className="h-5 w-20 !rounded-full" />
    </td>
    <td className="px-4 py-4">
      <div className="flex justify-end gap-1.5">
        <Sk className="w-8 h-8 !rounded-lg" />
        <Sk className="w-8 h-8 !rounded-lg" />
      </div>
    </td>
  </tr>
);

const TrackingRowSkeleton = () => (
  <tr className="border-t border-gray-100">
    <td className="px-5 py-4">
      <div className="flex items-center gap-2.5">
        <Sk className="w-8 h-8 !rounded-full" />
        <Sk className="h-3 w-28" />
      </div>
    </td>
    {Array.from({ length: 8 }, (_, i) => (
      <td key={i} className="px-4 py-4">
        <Sk className="w-8 h-3 mx-auto" />
      </td>
    ))}
    <td className="px-4 py-4">
      <Sk className="h-2 w-28" />
    </td>
    <td className="px-4 py-4">
      <Sk className="w-16 h-3 ml-auto" />
    </td>
  </tr>
);

// ─── SMALL COMPONENTS ────────────────────────────────────────────────────────
const Pill = ({ list, value, dot = false }) => {
  const m = list.find((x) => x.value === value) || list[0];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full whitespace-nowrap ${m.cls}`}
    >
      {dot && (
        <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      )}
      {m.label}
    </span>
  );
};

const TypeBadge = ({ label }) => (
  <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 border border-gray-200">
    {label}
  </span>
);

const Photos = createContext({});

const Avatar = ({ name, size = "w-7 h-7 text-[10px]" }) => {
  const src = useContext(Photos)[name];
  return src ? (
    <img
      src={src}
      alt={name}
      className={`object-cover rounded-full shrink-0 ${size}`}
    />
  ) : (
    <span
      className={`inline-flex items-center justify-center font-semibold text-white bg-[#4d7c0f] rounded-full shrink-0 ${size}`}
    >
      {initials(name)}
    </span>
  );
};
const StatBox = ({ icon: Icon, label, value, dark = false }) => (
  <div
    className={`p-4 rounded-2xl border transition hover:-translate-y-0.5 hover:shadow-md ${
      dark
        ? "bg-[#fdecec] border-red-200"
        : "bg-white border-slate-200/70 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    }`}
  >
    <div className="flex items-center gap-2.5">
      <span
        className={`flex items-center justify-center w-7 h-7 rounded-lg ${dark ? "bg-white" : "bg-[#f1f6e7]"}`}
      >
        <Icon size={12} className={dark ? "text-red-600" : "text-[#4d7c0f]"} />
      </span>
      <span
        className={`text-xs font-medium ${dark ? "text-red-500" : "text-slate-500"}`}
      >
        {label}
      </span>
    </div>
    <p
      className={`mt-3 text-3xl font-semibold tracking-tight ${dark ? "text-red-600" : "text-slate-900"}`}
    >
      {value}
    </p>
  </div>
);

const DetailRow = ({ label, children }) => (
  <div>
    <p className="mb-1 text-[10px] font-semibold tracking-wide text-gray-400 uppercase">
      {label}
    </p>
    <div className="text-sm text-gray-800">{children}</div>
  </div>
);

const EmptyState = ({ title, hint }) => (
  <div className="flex flex-col items-center justify-center py-16 text-center">
    <div className="flex items-center justify-center w-12 h-12 mb-3 bg-gray-100 rounded-full">
      <FaInbox size={18} className="text-gray-400" />
    </div>
    <p className="text-sm font-semibold text-gray-700">{title}</p>
    {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
  </div>
);

const Th = ({ children, className = "" }) => (
  <th
    className={`px-4 py-3 text-[10px] font-semibold tracking-wider text-gray-500 uppercase ${className}`}
  >
    {children}
  </th>
);

// ─── MAIN ────────────────────────────────────────────────────────────────────
export default function JobPostingTasks({
  currentUser,
  user,
  loggedInUser,
  onNavigate,
}) {
  const [tab, setTab] = useState("mine");
  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [clientResults, setClientResults] = useState([]);
  const [clientTotal, setClientTotal] = useState(0);
  const [clientLoading, setClientLoading] = useState(false);
  const [pickedClient, setPickedClient] = useState(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const clientReq = useRef(0);
  const [showClientDrop, setShowClientDrop] = useState(false);
  const [clientQuery, setClientQuery] = useState("");
  const [clientEditing, setClientEditing] = useState(false);
  const [assigneeNotice, setAssigneeNotice] = useState("");

  // view modal + pagination
  const [viewId, setViewId] = useState(null);
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [pageSize, setPageSize] = useState(10);

  const loadClients = useCallback(async (term, offset = 0) => {
    const reqId = ++clientReq.current;
    setClientLoading(true);

    // commas / parentheses would break the .or() filter
    const safe = term.trim().replace(/[,()%*]/g, " ");

    let q = supabase
      .from("client_profile")
      .select(CLIENT_COLS, { count: "exact" })
      .eq("approval_status", "approved");

    if (safe) {
      q = q.or(
        [
          `business_name.ilike.%${safe}%`,
          `trade_name.ilike.%${safe}%`,
          `first_name.ilike.%${safe}%`,
          `last_name.ilike.%${safe}%`,
          `client_id.ilike.%${safe}%`,
        ].join(","),
      );
    }

    const { data, error, count } = await q
      .order("business_name", { nullsFirst: false })
      .order("client_id")
      .range(offset, offset + CLIENT_PAGE - 1);

    if (reqId !== clientReq.current) return; // a newer search replaced this one
    if (error) console.error("load clients:", error);

    setClientResults((prev) =>
      offset ? [...prev, ...(data || [])] : data || [],
    );
    setClientTotal(count ?? 0);
    setClientLoading(false);
  }, []);

  // Debounced search while the dropdown is open
  useEffect(() => {
    if (!showClientDrop) return;
    const t = setTimeout(() => {
      setActiveIdx(0);
      loadClients(clientQuery, 0);
    }, 250);
    return () => clearTimeout(t);
  }, [clientQuery, showClientDrop, loadClients]);

  // Keep the highlighted row in view while using the arrow keys
  useEffect(() => {
    document
      .getElementById(`client-opt-${activeIdx}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIdx]);

  const [agencies, setAgencies] = useState([]);

  useEffect(() => {
    supabase
      .from("government_agencies")
      .select("name")
      .eq("is_active", true)
      .order("name")
      .then(({ data, error }) => {
        if (error) console.error("load agencies:", error);
        setAgencies([
          ...new Set((data || []).map((a) => a.name.trim().toUpperCase())),
        ]);
      });
  }, []);

  const sessionUser = useMemo(
    () => currentUser || user || loggedInUser || readStoredUser(),
    [currentUser, user, loggedInUser],
  );
  const sessionId = sessionUser?.id != null ? String(sessionUser.id) : "";
  const sessionUsername = sessionUser?.username || "";
  const matched = useMemo(
    () =>
      users.find(
        (u) =>
          (sessionId && String(u.id) === sessionId) ||
          (sessionUsername && u.username === sessionUsername),
      ),
    [users, sessionId, sessionUsername],
  );

  const myRole = sessionUser?.role || matched?.role;
  const { canApprove: canAssign } = useApprovalPermission(
    { role: myRole },
    "JobPosting",
  );

  const myId = sessionId || (matched?.id != null ? String(matched.id) : "");
  const me =
    sessionUser?.fullName ||
    sessionUser?.full_name ||
    sessionUser?.name ||
    matched?.full_name ||
    "";

  const isAssignedToMe = useCallback(
    (t) =>
      t.assigned_to_id
        ? String(t.assigned_to_id) === myId
        : t.assigned_to === me,
    [myId, me],
  );
  const isAssignedByMe = useCallback(
    (t) =>
      t.assigned_by_id
        ? String(t.assigned_by_id) === myId
        : t.assigned_by === me,
    [myId, me],
  );

  // ── Load ──────────────────────────────────────────────────────────────────
  const loadTasks = useCallback(async () => {
    if (!me && !myId) {
      setLoading(false);
      return;
    }
    setLoading(true);

    const conds = [];
    if (myId)
      conds.push(`assigned_to_id.eq."${myId}"`, `assigned_by_id.eq."${myId}"`);
    if (me) conds.push(`assigned_to.eq."${me}"`, `assigned_by.eq."${me}"`);

    const { data, error } = await fetchAll(() =>
      supabase
        .from("tasks")
        .select("*")
        .or(conds.join(","))
        .order("due_date", { ascending: true })
        .order("id", { ascending: true }),
    );

    if (!error) setTasks(data || []);
    else console.error("loadTasks:", error);
    setLoading(false);
  }, [me, myId]);

  const loadUsers = useCallback(async () => {
    try {
      const res = await userAPI.getAllUsers();
      setUsers((res.data || []).filter((u) => u.status === "Active"));
    } catch (e) {
      console.error("loadUsers:", e);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // ── Users allowed for the selected client ─────────────────────────────────
  const needsClient = true; 

  const selectedClient = useMemo(
    () =>
      pickedClient && clientLabel(pickedClient) === form.target_client_name
        ? pickedClient
        : null,
    [pickedClient, form.target_client_name],
  );

  const assignableUsers = useMemo(() => {
    if (!selectedClient) return needsClient ? [] : users;
    const tagged = (selectedClient.tagged_user_ids || []).map(String);
    return users.filter((u) => tagged.includes(String(u.id)));
  }, [needsClient, selectedClient, users]);

  // ── Derived ───────────────────────────────────────────────────────────────
  const myTasks = useMemo(
    () => tasks.filter(isAssignedToMe),
    [tasks, isAssignedToMe],
  );
  const postedTasks = useMemo(
    () => tasks.filter(isAssignedByMe),
    [tasks, isAssignedByMe],
  );
  const source = tab === "mine" ? myTasks : postedTasks;

  // number of for_review tasks I need to check (for the badge)
  const toReviewCount = useMemo(
    () => postedTasks.filter((t) => t.status === "for_review").length,
    [postedTasks],
  );

  // unique list of employees na may binigay kong task
  const assigneeOptions = useMemo(
    () =>
      [...new Set(postedTasks.map((t) => t.assigned_to).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b),
      ),
    [postedTasks],
  );

  // Per-user tracking (based on tasks I assigned)
  const userStats = useMemo(() => {
    const map = {};
    postedTasks.forEach((t) => {
      const key = t.assigned_to_id || t.assigned_to;
      const s = (map[key] ||= {
        name: t.assigned_to,
        total: 0,
        pending: 0,
        in_progress: 0,
        for_review: 0,
        done: 0,
        overdue: 0,
        onTime: 0,
        submitted: 0,
        turnaroundDays: [],
      });
      s.total++;
      s[t.status] = (s[t.status] || 0) + 1;

      // overdue = not yet submitted and past the due date
      if (
        (t.status === "pending" || t.status === "in_progress") &&
        daysLeft(t.due_date) < 0
      )
        s.overdue++;

      // already submitted (for_review / done)
      if (
        (t.status === "for_review" || t.status === "done") &&
        t.completed_at
      ) {
        s.submitted++;
        if (localDate(t.completed_at) <= t.due_date) s.onTime++;
        if (t.created_at)
          s.turnaroundDays.push(
            (new Date(t.completed_at) - new Date(t.created_at)) / 86400000,
          );
      }
    });

    return Object.values(map)
      .map((s) => ({
        ...s,
        completionRate: s.total ? Math.round((s.done / s.total) * 100) : 0,
        onTimeRate: s.submitted
          ? Math.round((s.onTime / s.submitted) * 100)
          : null,
        avgDays: s.turnaroundDays.length
          ? (
              s.turnaroundDays.reduce((a, b) => a + b, 0) /
              s.turnaroundDays.length
            ).toFixed(1)
          : null,
      }))
      .sort(
        (a, b) => b.overdue - a.overdue || a.completionRate - b.completionRate,
      );
  }, [postedTasks]);

  const visible = source.filter((t) => {
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
    if (
      tab === "posted" &&
      assigneeFilter !== "all" &&
      t.assigned_to !== assigneeFilter
    )
      return false;
    if (search) {
      const q = search.toLowerCase();
      const hay =
        `${t.title} ${t.description || ""} ${t.assigned_to} ${t.assigned_by}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Pagination
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = visible.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );
  const rangeStart = visible.length ? (safePage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(safePage * pageSize, visible.length);

  useEffect(() => {
    setPage(1);
  }, [tab, search, statusFilter, priorityFilter, assigneeFilter, pageSize]);

  const viewing = viewId ? tasks.find((t) => t.id === viewId) : null;

  useEffect(() => {
    if (!viewId) {
      setHistory([]);
      setHistoryLoading(false);
      return;
    }
    let active = true;
    setHistoryLoading(true);
    supabase
      .from("task_activity")
      .select("*")
      .eq("task_id", viewId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .then(({ data, error: err }) => {
        if (err) console.error("load history:", err);
        if (active) {
          setHistory(data || []);
          setHistoryLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [viewId]);

  const stats = {
    pending: source.filter((t) => t.status === "pending").length,
    inProgress: source.filter((t) => t.status === "in_progress").length,
    review: source.filter((t) => t.status === "for_review").length,
    done: source.filter((t) => t.status === "done").length,
    overdue: source.filter(
      (t) => t.status !== "done" && daysLeft(t.due_date) < 0,
    ).length,
  };

  // ── Helpers ───────────────────────────────────────────────────────────────
  const notify = async (userId, payload) => {
    try {
      if (!userId) return;
      await notificationAPI.notifyUser(userId, {
        link: "/dashboard",
        reference_id: null,
        ...payload,
      });
    } catch (e) {
      console.error("Notification failed:", e);
    }
  };

  const patchTask = async (task, patch) => {
    const { error: err } = await supabase
      .from("tasks")
      .update(patch)
      .eq("id", task.id);
    if (err) {
      Swal.fire("Error", err.message, "error");
      return false;
    }
    setTasks((p) => p.map((t) => (t.id === task.id ? { ...t, ...patch } : t)));
    return true;
  };

  // Permanent record ng submit / return / approve (hindi nao-overwrite)
  const logActivity = async (
    task,
    action,
    { note = null, url = null, name = null } = {},
  ) => {
    const { error: err } = await supabase.from("task_activity").insert([
      {
        task_id: task.id,
        action,
        actor_name: me,
        actor_id: myId || null,
        note,
        attachment_url: url,
        attachment_name: name,
      },
    ]);
    if (err) {
      console.error("logActivity:", err);
      Swal.fire("History not saved", err.message, "warning");
    }
  };

  // ── Form handlers ─────────────────────────────────────────────────────────
  const openNew = () => {
    setForm({ ...emptyForm, start_date: todayStr() });
    setError("");
    setAssigneeNotice("");
    setClientQuery("");
    setClientEditing(false);
    setShowModal(true);
    setPickedClient(null);
    setClientResults([]);
  };

  const openEdit = (t) => {
    setForm({
      id: t.id,
      title: t.title,
      department:
        t.department ||
        (FINANCE_TYPES.includes(t.task_type) ? "finance" : "administration"),
      job_type: t.job_type || "",
      task_type: t.task_type || "other",
      description: t.description || "",
      assigned_to: t.assigned_to,
      start_date: t.start_date || "",
      due_date: t.due_date,
      priority: t.priority || "normal",
      target_client_name: t.target_client_name || "",
      assigned_by: t.assigned_by,
    });
    setError("");
    setPickedClient(null);
    if (t.target_client_id) {
      supabase
        .from("client_profile")
        .select(CLIENT_COLS)
        .eq("client_id", t.target_client_id)
        .maybeSingle()
        .then(({ data }) => setPickedClient(data || null));
    }
    setShowModal(true);
  };
  const pickClient = (c) => {
    const tagged = (c.tagged_user_ids || []).map(String);
    const keep =
      !form.assigned_to ||
      users.some(
        (u) =>
          u.full_name === form.assigned_to && tagged.includes(String(u.id)),
      );

    setAssigneeNotice(
      form.assigned_to && !keep
        ? `${form.assigned_to} is not tagged to ${clientLabel(c)}, so the assignee was cleared.`
        : "",
    );
    setPickedClient(c);
    setForm((f) => ({
      ...f,
      target_client_name: clientLabel(c),
      assigned_to: keep ? f.assigned_to : "",
    }));
    setClientEditing(false);
    setClientQuery("");
    setShowClientDrop(false);
  };

  const clearClient = () => {
    setAssigneeNotice("");
    setPickedClient(null);
    setForm((f) => ({
      ...f,
      target_client_name: "",
      assigned_to: "",
    }));
    setClientQuery("");
  };

  const onTypeChange = (value) => {
    setForm((f) => ({ ...f, task_type: value }));
  };

  const onDepartmentChange = (department) => {
    setForm((f) => ({
      ...f,
      department,
      task_type: department === "finance" ? "create_billing" : "other",
      job_type: "",
    }));
  };
  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    if (!canAssign)
      return setError("You don't have permission to assign tasks.");
    if (!form.id && !me)
      return setError("Cannot identify the logged-in user. Please re-login.");
    if (form.department !== "finance" && !form.job_type.trim())
      return setError("Job type is required.");
    if (!form.title.trim()) return setError("Title is required.");
    if (!form.assigned_to)
      return setError("Please choose who to assign this to.");
    if (!form.due_date) return setError("Due date is required.");

    const targetClient = form.target_client_name ? selectedClient : null;
    if (needsClient && !targetClient)
      return setError("Please select a client from the list.");
    if (form.target_client_name && !targetClient)
      return setError(
        "Please select a client from the list, or clear the field.",
      );
    if (
      targetClient &&
      !assignableUsers.some((u) => u.full_name === form.assigned_to)
    )
      return setError("The selected user is not tagged to this client.");
    if (form.start_date && form.start_date > form.due_date)
      return setError("Start date cannot be later than the due date.");

    setSaving(true);
    try {
      const target = users.find((u) => u.full_name === form.assigned_to);

      const payload = {
        title: form.title.trim(),
        department: form.department,
        job_type: form.department === "finance" ? null : form.job_type.trim(),
        task_type: form.task_type,
        description: form.description.trim() || null,
        assigned_to: form.assigned_to,
        assigned_to_id: target?.id != null ? String(target.id) : null,
        start_date: form.start_date || null,
        due_date: form.due_date,
        priority: form.priority,
        target_client_id: targetClient?.client_id ?? null,
        target_client_name: targetClient ? clientLabel(targetClient) : null,
      };

      if (form.id) {
        const old = tasks.find((t) => t.id === form.id);
        const changed =
          old &&
          (old.task_type !== payload.task_type ||
            old.target_client_id !== payload.target_client_id);

        const { error: err } = await supabase
          .from("tasks")
          .update(changed ? { ...payload, completed_ref_id: null } : payload)
          .eq("id", form.id);
        if (err) throw err;
      } else {
        const { data: created, error: err } = await supabase
          .from("tasks")
          .insert([
            {
              ...payload,
              assigned_by: me,
              assigned_by_id: myId || null,
              status: "pending",
            },
          ])
          .select("id")
          .single();
        if (err) throw err;

        await notify(target?.id, {
          type: "task_assigned",
          reference_id: created?.id ?? null,
          title: "New task assigned",
          message: `${me} assigned you: ${payload.title} (due ${fmtDate(payload.due_date)})`,
        });
      }

      setShowModal(false);
      await loadTasks();
      Swal.fire({
        icon: "success",
        title: form.id ? "Task updated" : "Task assigned",
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  // ── Workflow actions ──────────────────────────────────────────────────────
  // Assignee: set the status (pending / in_progress only; Done = via review)
  const updateStatus = (task, status) => patchTask(task, { status });

  // Assignee: Open → In Progress + remember the active task for auto-complete
  // (now only used inside the View modal)
  const openTaskPage = async (task) => {
    const type = TASK_TYPES.find((t) => t.value === task.task_type);
    if (!type?.page) return;

    if (task.completed_ref_id) {
      const r = await Swal.fire({
        icon: "warning",
        title: "Task already has a record",
        text: `Ref #${task.completed_ref_id}. Edit that record. Only create a new one if it was removed or voided.`,
        showCancelButton: true,
        confirmButtonColor: ACCENT,
        confirmButtonText: "Open anyway",
      });
      if (!r.isConfirmed) return;
    }

    // fetch the full client row so it's ready when the page opens
    let client = null;
    if (task.target_client_id) {
      const { data } = await supabase
        .from("client_profile")
        .select(
          "id, client_id, business_name, trade_name, first_name, middle_name, last_name, registered_business_address, approval_status, email_address",
        )
        .eq("client_id", task.target_client_id)
        .maybeSingle();
      client = data;
    }

    setActiveTask({ ...task, target_client: client });
    if (task.status === "pending")
      await patchTask(task, { status: "in_progress" });

    if (!onNavigate) {
      return Swal.fire(
        "Cannot open page",
        `onNavigate is not passed to JobPostingTasks (${type.page}).`,
        "error",
      );
    }
    onNavigate(type.page);
  };

  // Assignee: Mark as done manually (mainly for "Other") → For Review
  const markDone = async (task) => {
    const r = await Swal.fire({
      title: "Submit proof of work",
      html: `
        <p style="font-size:13px;color:#666;margin-bottom:8px">
          Explain what you did or attach a picture/file as proof that the task is done.
        </p>
        <textarea id="proof-text" class="swal2-textarea" placeholder="Explain what you did..."></textarea>
        <input id="proof-file" type="file" class="swal2-file"
          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv" />
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonColor: ACCENT,
      confirmButtonText: "Submit for review",
      preConfirm: () => {
        const text = document.getElementById("proof-text").value.trim();
        const file = document.getElementById("proof-file").files[0] || null;
        if (!text && !file) {
          Swal.showValidationMessage(
            "Please explain or attach a picture/file.",
          );
          return false;
        }
        if (file && file.size > 10 * 1024 * 1024) {
          Swal.showValidationMessage("File must be 10MB or smaller.");
          return false;
        }
        return { text, file };
      },
    });
    if (!r.isConfirmed) return;

    const { text, file } = r.value;
    let attachmentUrl = null;
    let attachmentName = null;

    if (file) {
      const path = `${task.id}/${Date.now()}_${file.name.replace(/[^\w.\-]/g, "_")}`;
      const { error: upErr } = await supabase.storage
        .from("task-attachments")
        .upload(path, file);
      if (upErr) return Swal.fire("Upload failed", upErr.message, "error");
      attachmentUrl = supabase.storage
        .from("task-attachments")
        .getPublicUrl(path).data.publicUrl;
      attachmentName = file.name;
    }

    const ok = await patchTask(task, {
      status: "for_review",
      completed_at: new Date().toISOString(),
      completed_remarks: text || null,
      completed_attachment_url: attachmentUrl,
      completed_attachment_name: attachmentName,
    });
    if (ok) {
      await logActivity(task, "submitted", {
        note: text || null,
        url: attachmentUrl,
        name: attachmentName,
      });
      await notify(task.assigned_by_id, {
        type: "task_for_review",
        reference_id: task.id,
        title: "Task ready for review",
        message: `${me} finished "${task.title}" and is waiting for your review.`,
      });
    }
  };

  // Assigner: Approve → Done
  const approveTask = async (task) => {
    const ok = await patchTask(task, {
      status: "done",
      reviewed_at: new Date().toISOString(),
      review_note: null,
    });
    if (ok) {
      await logActivity(task, "approved");
      await notify(task.assigned_to_id, {
        type: "task_approved",
        reference_id: task.id,
        title: "Task approved",
        message: `${me} approved your task: ${task.title}`,
      });
      Swal.fire({
        icon: "success",
        title: "Task approved",
        timer: 1400,
        showConfirmButton: false,
      });
    }
  };

  // Assigner: Return → In Progress (with a reason)
  const returnTask = async (task) => {
    const r = await Swal.fire({
      title: "Return task?",
      text: "This will be sent back to the assignee. What needs to be fixed?",
      input: "textarea",
      inputPlaceholder: "Reason / what to fix",
      inputValidator: (v) => (!v?.trim() ? "Reason is required" : undefined),
      showCancelButton: true,
      confirmButtonColor: ACCENT,
      confirmButtonText: "Return task",
    });
    if (!r.isConfirmed) return;

    const ok = await patchTask(task, {
      status: "in_progress",
      review_note: r.value.trim(),
      completed_at: null,
      completed_remarks: null,
      completed_attachment_url: null,
      completed_attachment_name: null,
    });
    if (ok) {
      await logActivity(task, "returned", { note: r.value.trim() });
      await notify(task.assigned_to_id, {
        type: "task_returned",
        reference_id: task.id,
        title: "Task returned",
        message: `${me} returned "${task.title}": ${r.value.trim()}`,
      });
    }
  };

  const handleDelete = async (task) => {
    const r = await Swal.fire({
      title: "Delete task?",
      text: `"${task.title}" will be permanently removed.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: ACCENT,
      confirmButtonText: "Yes, delete",
    });
    if (!r.isConfirmed) return;
    const { error: err } = await supabase
      .from("tasks")
      .delete()
      .eq("id", task.id);
    if (err) return Swal.fire("Error", err.message, "error");
    setTasks((p) => p.filter((t) => t.id !== task.id));
  };

  // ── Render ────────────────────────────────────────────────────────────────
  const TABS = [
    { k: "mine", label: "My Tasks", count: myTasks.length },
    {
      k: "posted",
      label: "Posted by Me",
      count: postedTasks.length,
      badge: toReviewCount,
    },
    { k: "tracking", label: "Tracking" },
  ];

  const photos = Object.fromEntries(
    users.map((u) => [u.full_name, u.image_url]),
  );

  return (
    <Photos.Provider value={photos}>
      <div className="min-h-screen bg-[#f6f8f5]">
        <style>{SHIMMER_CSS}</style>

        <div className="p-6 space-y-5">
          {/* Hero header + tabs */}
          <div
            className="relative overflow-hidden rounded-2xl"
            style={{
              background: `linear-gradient(120deg, ${INK} 0%, #2a4a0c 55%, ${PRIMARY} 130%)`,
            }}
          >
            <div className="absolute rounded-full -right-10 -top-16 w-64 h-64 opacity-[0.07] bg-white" />
            <div className="absolute rounded-full right-40 -bottom-24 w-56 h-56 opacity-[0.05] bg-white" />
            <div className="relative flex flex-wrap items-center justify-between gap-4 px-6 py-5">
              <div>
                <p className="text-[11px] font-semibold tracking-widest uppercase text-white/50">
                  Job Posting
                </p>
                <h1 className="mt-1 text-2xl font-semibold leading-tight text-white">
                  Task Assignment
                </h1>
                <p className="text-sm text-white/60 mt-0.5">
                  Assign work to users — it will appear on their dashboard
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <nav className="flex p-1 border rounded-full bg-white/10 border-white/10 backdrop-blur">
                  {TABS.map((t) => {
                    const on = tab === t.k;
                    return (
                      <button
                        key={t.k}
                        onClick={() => setTab(t.k)}
                        className="flex items-center gap-2 px-4 py-2 text-xs font-semibold transition rounded-full"
                        style={
                          on
                            ? { background: "#fff", color: INK }
                            : { color: "rgba(255,255,255,.75)" }
                        }
                      >
                        {t.label}
                        {t.count !== undefined && (
                          <span
                            className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full"
                            style={
                              on
                                ? { background: TINT, color: PRIMARY }
                                : {
                                    background: "rgba(255,255,255,.15)",
                                    color: "#fff",
                                  }
                            }
                          >
                            {t.count}
                          </span>
                        )}
                        {t.badge > 0 && (
                          <span
                            className="px-1.5 py-0.5 text-[10px] font-semibold text-white rounded-full"
                            style={{ background: RED }}
                          >
                            {t.badge} to review
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                {canAssign && (
                  <button
                    onClick={openNew}
                    className={`${btnBase} h-10 px-4 text-sm bg-white hover:bg-[#f1f6e7]`}
                    style={{ color: INK }}
                  >
                    <FaPlus size={11} /> Assign Task
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Stats */}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {loading ? (
              Array.from({ length: 5 }, (_, i) => <StatSkeleton key={i} />)
            ) : (
              <>
                <StatBox icon={FaClock} label="Pending" value={stats.pending} />
                <StatBox
                  icon={FaTasks}
                  label="In Progress"
                  value={stats.inProgress}
                />
                <StatBox
                  icon={FaHourglassHalf}
                  label="For Review"
                  value={stats.review}
                />
                <StatBox icon={FaCheckCircle} label="Done" value={stats.done} />
                <StatBox
                  icon={FaExclamationTriangle}
                  label="Overdue"
                  value={stats.overdue}
                  dark={stats.overdue > 0}
                />
              </>
            )}
          </div>

          {/* Tracking */}
          {tab === "tracking" && (
            <div className={`overflow-x-auto ${CARD}`}>
              <table className="w-full text-xs">
                <thead className="border-b border-gray-200 bg-gray-50/80">
                  <tr>
                    <Th className="px-5 text-left">User</Th>
                    <Th className="text-center">Total</Th>
                    <Th className="text-center">Pending</Th>
                    <Th className="text-center">In Progress</Th>
                    <Th className="text-center">For Review</Th>
                    <Th className="text-center">Done</Th>
                    <Th className="text-center">Overdue</Th>
                    <Th className="text-center">On-time</Th>
                    <Th className="text-center">Avg days</Th>
                    <Th className="text-left">Completion</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 5 }, (_, i) => (
                      <TrackingRowSkeleton key={i} />
                    ))
                  ) : userStats.length === 0 ? (
                    <tr>
                      <td colSpan={11}>
                        <EmptyState
                          title="No tracking data yet"
                          hint="Tasks you assign will be summarized here."
                        />
                      </td>
                    </tr>
                  ) : (
                    userStats.map((s) => (
                      <tr
                        key={s.name}
                        className="transition border-t border-gray-100 hover:bg-gray-50"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={s.name} size="w-8 h-8 text-[11px]" />
                            <span className="font-semibold text-black">
                              {s.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center text-gray-700">
                          {s.total}
                        </td>
                        <td className="px-4 py-3.5 text-center text-gray-700">
                          {s.pending}
                        </td>
                        <td className="px-4 py-3.5 text-center text-gray-700">
                          {s.in_progress}
                        </td>
                        <td className="px-4 py-3.5 text-center text-gray-700">
                          {s.for_review}
                        </td>
                        <td className="px-4 py-3.5 text-center text-gray-700">
                          {s.done}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          {s.overdue ? (
                            <span className="inline-block px-2 py-0.5 text-[11px] font-bold text-white bg-red-600 rounded-full">
                              {s.overdue}
                            </span>
                          ) : (
                            <span className="text-gray-300">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-center text-gray-700">
                          {s.onTimeRate === null ? "—" : `${s.onTimeRate}%`}
                        </td>
                        <td className="px-4 py-3.5 text-center text-gray-700">
                          {s.avgDays ?? "—"}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="h-2 overflow-hidden bg-gray-200 rounded-full w-28">
                              <div
                                className="h-2 transition-all rounded-full"
                                style={{
                                  width: `${s.completionRate}%`,
                                  background: HATCH_GREEN,
                                }}
                              />
                            </div>
                            <span className="font-semibold text-gray-700">
                              {s.completionRate}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            onClick={() => {
                              setSearch("");
                              setStatusFilter("all");
                              setPriorityFilter("all");
                              setAssigneeFilter(s.name);
                              setTab("posted");
                            }}
                            className={btnOutline}
                          >
                            View tasks
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab !== "tracking" && (
            <>
              {/* Filters */}
              <div className={`flex flex-wrap items-center gap-3 p-3 ${CARD}`}>
                <div className="relative flex-1 min-w-[220px]">
                  <FaSearch
                    className="absolute text-gray-400 -translate-y-1/2 left-3.5 top-1/2"
                    size={12}
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tasks..."
                    className={`${filterCls} w-full pl-9 pr-3`}
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className={filterCls}
                >
                  <option value="all">All Status</option>
                  {STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className={filterCls}
                >
                  <option value="all">All Priority</option>
                  {PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
                {tab === "posted" && (
                  <select
                    value={assigneeFilter}
                    onChange={(e) => setAssigneeFilter(e.target.value)}
                    className={filterCls}
                  >
                    <option value="all">All Employees</option>
                    {assigneeOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Task list */}
              <div className={`overflow-hidden ${CARD}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="border-b border-gray-200 bg-gray-50/80">
                      <tr>
                        <Th className="px-5 text-left">Task</Th>
                        <Th className="text-left whitespace-nowrap">
                          {tab === "mine" ? "Assigned by" : "Assigned to"}
                        </Th>
                        <Th className="text-left">Start</Th>
                        <Th className="text-left">Due</Th>
                        <Th className="text-left">Priority</Th>
                        <Th className="text-left">Status</Th>
                        <Th className="text-right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        Array.from({ length: 6 }, (_, i) => (
                          <TaskRowSkeleton key={i} />
                        ))
                      ) : visible.length === 0 ? (
                        <tr>
                          <td colSpan={7}>
                            <EmptyState
                              title="No tasks found"
                              hint="Try changing your filters or search."
                            />
                          </td>
                        </tr>
                      ) : (
                        paginated.map((t) => {
                          const d = daysLeft(t.due_date);
                          const overdue = t.status !== "done" && d < 0;
                          const type = TASK_TYPES.find(
                            (x) => x.value === t.task_type,
                          );
                          const byMe = isAssignedByMe(t);
                          const mine = isAssignedToMe(t);
                          const canWork =
                            mine &&
                            (t.status === "pending" ||
                              t.status === "in_progress");
                          const isAuto = AUTO_COMPLETE.includes(t.task_type);
                          const canSubmit =
                            canWork &&
                            (!isAuto ||
                              Boolean(t.completed_ref_id && t.review_note));
                          const canReview = byMe && t.status === "for_review";
                          const canManage = byMe && canAssign;
                          const person =
                            tab === "mine" ? t.assigned_by : t.assigned_to;
                          return (
                            <tr
                              key={t.id}
                              onClick={() => setViewId(t.id)}
                              className="align-top transition border-t border-gray-100 cursor-pointer hover:bg-gray-50"
                            >
                              <td className="px-5 py-4">
                                <p className="text-sm font-semibold text-black">
                                  {t.title}
                                </p>
                                {jobLabel(t) && (
                                  <div className="mt-1.5">
                                    <TypeBadge label={jobLabel(t)} />
                                  </div>
                                )}
                                {t.target_client_name && (
                                  <p className="mt-1.5 text-[11px] text-gray-500">
                                    Client: {t.target_client_name}
                                  </p>
                                )}
                                {t.description && (
                                  <p className="max-w-xs mt-1 text-gray-400 line-clamp-2">
                                    {t.description}
                                  </p>
                                )}
                                {/* Returned note (for the assignee) */}
                                {t.review_note &&
                                  t.status === "in_progress" && (
                                    <p className="max-w-xs mt-1.5 px-2 py-1 text-[11px] font-medium text-black bg-gray-100 border-l-2 border-black rounded">
                                      Returned: {t.review_note}
                                    </p>
                                  )}
                                {/* Completion info (for review / done) */}
                                {(t.status === "for_review" ||
                                  t.status === "done") &&
                                  t.completed_at && (
                                    <p className="max-w-xs mt-1.5 text-[11px] text-gray-500">
                                      Completed {fmtDate(t.completed_at)}
                                      {t.completed_ref_id
                                        ? ` · Ref #${t.completed_ref_id}`
                                        : ""}
                                      {t.completed_remarks
                                        ? ` · "${t.completed_remarks}"`
                                        : ""}
                                    </p>
                                  )}
                                {t.completed_attachment_url &&
                                  (t.status === "for_review" ||
                                    t.status === "done") && (
                                    <a
                                      href={t.completed_attachment_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-semibold text-black hover:underline"
                                    >
                                      <FaPaperclip size={9} />{" "}
                                      {t.completed_attachment_name ||
                                        "View attachment"}
                                    </a>
                                  )}
                              </td>
                              <td className="px-4 py-4 text-gray-600 whitespace-nowrap">
                                <span className="flex items-center gap-2">
                                  {person && <Avatar name={person} />}
                                  <span className="font-medium text-gray-700">
                                    {person || "—"}
                                  </span>
                                </span>
                              </td>
                              <td className="px-4 py-4 text-gray-500 whitespace-nowrap">
                                {fmtDate(t.start_date)}
                              </td>
                              <td className="px-4 py-4 whitespace-nowrap">
                                <span
                                  className={
                                    overdue
                                      ? "text-red-600 font-bold"
                                      : "text-slate-700 font-medium"
                                  }
                                >
                                  {fmtDate(t.due_date)}
                                </span>
                                {t.status !== "done" && d !== null && (
                                  <p
                                    className={`mt-0.5 text-[10px] ${
                                      overdue
                                        ? "text-red-600 font-semibold"
                                        : "text-slate-400"
                                    }`}
                                  >
                                    {d < 0
                                      ? `${Math.abs(d)}d overdue`
                                      : d === 0
                                        ? "Due today"
                                        : `${d}d left`}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-4">
                                <Pill list={PRIORITIES} value={t.priority} />
                              </td>
                              <td
                                className="px-4 py-4"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {canWork && !isAuto ? (
                                  <select
                                    value={t.status}
                                    onChange={(e) =>
                                      updateStatus(t, e.target.value)
                                    }
                                    className="h-8 px-2 text-[11px] font-semibold bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-black"
                                  >
                                    <option value="pending">Pending</option>
                                    <option value="in_progress">
                                      In Progress
                                    </option>
                                  </select>
                                ) : (
                                  <Pill list={STATUSES} value={t.status} dot />
                                )}
                              </td>
                              <td
                                className="px-4 py-4"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-center justify-end gap-1.5">
                                  {canSubmit && (
                                    <button
                                      onClick={() => markDone(t)}
                                      className={btnPrimary}
                                      title="Submit for review"
                                    >
                                      <FaCheck size={9} /> Mark as Done
                                    </button>
                                  )}
                                  {canReview && (
                                    <>
                                      <button
                                        onClick={() => returnTask(t)}
                                        className={btnOutline}
                                      >
                                        <FaUndo size={9} /> Return
                                      </button>
                                      <button
                                        onClick={() => approveTask(t)}
                                        className={btnPrimary}
                                      >
                                        <FaCheck size={9} /> Approve
                                      </button>
                                    </>
                                  )}
                                  <button
                                    onClick={() => setViewId(t.id)}
                                    className={iconBtn}
                                    title="View details"
                                  >
                                    <FaEye size={13} />
                                  </button>
                                  {canManage && (
                                    <>
                                      <button
                                        onClick={() => openEdit(t)}
                                        className={iconBtn}
                                        title="Edit"
                                      >
                                        <FaEdit size={12} />
                                      </button>
                                      <button
                                        onClick={() => handleDelete(t)}
                                        className={iconBtn}
                                        title="Delete"
                                      >
                                        <FaTrash size={11} />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination (inside the card) */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs text-gray-500 border-t border-gray-200 bg-gray-50/60">
                  <div className="flex items-center gap-2">
                    <span>Rows per page</span>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                      className="h-8 px-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-black"
                    >
                      {[10, 25, 50, 100].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                    <span className="ml-1">
                      {loading
                        ? "—"
                        : `${rangeStart}–${rangeEnd} of ${visible.length}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={loading || safePage <= 1}
                      onClick={() => setPage(safePage - 1)}
                      className={btnOutline}
                    >
                      <FaChevronLeft size={9} /> Prev
                    </button>
                    <span className="px-2 font-medium text-gray-700">
                      Page {safePage} / {totalPages}
                    </span>
                    <button
                      disabled={loading || safePage >= totalPages}
                      onClick={() => setPage(safePage + 1)}
                      className={btnOutline}
                    >
                      Next <FaChevronRight size={9} />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* View details modal */}
        {viewing &&
          (() => {
            const t = viewing;
            const type = TASK_TYPES.find((x) => x.value === t.task_type);
            const d = daysLeft(t.due_date);
            const overdue = t.status !== "done" && d < 0;
            const canWork =
              isAssignedToMe(t) &&
              (t.status === "pending" || t.status === "in_progress");
            const isAuto = AUTO_COMPLETE.includes(t.task_type);
            const isImg = /\.(png|jpe?g|gif|webp)$/i.test(
              t.completed_attachment_name || t.completed_attachment_url || "",
            );

            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
                onClick={() => setViewId(null)}
              >
                <div
                  className="flex flex-col w-full max-w-2xl max-h-[92vh] bg-white shadow-2xl rounded-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-gray-200">
                    <div>
                      <h2 className="text-lg font-semibold text-black">
                        {t.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-2 mt-2.5">
                        {jobLabel(t) && <TypeBadge label={jobLabel(t)} />}
                        <Pill list={STATUSES} value={t.status} dot />
                        <Pill list={PRIORITIES} value={t.priority} />
                      </div>
                    </div>
                    <button
                      onClick={() => setViewId(null)}
                      className="p-2 text-gray-400 rounded-full hover:bg-gray-100 hover:text-black"
                    >
                      <FaTimes size={14} />
                    </button>
                  </div>

                  {/* Body (scrollable) */}
                  <div className="p-6 space-y-5 overflow-y-auto">
                    {/* Returned note */}
                    {t.review_note && t.status === "in_progress" && (
                      <div className="px-4 py-3 text-sm text-gray-800 border-l-4 border-black rounded-lg bg-gray-50">
                        <p className="text-[11px] font-semibold uppercase text-black">
                          Returned — needs fixes
                        </p>
                        {t.review_note}
                        {t.completed_ref_id && (
                          <p className="mt-1 text-xs">
                            Existing record: Ref #{t.completed_ref_id}
                          </p>
                        )}
                      </div>
                    )}

                    {/* What to do */}
                    <DetailRow label="Instructions / Description">
                      {t.description ? (
                        <p className="whitespace-pre-wrap">{t.description}</p>
                      ) : (
                        <span className="text-gray-400">No description.</span>
                      )}
                    </DetailRow>

                    {t.target_client_name && (
                      <DetailRow label="Client">
                        {t.target_client_name}
                        {t.target_client_id && (
                          <span className="ml-2 font-mono text-[11px] text-gray-400">
                            {t.target_client_id}
                          </span>
                        )}
                      </DetailRow>
                    )}

                    <div className="grid grid-cols-2 gap-5 p-4 rounded-xl bg-gray-50">
                      <DetailRow label="Assigned by">
                        <span className="flex items-center gap-2">
                          {t.assigned_by && <Avatar name={t.assigned_by} />}{" "}
                          {t.assigned_by || "—"}
                        </span>
                      </DetailRow>
                      <DetailRow label="Assigned to">
                        <span className="flex items-center gap-2">
                          {t.assigned_to && <Avatar name={t.assigned_to} />}{" "}
                          {t.assigned_to || "—"}
                        </span>
                      </DetailRow>
                      <DetailRow label="Start date">
                        <span className="inline-flex items-center gap-1.5">
                          <FaRegCalendarAlt
                            size={11}
                            className="text-gray-400"
                          />{" "}
                          {fmtDate(t.start_date)}
                        </span>
                      </DetailRow>
                      <DetailRow label="Due date">
                        <span className="inline-flex items-center gap-1.5">
                          <FaRegCalendarAlt
                            size={11}
                            className="text-gray-400"
                          />
                          <span
                            className={overdue ? "font-bold text-red-600" : ""}
                          >
                            {fmtDate(t.due_date)}
                          </span>
                        </span>
                        {t.status !== "done" && d !== null && (
                          <span
                            className={`ml-2 text-[11px] ${overdue ? "text-red-600 font-semibold" : "text-slate-400"}`}
                          >
                            {d < 0
                              ? `${Math.abs(d)}d overdue`
                              : d === 0
                                ? "Due today"
                                : `${d}d left`}
                          </span>
                        )}
                      </DetailRow>
                      <DetailRow label="Created">
                        {fmtDate(t.created_at)}
                      </DetailRow>
                      {t.reviewed_at && (
                        <DetailRow label="Reviewed">
                          {fmtDate(t.reviewed_at)}
                        </DetailRow>
                      )}
                    </div>

                    {/* Completion / proof of work */}
                    {(t.status === "for_review" || t.status === "done") &&
                      t.completed_at && (
                        <div className="p-4 space-y-3 border border-gray-200 rounded-xl bg-gray-50">
                          <p className="text-xs font-semibold text-black">
                            Proof of work
                          </p>
                          <DetailRow label="Completed on">
                            {fmtDate(t.completed_at)}
                            {t.completed_ref_id && (
                              <span className="ml-2 font-mono text-[11px] text-gray-500">
                                Ref #{t.completed_ref_id}
                              </span>
                            )}
                          </DetailRow>
                          {t.completed_remarks && (
                            <DetailRow label="Remarks">
                              <p className="whitespace-pre-wrap">
                                {t.completed_remarks}
                              </p>
                            </DetailRow>
                          )}
                          {t.completed_attachment_url && (
                            <DetailRow label="Attachment">
                              {isImg && (
                                <a
                                  href={t.completed_attachment_url}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  <img
                                    src={t.completed_attachment_url}
                                    alt={
                                      t.completed_attachment_name ||
                                      "attachment"
                                    }
                                    className="object-contain mb-2 border border-gray-200 rounded-lg max-h-64"
                                  />
                                </a>
                              )}
                              <a
                                href={t.completed_attachment_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-black hover:underline"
                              >
                                <FaPaperclip size={10} />{" "}
                                {t.completed_attachment_name ||
                                  "View attachment"}
                              </a>
                            </DetailRow>
                          )}
                        </div>
                      )}
                    <TaskRecord key={t.id} task={t} />
                    {/* History / activity log */}
                    {historyLoading ? (
                      <div>
                        <Sk className="w-24 h-3 mb-3" />
                        <div className="pl-4 space-y-4 border-l border-gray-200">
                          {[0, 1].map((i) => (
                            <div key={i} className="space-y-2">
                              <Sk className="w-48 h-3" />
                              <Sk className="h-2.5 w-32" />
                              <Sk className="w-3/4 h-3" />
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      history.length > 0 && (
                        <div>
                          <p className="mb-3 text-xs font-semibold text-black">
                            History ({history.length})
                          </p>
                          <ol className="space-y-4 border-l border-gray-200">
                            {history.map((h) => {
                              const label =
                                h.action === "submitted"
                                  ? "Submitted for review"
                                  : h.action === "returned"
                                    ? "Returned"
                                    : "Approved";
                              const imgH = /\.(png|jpe?g|gif|webp)$/i.test(
                                h.attachment_name || h.attachment_url || "",
                              );
                              return (
                                <li key={h.id} className="relative pl-5">
                                  <span className="absolute -left-[5px] top-1 w-2.5 h-2.5 bg-black border-2 border-white rounded-full" />
                                  <p className="text-xs font-semibold text-black">
                                    {label}
                                    <span className="ml-2 font-normal text-gray-500">
                                      by {h.actor_name || "—"}
                                    </span>
                                  </p>
                                  <p className="text-[10px] text-gray-400">
                                    {new Date(h.created_at).toLocaleString(
                                      "en-PH",
                                    )}
                                  </p>
                                  {h.note && (
                                    <p className="mt-1 text-sm text-gray-800 whitespace-pre-wrap">
                                      {h.note}
                                    </p>
                                  )}
                                  {h.attachment_url && (
                                    <div className="mt-1">
                                      {imgH && (
                                        <a
                                          href={h.attachment_url}
                                          target="_blank"
                                          rel="noreferrer"
                                        >
                                          <img
                                            src={h.attachment_url}
                                            alt={
                                              h.attachment_name || "attachment"
                                            }
                                            className="object-contain mb-1 border border-gray-200 rounded-lg max-h-40"
                                          />
                                        </a>
                                      )}
                                      <a
                                        href={h.attachment_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-black hover:underline"
                                      >
                                        <FaPaperclip size={9} />{" "}
                                        {h.attachment_name || "View attachment"}
                                      </a>
                                    </div>
                                  )}
                                </li>
                              );
                            })}
                          </ol>
                        </div>
                      )
                    )}
                  </div>

                  {/* Footer actions */}
                  <div className="flex items-center justify-between gap-2 px-6 py-3.5 border-t border-gray-200 bg-gray-50/60 rounded-b-2xl">
                    <button
                      onClick={() => setViewId(null)}
                      className={`${btnOutline} h-9 px-4 text-xs`}
                    >
                      Close
                    </button>
                    <div className="flex items-center gap-2">
                      {canWork &&
                        TASK_TYPES.find((x) => x.value === t.task_type)
                          ?.page && (
                          <button
                            onClick={() => {
                              setViewId(null);
                              openTaskPage(t);
                            }}
                            className={`${btnPrimary} h-9 px-4 text-xs`}
                          >
                            Open {type?.label} <FaExternalLinkAlt size={9} />
                          </button>
                        )}
                      {canWork &&
                        (!isAuto ||
                          Boolean(t.completed_ref_id && t.review_note)) && (
                          <button
                            onClick={() => {
                              setViewId(null);
                              markDone(t);
                            }}
                            className={`${btnPrimary} h-9 px-4 text-xs`}
                          >
                            <FaCheck size={10} /> Mark as Done
                          </button>
                        )}
                      {isAssignedByMe(t) && t.status === "for_review" && (
                        <>
                          <button
                            onClick={() => {
                              setViewId(null);
                              returnTask(t);
                            }}
                            className={`${btnOutline} h-9 px-4 text-xs`}
                          >
                            <FaUndo size={10} /> Return
                          </button>
                          <button
                            onClick={() => {
                              setViewId(null);
                              approveTask(t);
                            }}
                            className={`${btnPrimary} h-9 px-4 text-xs`}
                          >
                            <FaCheck size={10} /> Approve
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

        {/* Assign / Edit modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]">
            <form
              onSubmit={handleSave}
              className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white shadow-2xl rounded-2xl"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-gray-200 rounded-t-2xl">
                <div>
                  <h2 className="text-base font-semibold text-black">
                    {form.id ? "Edit Task" : "Assign New Task"}
                  </h2>
                  <p className="text-[11px] text-gray-400">
                    {form.id
                      ? "Update the task details below."
                      : "Fill in the details to assign work."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="p-2 text-gray-400 rounded-full hover:bg-gray-100 hover:text-black"
                >
                  <FaTimes size={14} />
                </button>
              </div>

              <div className="p-6 space-y-4">
                {error && (
                  <div className="px-3 py-2.5 text-sm text-gray-800 border-l-4 border-black rounded-lg bg-gray-100">
                    {error}
                  </div>
                )}

                <div>
                  <label className={labelCls}>Assigned by</label>
                  <div className="relative">
                    <span className="absolute -translate-y-1/2 left-2.5 top-1/2">
                      <Avatar
                        name={form.id ? form.assigned_by || me : me}
                        size="w-6 h-6 text-[9px]"
                      />
                    </span>
                    <input
                      type="text"
                      value={form.id ? form.assigned_by || me : me}
                      readOnly
                      placeholder="Loading user..."
                      className={`${inputCls} pl-11 bg-gray-50 text-gray-600 cursor-not-allowed`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Department *</label>
                  <select
                    value={form.department}
                    onChange={(e) => onDepartmentChange(e.target.value)}
                    className={inputCls}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Job Type *</label>
                  {form.department === "finance" && (
                    <select
                      value={form.task_type}
                      onChange={(e) => onTypeChange(e.target.value)}
                      className={inputCls}
                    >
                      {FINANCE_TYPES.map((v) => (
                        <option key={v} value={v}>
                          {TASK_TYPES.find((t) => t.value === v).label}
                        </option>
                      ))}
                    </select>
                  )}
                  {form.department === "accounts" && (
                    <select
                      value={form.job_type}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, job_type: e.target.value }))
                      }
                      className={inputCls}
                    >
                      <option value="">Select agency...</option>
                      {[
                        ...new Set(
                          [...agencies, form.job_type].filter(Boolean),
                        ),
                      ].map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  )}
                  {form.department === "administration" && (
                    <input
                      type="text"
                      value={form.job_type}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, job_type: e.target.value }))
                      }
                      placeholder="Type the job..."
                      className={inputCls}
                    />
                  )}
                </div>

                <div>
                  <label className={labelCls}>Title *</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, title: e.target.value }))
                    }
                    placeholder="e.g. Process renewal for ABC Corp"
                    className={inputCls}
                  />
                </div>

                <div className="relative">
                  <label className={labelCls}>
                    Client {needsClient ? "*" : ""}
                  </label>
                  <div className="relative">
                    <FaSearch
                      size={11}
                      className="absolute text-gray-400 -translate-y-1/2 pointer-events-none left-3 top-1/2"
                    />
                    <input
                      value={
                        clientEditing ? clientQuery : form.target_client_name
                      }
                      onChange={(e) => {
                        setClientQuery(e.target.value);
                        setShowClientDrop(true);
                      }}
                      onFocus={() => {
                        setClientEditing(true);
                        setClientQuery("");
                        setShowClientDrop(true);
                      }}
                      onBlur={() =>
                        setTimeout(() => {
                          setClientEditing(false);
                          setClientQuery("");
                          setShowClientDrop(false);
                        }, 150)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          setActiveIdx((i) =>
                            Math.min(i + 1, clientResults.length - 1),
                          );
                        } else if (e.key === "ArrowUp") {
                          e.preventDefault();
                          setActiveIdx((i) => Math.max(i - 1, 0));
                        } else if (
                          e.key === "Enter" &&
                          showClientDrop &&
                          clientResults[activeIdx]
                        ) {
                          e.preventDefault();
                          pickClient(clientResults[activeIdx]);
                          e.currentTarget.blur();
                        } else if (e.key === "Escape") {
                          e.currentTarget.blur();
                        }
                      }}
                      placeholder={
                        form.target_client_name ||
                        "Search by name or client ID..."
                      }
                      className={`${inputCls} pl-8 pr-9 ${
                        selectedClient && !clientEditing
                          ? "bg-[#f1f6e7] border-[#d9e8bd] font-medium"
                          : ""
                      }`}
                      autoComplete="off"
                    />
                    {clientLoading ? (
                      <span className="absolute w-3.5 h-3.5 -translate-y-1/2 border-2 border-[#4d7c0f] rounded-full right-3 top-1/2 border-t-transparent animate-spin" />
                    ) : (
                      form.target_client_name && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            clearClient();
                          }}
                          title="Clear client"
                          className="absolute p-1 text-gray-400 -translate-y-1/2 rounded-full right-2.5 top-1/2 hover:text-black hover:bg-gray-100"
                        >
                          <FaTimes size={11} />
                        </button>
                      )
                    )}
                  </div>

                  {showClientDrop && (
                    <div className="absolute left-0 right-0 z-50 mt-1 overflow-hidden bg-white border border-gray-200 shadow-xl rounded-xl">
                      <div
                        className="overflow-y-auto max-h-56"
                        onScroll={(e) => {
                          const el = e.currentTarget;
                          const nearBottom =
                            el.scrollHeight - el.scrollTop - el.clientHeight <
                            40;
                          if (
                            nearBottom &&
                            !clientLoading &&
                            clientResults.length < clientTotal
                          ) {
                            loadClients(clientQuery, clientResults.length);
                          }
                        }}
                      >
                        {clientResults.map((c, i) => {
                          const isCurrent =
                            selectedClient?.client_id === c.client_id;
                          return (
                            <button
                              type="button"
                              id={`client-opt-${i}`}
                              key={c.client_id}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                pickClient(c);
                              }}
                              onMouseEnter={() => setActiveIdx(i)}
                              className={`w-full px-3 py-2.5 text-left border-b border-gray-100 last:border-0 ${
                                i === activeIdx
                                  ? "bg-gray-100"
                                  : isCurrent
                                    ? "bg-[#f1f6e7]"
                                    : ""
                              }`}
                            >
                              <p className="flex items-center justify-between text-sm text-gray-800">
                                <span>
                                  <Highlight
                                    text={clientLabel(c)}
                                    term={clientQuery}
                                  />
                                </span>
                                {isCurrent && (
                                  <FaCheck
                                    size={10}
                                    className="text-[#4d7c0f]"
                                  />
                                )}
                              </p>
                              <p className="font-mono text-[10px] text-gray-400">
                                <Highlight
                                  text={c.client_id}
                                  term={clientQuery}
                                />
                              </p>
                            </button>
                          );
                        })}

                        {clientLoading && clientResults.length === 0 && (
                          <p className="px-3 py-4 text-sm text-center text-gray-400">
                            Searching...
                          </p>
                        )}
                        {!clientLoading && clientResults.length === 0 && (
                          <p className="px-3 py-4 text-sm text-center text-gray-400">
                            {clientQuery.trim()
                              ? `No client matches "${clientQuery.trim()}"`
                              : "No approved clients found"}
                          </p>
                        )}
                        {clientLoading && clientResults.length > 0 && (
                          <p className="px-3 py-2 text-xs text-center text-gray-400">
                            Loading more...
                          </p>
                        )}
                      </div>

                      {clientResults.length > 0 && (
                        <div className="px-3 py-1.5 text-[10px] text-gray-400 border-t border-gray-100 bg-gray-50">
                          Showing {clientResults.length} of{" "}
                          {clientTotal.toLocaleString()}
                          {clientResults.length < clientTotal
                            ? " · scroll for more, or type to narrow down"
                            : ""}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className={labelCls}>Description</label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, description: e.target.value }))
                    }
                    placeholder="Details / instructions..."
                    className={`${inputCls} resize-none`}
                  />
                </div>

                                      {selectedClient && (
                  <div>
                    <label className={labelCls}>Assign to *</label>
                    <select
                      value={form.assigned_to}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, assigned_to: e.target.value }))
                      }
                      className={inputCls}
                    >
                      <option value="">Select user...</option>
                      {assignableUsers.map((u) => (
                        <option key={u.id} value={u.full_name}>
                          {u.full_name} — {u.role}
                        </option>
                      ))}
                    </select>

                                                     {assignableUsers.length > 0 ? (
                      <p className="mt-1.5 text-[11px] text-gray-400">
                        Showing users tagged to {clientLabel(selectedClient)}.
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[11px] text-red-600">
                        No users are tagged to this client. Tag users in the client profile first.
                      </p>
                    )}

                    {assigneeNotice && (
                      <p className="mt-1.5 text-[11px] font-medium text-amber-600">
                        {assigneeNotice}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Start Date</label>
                    <input
                      type="date"
                      value={form.start_date}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, start_date: e.target.value }))
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Due Date *</label>
                    <input
                      type="date"
                      value={form.due_date}
                      min={form.start_date || undefined}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, due_date: e.target.value }))
                      }
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Priority</label>
                  <div className="flex gap-2">
                    {PRIORITIES.map((p) => (
                      <button
                        type="button"
                        key={p.value}
                        onClick={() =>
                          setForm((f) => ({ ...f, priority: p.value }))
                        }
                        className={`flex-1 py-2.5 text-xs font-semibold rounded-lg border transition ${
                          form.priority === p.value
                            ? "border-black bg-black text-white shadow-sm"
                            : "border-gray-300 text-gray-600 hover:bg-gray-100"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className={`${btnOutline} flex-1 h-10 text-sm`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className={`${btnPrimary} flex-1 h-10 text-sm`}
                  >
                    {saving
                      ? "Saving..."
                      : form.id
                        ? "Update Task"
                        : "Assign Task"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </Photos.Provider>
  );
}
