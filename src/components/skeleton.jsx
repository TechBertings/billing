import React from "react";

// Shimmer styles. Render <ShimmerStyle /> once per page (PageHeader already does it).
export const ShimmerStyle = () => (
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
);

// Single skeleton block
export const Sk = ({ className = "", style }) => (
  <div className={`dash-shimmer rounded ${className}`} style={style} />
);

// Skeleton rows for any table.
// widths: tailwind width class per column, e.g. ["w-40", "w-8", "w-20"]
// first column is left-aligned, the rest are right-aligned.
export const SkeletonRows = ({ widths, rows = 6, rowClass = "border-t border-gray-100" }) =>
  Array.from({ length: rows }, (_, i) => (
    <tr key={i} className={rowClass}>
      {widths.map((w, j) => (
        <td key={j} className="px-4 py-3">
          <Sk className={`h-3 ${w} ${j === 0 ? "" : "ml-auto"}`} />
        </td>
      ))}
    </tr>
  ));