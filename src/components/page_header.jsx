import React from "react";
import { Sk, ShimmerStyle } from "./skeleton";

/*
  Shared green banner header (same look as Undeposited Funds).

  Usage:
    <PageHeader
      eyebrow="Reports"
      title="Billing Summary"
      subtitle="Click a period to see clients."
      loading={loading}
      stats={[
        { label: "Total paid", value: `₱${fmt(totals.paid)}` },
        { label: "Outstanding", value: `₱${fmt(totals.balance)}` },
      ]}
    >
      <HeaderButton icon={<FaSync size={12} />} onClick={load} disabled={loading}>Refresh</HeaderButton>
      <HeaderButton icon={<FaFileExcel size={12} />} onClick={exportExcel}>Excel</HeaderButton>
      <HeaderButton variant="solid" icon={<FaPrint size={12} />} onClick={() => window.print()}>Print</HeaderButton>
    </PageHeader>

  Pages with their own wrapper padding (e.g. Undeposited Funds, which already has p-6)
  can pass wrapperClass="" to avoid double padding.
*/
export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  stats = [],
  loading = false,
  children,
  wrapperClass = "px-6 pt-6 print:hidden",
}) {
  return (
    <div className={wrapperClass}>
      <ShimmerStyle />
      <div
        className="relative overflow-hidden rounded-2xl"
        style={{
          background: "linear-gradient(120deg, #14240a 0%, #2a4a0c 55%, #4d7c0f 130%)",
        }}
      >
        <div className="absolute rounded-full -right-10 -top-16 w-64 h-64 opacity-[0.07] bg-white" />
        <div className="absolute rounded-full right-40 -bottom-24 w-56 h-56 opacity-[0.05] bg-white" />

        <div className="relative flex flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            {eyebrow && (
              <p className="text-[11px] font-semibold tracking-widest uppercase text-white/50">
                {eyebrow}
              </p>
            )}
            <h1 className="mt-1 text-2xl font-semibold leading-tight text-white">{title}</h1>
            {subtitle && <p className="text-sm text-white/60 mt-0.5">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {stats.map((s) => (
              <div
                key={s.label}
                className="px-4 py-2 border rounded-xl bg-white/10 border-white/10 backdrop-blur"
              >
                <p className="text-[11px] font-medium text-white/60">{s.label}</p>
                {loading || s.loading ? (
                  <Sk className="h-6 mt-0.5 w-28 !bg-white/20 !bg-none" />
                ) : (
                  <p className="font-mono text-lg font-semibold text-white">{s.value}</p>
                )}
              </div>
            ))}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

// Buttons for the header. variant: "ghost" (translucent) | "solid" (white)
export function HeaderButton({ icon, children, variant = "ghost", className = "", ...props }) {
  const base =
    "flex items-center gap-2 text-sm transition rounded-md disabled:opacity-40";
  const styles =
    variant === "solid"
      ? "px-5 py-2.5 font-semibold bg-white hover:bg-gray-100"
      : "px-4 py-2.5 font-medium text-white border bg-white/10 border-white/20 hover:bg-white/20";
  return (
    <button
      className={`${base} ${styles} ${className}`}
      style={variant === "solid" ? { color: "#14240a" } : undefined}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}