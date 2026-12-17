import React, { useState, useMemo } from "react";
import { FaTimes } from "react-icons/fa";

export default function TaggedUsersSelect({ users = [], value = [], onChange, disabled }) {
  const [search, setSearch] = useState("");

  const selected = useMemo(
    () => users.filter((u) => value.includes(u.id)),
    [users, value]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(
      (u) =>
        !q ||
        (u.full_name || "").toLowerCase().includes(q) ||
        (u.username || "").toLowerCase().includes(q)
    );
  }, [users, search]);

  const toggle = (id) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div className="space-y-2">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((u) => (
            <span
              key={u.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-teal-50 text-teal-800 border border-teal-200"
            >
              {u.full_name || u.username}
              <button type="button" onClick={() => toggle(u.id)} className="hover:text-red-600">
                <FaTimes size={10} />
              </button>
            </span>
          ))}
        </div>
      )}

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search user..."
        disabled={disabled}
        className="w-full px-3 py-2 text-sm border rounded-md border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600"
      />

      <div className="overflow-y-auto border rounded-md max-h-48 border-slate-200 divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <p className="px-3 py-2 text-sm text-slate-400">No users found</p>
        ) : (
          filtered.map((u) => (
            <label
              key={u.id}
              className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={value.includes(u.id)}
                onChange={() => toggle(u.id)}
                className="accent-teal-700"
              />
              <span className="text-slate-700">{u.full_name || u.username}</span>
              {u.full_name && u.username && (
                <span className="text-xs text-slate-400">@{u.username}</span>
              )}
            </label>
          ))
        )}
      </div>
    </div>
  );
}