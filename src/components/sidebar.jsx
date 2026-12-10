import React, {
    useState,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import {
    FaTachometerAlt,
    FaFileInvoiceDollar,
    FaUsers,
    FaMoneyBillWave,
    FaMoneyCheckAlt,
    FaCoins,
    FaChartBar,
    FaCog,
    FaChevronDown,
    FaFileAlt,
    FaCreditCard,
    FaHistory,
    FaSignInAlt,
    FaUserShield,
    FaUser,
    FaClipboardCheck,
    FaChartLine,
    FaAddressBook,
    FaTasks,
    FaIdCard,
} from 'react-icons/fa';
import ReactDOM from 'react-dom';
import Swal from 'sweetalert2';
import { filterMenuByRole, loadPermissionsForRole } from '../Maintenance/role_permission';

// NOTE: submenu items stay in a FLAT array. An optional `group` field on a
// subitem tells the sidebar which heading to show it under. This keeps
// filterMenuByRole working exactly as before.
export const getAllMenuItems = () => [
    {
        icon: <FaTachometerAlt />,
        label: 'Dashboard',
        path: 'dashboard',
        category: 'Main',
    },
    {
        icon: <FaTasks />,
        label: 'Job Posting',
        path: 'JobPosting',
        category: 'Main',
    },
    {
        icon: <FaUser />,
        label: 'Client Management',
        path: 'client-management',
        category: 'Portals',
        submenu: [
            { icon: <FaUser />, label: 'Create Client Profile', path: 'ClientProfile' },
            { icon: <FaUser />, label: 'Client Profile List', path: 'ClientProfileList' },
            { icon: <FaUsers />, label: 'Create Employees Profile', path: 'EmployeeProfile' },
        ],
    },
    {
        icon: <FaMoneyBillWave />,
        label: 'Accounting Management',
        path: 'accounting-management',
        category: 'Portals',
        submenu: [
            // General Accounting
            { icon: <FaChartBar />, label: 'Account Summary', path: 'StatementOfAccountSummary', group: 'General Accounting' },
            { icon: <FaFileAlt />, label: 'Chart of Accounts', path: 'ChartOfAccounts', group: 'General Accounting' },

            // Billing & Receivables
            { icon: <FaFileInvoiceDollar />, label: 'Create Billing', path: 'CreateBilling', group: 'Billing & Receivables' },
            // { icon: <FaClipboardList />, label: 'Receivables List', path: 'ReceivablesList', group: 'Billing & Receivables' },
            { icon: <FaCreditCard />, label: 'Record Payment', path: 'RecordPayment', group: 'Billing & Receivables' },
            { icon: <FaCoins />, label: 'Undeposited Funds', path: 'UndepositedFunds', group: 'Billing & Receivables' },

            // Banking
            { icon: <FaHistory />, label: 'Bank Reconciliation', path: 'BankReconciliation', group: 'Banking' },

            // Disbursement
            { icon: <FaMoneyCheckAlt />, label: 'Fund Request', path: 'FundRequest', group: 'Disbursement' },
        ],
    },
    {
        icon: <FaChartBar />,
        label: 'Reports',
        path: 'reports',
        category: 'Portals',
              submenu: [
            // Financial
           // Financial
{ icon: <FaFileInvoiceDollar />, label: 'Billing Summary', path: 'BillingSummary', group: 'Financial' },
{ icon: <FaChartBar />, label: 'Billing Monitoring', path: 'BillingMonitoring', group: 'Financial' },
{ icon: <FaChartLine />, label: 'Financial Reports', path: 'FinancialReports', group: 'Financial' },
            { icon: <FaMoneyBillWave />, label: 'Income', path: 'IncomeReportDeposited', group: 'Financial' },
            { icon: <FaCoins />, label: 'Operating Expenses', path: 'OperatingExpensesReport', group: 'Financial' },

            // Remittances & Disbursement
            { icon: <FaMoneyCheckAlt />, label: 'Remittances & Payables', path: 'RemittancesPayables', group: 'Remittances & Disbursement' },
            { icon: <FaCoins />, label: 'Fund Request Report', path: 'FundRequestReports', group: 'Remittances & Disbursement' },

            // Transmittal & Audit
            { icon: <FaHistory />, label: 'Audit Trail', path: 'AuditTrail', group: 'Transmittal & Audit' },
            { icon: <FaFileAlt />, label: 'Transmittal Report', path: 'TransmittalReport', group: 'Transmittal & Audit' },
            { icon: <FaHistory />, label: 'Transmittal History', path: 'TransmittalHistory', group: 'Transmittal & Audit' },

            // Clients & Employees
            { icon: <FaAddressBook />, label: 'Client Information', path: 'ClientInformationReport', group: 'Clients & Employees' },
            { icon: <FaUsers />, label: 'Employee Information', path: 'EmployeeInformationReport', group: 'Clients & Employees' },
            { icon: <FaIdCard />, label: 'Permit Expiration', path: 'PermitExpirationReport', group: 'Clients & Employees' },
        ],
    },
    {
        icon: <FaClipboardCheck />,
        label: 'For Approval',
        path: 'for-approval',
        category: 'For Approval',
        submenu: [
            { icon: <FaUser />, label: 'Client Profile', path: 'ClientApproval', badge: true },
            { icon: <FaClipboardCheck />, label: 'Statement of Account', path: 'SOAApproval', badge: true },
            { icon: <FaMoneyCheckAlt />, label: 'Fund Request', path: 'FundRequestApproval', badge: true },
        ],
    },
    {
        icon: <FaCog />,
        label: 'System Settings',
        path: 'settings',
        category: 'System',
        submenu: [
            { icon: <FaCog />, label: 'Maintenance', path: 'Maintenance' },
            { icon: <FaUserShield />, label: 'User Management', path: 'UserManagement' },
        ],
    },
    {
        icon: <FaSignInAlt />,
        label: 'Logout',
        path: 'login',
    },
];

// Groups consecutive subitems that share the same `group` value.
// Items with no `group` end up in a group whose heading is null (rendered flat).
const groupSubmenu = (submenu = []) => {
    const groups = [];
    submenu.forEach((sub) => {
        const key = sub.group || null;
        const last = groups[groups.length - 1];
        if (last && last.group === key) last.items.push(sub);
        else groups.push({ group: key, items: [sub] });
    });
    return groups;
};

// ─── Small count pill (For Approval badges) ──────────────────────────────────
const Pill = ({ n }) => (
    <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold flex items-center justify-center shrink-0">
        {n > 99 ? '99+' : n}
    </span>
);

// ─── Floating popup (collapsed mode) rendered via React Portal ───────────────
// - item WITH submenu  → grouped flyout menu
// - item WITHOUT submenu → simple label tooltip (portal, so it never gets clipped)
const CollapsedPopup = ({
    item,
    anchorRect,
    onNavigate,
    currentPage,
    badgeCounts,
    onMouseEnter,
    onMouseLeave,
}) => {
    const ref = useRef(null);
    const [top, setTop] = useState(anchorRect.top);
    const left = anchorRect.right + 8;

    // Keep the flyout inside the viewport (shift up if it would overflow the bottom)
    useLayoutEffect(() => {
        if (!ref.current) return;
        const h = ref.current.offsetHeight;
        setTop(Math.max(8, Math.min(anchorRect.top, window.innerHeight - h - 8)));
    }, [anchorRect, item]);

    if (!item.submenu) {
        return ReactDOM.createPortal(
            <div
                style={{
                    position: 'fixed',
                    top: anchorRect.top + anchorRect.height / 2,
                    left,
                    transform: 'translateY(-50%)',
                    zIndex: 9999,
                }}
                className="px-3 py-2 text-xs font-medium text-white rounded-lg shadow-lg pointer-events-none bg-slate-800 whitespace-nowrap"
            >
                {item.label}
            </div>,
            document.body,
        );
    }

    return ReactDOM.createPortal(
        <div
            ref={ref}
            style={{
                position: 'fixed',
                top,
                left,
                zIndex: 9999,
                maxHeight: 'calc(100vh - 16px)',
            }}
            className="w-64 overflow-y-auto bg-white border shadow-xl border-slate-200 rounded-xl sb-scroll"
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
        >
            {/* Header */}
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                <span className="text-sm text-emerald-600">{item.icon}</span>
                <span className="text-xs font-semibold tracking-wider uppercase text-slate-700">
                    {item.label}
                </span>
            </div>

            <div className="p-1.5">
                {groupSubmenu(item.submenu).map((g, gi) => (
                    <div key={gi} className={gi > 0 ? 'mt-2' : ''}>
                        {g.group && (
                            <p className="px-3 pt-1.5 pb-1 text-[10px] font-semibold tracking-wider uppercase text-slate-400">
                                {g.group}
                            </p>
                        )}
                        <ul className="space-y-0.5">
                            {g.items.map((sub) => {
                                const active = currentPage === sub.path;
                                const count = badgeCounts[sub.path] || 0;
                                return (
                                    <li key={sub.path}>
                                        <button
                                            type="button"
                                            onClick={() => onNavigate(sub.path)}
                                            className={`flex items-center w-full gap-3 px-3 py-2 text-sm text-left rounded-lg transition-colors ${
                                                active
                                                    ? 'bg-emerald-50 text-emerald-700 font-medium'
                                                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                            }`}
                                        >
                                            <span className={`text-xs shrink-0 ${active ? 'text-emerald-600' : 'text-slate-400'}`}>
                                                {sub.icon}
                                            </span>
                                            <span className="flex-1">{sub.label}</span>
                                            {sub.badge && count > 0 && <Pill n={count} />}
                                            {active && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </div>
        </div>,
        document.body,
    );
};

// ─── Main Sidebar ─────────────────────────────────────────────────────────────
/**
 * Props:
 *  - isOpen, onNavigate, currentPage, currentUser   (same as before)
 *  - badgeCounts (optional): { ClientApproval: 3, SOAApproval: 5, FundRequestApproval: 2 }
 *      → shows real counts on the "For Approval" items. Walang laman = walang badge.
 */
const Sidebar = ({ isOpen, onNavigate, currentPage, currentUser, badgeCounts = {} }) => {
        const [expandedMenus, setExpandedMenus] = useState({});
    const [openGroups, setOpenGroups] = useState({});
    const [filteredMenuItems, setFilteredMenuItems] = useState([]);
    const [hoveredItem, setHoveredItem] = useState(null);
    const [anchorRect, setAnchorRect] = useState(null);
    const hideTimer = useRef(null);

    // ── Load role-based menu ──
    useEffect(() => {
        const loadAndFilterMenu = async () => {
            if (currentUser && currentUser.role) {
                await loadPermissionsForRole(currentUser.role);
                const filtered = filterMenuByRole(getAllMenuItems(), currentUser.role);
                setFilteredMenuItems(filtered);
            } else {
                setFilteredMenuItems([{ icon: <FaSignInAlt />, label: 'Login', path: 'login' }]);
            }
        };
        loadAndFilterMenu();
    }, [currentUser]);

    // Logout lives in the footer now, so it's removed from the main list
    const mainItems = useMemo(
        () => filteredMenuItems.filter((i) => i.path !== 'login'),
        [filteredMenuItems],
    );

    // ── Search filter ──
    const visibleItems = mainItems;

    // ── Auto-open the menu that contains the current page ──
    useEffect(() => {
        const parent = getAllMenuItems().find((m) =>
            m.submenu?.some((s) => s.path === currentPage),
        );
           if (parent) {
            setExpandedMenus({ [parent.path]: true });
            const sub = parent.submenu.find((s) => s.path === currentPage);
            if (sub?.group) setOpenGroups({ [`${parent.path}::${sub.group}`]: true });
        }
    }, [currentPage]);

   useEffect(() => {
        if (isOpen) closePopup();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const closePopup = () => {
        clearTimeout(hideTimer.current);
        setHoveredItem(null);
        setAnchorRect(null);
    };
    const scheduleClose = () => {
        hideTimer.current = setTimeout(closePopup, 120);
    };
    const cancelClose = () => clearTimeout(hideTimer.current);

    // Accordion: one open menu at a time
       const toggleSubmenu = (path) => {
        setExpandedMenus((prev) => (prev[path] ? {} : { [path]: true }));
    };

    // Isang group lang ang bukas sa isang pagkakataon
    const toggleGroup = (key) => {
        setOpenGroups((prev) => (prev[key] ? {} : { [key]: true }));
    };

    

    const handleRowMouseEnter = (e, item) => {
        if (isOpen) return;
        cancelClose();
        setHoveredItem(item);
        setAnchorRect(e.currentTarget.getBoundingClientRect());
    };

    const handleRowClick = (item) => {
        if (item.submenu) {
            if (isOpen) toggleSubmenu(item.path);
        } else {
            onNavigate(item.path);
        }
    };

    // ── User card data ──
    const displayName =
        currentUser?.fullName || currentUser?.full_name || currentUser?.username || 'User';
    const initials = displayName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase();

    return (
        <>
            <style>{`
                .sb-scroll::-webkit-scrollbar { width: 6px; }
                .sb-scroll::-webkit-scrollbar-track { background: transparent; }
                .sb-scroll::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
                .sb-scroll::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
            `}</style>

            <aside
                className={`
                    fixed top-16 left-0 h-[calc(100vh-4rem)] z-20 flex flex-col
                    bg-white border-r border-slate-200 overflow-hidden
                    transition-[width] duration-300
                    ${isOpen ? 'w-72' : 'w-20'}
                `}
            >
                {/* ── Search (expanded only) ── */}
            <div className="h-4 shrink-0" />

                {/* ── Nav ── */}
                <nav className="flex-1 px-3 pt-2 pb-4 overflow-x-hidden overflow-y-auto sb-scroll">
                  

                    <ul className="space-y-0.5">
                        {visibleItems.map((item, index) => {
                            const prevCategory = visibleItems[index - 1]?.category;
                            const showCategory = item.category && item.category !== prevCategory;

                            const active = currentPage === item.path;
                            const childActive = !!item.submenu?.some((s) => s.path === currentPage);
                            const highlighted = active || childActive;
                            // AFTER
const menuOpen = !!item.submenu && !!expandedMenus[item.path];

                            const groupCount = item.submenu
                                ? item.submenu.reduce((s, x) => s + (x.badge ? badgeCounts[x.path] || 0 : 0), 0)
                                : 0;

                            return (
                                <li key={item.path}>
                                    {/* Category label / divider */}
                                    {showCategory &&
                                        (isOpen ? (
                                            <div className={`px-3 pb-1.5 text-[10px] font-semibold tracking-widest uppercase text-slate-400 ${index === 0 ? 'pt-1' : 'pt-5'}`}>
                                                {item.category}
                                            </div>
                                        ) : (
                                            index > 0 && <div className="mx-3 my-3 border-t border-slate-100" />
                                        ))}

                                    {/* Row */}
                                    <button
                                        type="button"
                                        onMouseEnter={(e) => handleRowMouseEnter(e, item)}
                                        onMouseLeave={scheduleClose}
                                        onClick={() => handleRowClick(item)}
                                        aria-expanded={item.submenu ? menuOpen : undefined}
                                        aria-current={active ? 'page' : undefined}
                                        className={`
                                            group relative flex items-center w-full text-left rounded-lg
                                            transition-colors duration-150
                                            focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50
                                            ${isOpen ? 'gap-3 px-3 py-2.5' : 'justify-center p-3'}
                                            ${active
                                                ? 'bg-emerald-50 text-emerald-700 font-medium'
                                                : childActive
                                                    ? 'text-slate-900 font-medium'
                                                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}
                                        `}
                                    >
                                        {/* Active indicator bar */}
                                        {highlighted && (
                                            <span className="absolute left-0 w-1 h-5 -translate-y-1/2 rounded-r-full top-1/2 bg-emerald-500" />
                                        )}

                                        <span className={`text-[15px] shrink-0 transition-colors ${highlighted ? 'text-emerald-600' : 'text-slate-400 group-hover:text-slate-600'}`}>
                                            {item.icon}
                                        </span>

                                        {isOpen && (
                                            <>
                                                <span className="flex-1 text-sm truncate">{item.label}</span>
                                                {groupCount > 0 && !menuOpen && <Pill n={groupCount} />}
                                                {item.submenu && (
                                                    <FaChevronDown
                                                        size={10}
                                                        className={`shrink-0 text-slate-400 transition-transform duration-300 ${menuOpen ? 'rotate-0' : '-rotate-90'}`}
                                                    />
                                                )}
                                            </>
                                        )}

                                        {/* Dot for pending approvals (collapsed) */}
                                        {!isOpen && groupCount > 0 && (
                                            <span className="absolute w-2 h-2 rounded-full top-2 right-2 bg-amber-400 ring-2 ring-white" />
                                        )}
                                    </button>

                                    {/* Submenu (expanded sidebar) — smooth height animation */}
                                    {item.submenu && isOpen && (
                                        <div
                                            aria-hidden={!menuOpen}
                                            className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${menuOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                                        >
                                            <div className="min-h-0 overflow-hidden">
                                                <div className="py-1 pl-3 ml-[22px] border-l border-slate-200">
                                              {groupSubmenu(item.submenu).map((g, gi) => {
    const gk = `${item.path}::${g.group}`;
    const groupOpen = !g.group || !!openGroups[gk];
    const groupActive = g.items.some((s) => s.path === currentPage);
    const gBadge = g.items.reduce(
        (s, x) => s + (x.badge ? badgeCounts[x.path] || 0 : 0),
        0,
    );

    return (
        <div key={gi} className={gi > 0 ? 'mt-0.5' : ''}>
            {g.group && (
                <button
                    type="button"
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => toggleGroup(gk)}
                    aria-expanded={groupOpen}
                    className={`flex items-center w-full gap-2 px-3 py-2 text-left rounded-lg transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 ${
                        groupActive ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                >
                    <span className="flex-1 text-[11px] font-semibold tracking-wider uppercase">
                        {g.group}
                    </span>
                    {gBadge > 0 && !groupOpen && <Pill n={gBadge} />}
                    <span className="text-[10px] text-slate-400">{g.items.length}</span>
                    <FaChevronDown
                        size={9}
                        className={`shrink-0 text-slate-400 transition-transform duration-300 ${
                            groupOpen ? 'rotate-0' : '-rotate-90'
                        }`}
                    />
                </button>
            )}

            <div
                className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
                    groupOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                }`}
            >
                <div className="min-h-0 overflow-hidden">
                    <ul className="space-y-0.5 pb-1">
                        {g.items.map((sub) => {
                            const subActive = currentPage === sub.path;
                            const count = badgeCounts[sub.path] || 0;
                            return (
                                <li key={sub.path}>
                                    <button
                                        type="button"
                                        tabIndex={menuOpen && groupOpen ? 0 : -1}
                                        onClick={() => onNavigate(sub.path)}
                                        aria-current={subActive ? 'page' : undefined}
                                        className={`
                                            group/sub flex items-center w-full gap-3 px-3 py-2 text-sm text-left rounded-lg
                                            transition-colors duration-150
                                            focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50
                                            ${subActive
                                                ? 'bg-emerald-50 text-emerald-700 font-medium'
                                                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}
                                        `}
                                    >
                                        <span className={`text-xs shrink-0 ${subActive ? 'text-emerald-600' : 'text-slate-400 group-hover/sub:text-slate-600'}`}>
                                            {sub.icon}
                                        </span>
                                        <span className="flex-1 truncate">{sub.label}</span>
                                        {sub.badge && count > 0 && <Pill n={count} />}
                                        {subActive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </div>
        </div>
    );
})}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </nav>

                {/* ── Footer: user card + logout ── */}
             {!currentUser && (
    <div className="p-3 border-t shrink-0 border-slate-100">
        <button
            type="button"
            onClick={() => onNavigate('login')}
            title="Login"
            className={`flex items-center w-full rounded-lg text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors ${isOpen ? 'gap-3 px-3 py-2.5' : 'justify-center p-3'}`}
        >
            <FaSignInAlt size={15} className="text-emerald-600" />
            {isOpen && <span className="text-sm">Login</span>}
        </button>
    </div>
)}
            </aside>

            {/* Portal popup — rendered directly on <body>, never clipped by the sidebar */}
            {!isOpen && hoveredItem && anchorRect && (
                <CollapsedPopup
                    item={hoveredItem}
                    anchorRect={anchorRect}
                    currentPage={currentPage}
                    badgeCounts={badgeCounts}
                    onNavigate={(path) => {
                        onNavigate(path);
                        closePopup();
                    }}
                    onMouseEnter={cancelClose}
                    onMouseLeave={scheduleClose}
                />
            )}
        </>
    );
};

export default Sidebar;