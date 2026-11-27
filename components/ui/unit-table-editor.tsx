"use client";

import { Plus, X } from "lucide-react";
import type { ProjectType, UnitFloor, UnitRow } from "@/lib/crm-store";

const CELL = "w-full min-w-0 rounded-lg border border-transparent bg-transparent px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-300 focus:border-[#0B4F4B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/15 dark:text-slate-100 dark:placeholder:text-slate-600 dark:focus:bg-slate-900";
const CHEVRON = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
const SELECT = `${CELL} cursor-pointer appearance-none bg-[length:1rem] bg-[right_0.4rem_center] bg-no-repeat pr-6`;

// Grid templates — apartment grids vary by floor
const GRID_APT_TYPICAL  = "grid w-full grid-cols-[1.2fr_0.9fr_1.6fr_1.2fr_auto] items-center";
const GRID_APT_EXTRA    = "grid w-full grid-cols-[1.2fr_0.9fr_1.4fr_1fr_1.2fr_auto] items-center";
const GRID_VILLA        = "grid w-full grid-cols-[1.2fr_1.6fr_1fr_1fr_1.1fr_auto] items-center";
const GRID_COMMERCIAL   = "grid w-full grid-cols-[1.2fr_1.6fr_1fr_1.2fr_auto] items-center";
const GRID_ADMIN        = "grid w-full grid-cols-[1.2fr_2fr_1.4fr_auto] items-center";

function aptGrid(floor: UnitFloor | undefined) {
  return floor === "Ground" || floor === "Roof" ? GRID_APT_EXTRA : GRID_APT_TYPICAL;
}

export const UNIT_TYPE_GROUPS = [
  { label: "Apartment",          options: ["Studio", "1 Bed", "2 Beds", "3 Beds", "4 Beds"] },
  { label: "Duplex / Penthouse", options: ["Duplex", "Penthouse"] },
  { label: "Villas",             options: ["Town House", "Twin House", "Standalone"] },
] as const;

export const UNIT_TYPES = UNIT_TYPE_GROUPS.flatMap(g => g.options);

const VILLA_TYPES      = new Set<string>(["Town House", "Twin House", "Standalone"]);
export function isVillaType(t: string) { return VILLA_TYPES.has(t); }

export const COMMERCIAL_UNIT_TYPES = ["Ground", "Retail", "Food Court"] as const;
export const ADMIN_UNIT_TYPES      = ["Clinic", "Administrative Unit"] as const;
export const HOTEL_UNIT_TYPES      = ["Studio", "1 Bed", "2 Beds", "3 Beds", "Suite"] as const;

export const UNIT_FLOORS: UnitFloor[] = ["Typical", "Ground", "Roof"];

/** Penthouse is a roof unit by definition — the floor is not a choice. */
export function floorIsLocked(unitType: string) { return unitType === "Penthouse"; }

export function emptyUnitRow(): UnitRow {
  return { unitType: "", floor: "Typical", areaFrom: "", areaTo: "", gardenArea: "", terraceArea: "", startingPrice: "" };
}

export function unitRowHasContent(r: UnitRow): boolean {
  return !!(r.unitType || r.areaFrom || r.areaTo || r.area || r.gardenArea || r.terraceArea || r.landArea || r.startingPrice);
}

/** "144 – 179", or just the single value when only one end is filled. */
export function formatArea(row: UnitRow): string {
  const from = (row.areaFrom ?? "").trim();
  const to = (row.areaTo ?? "").trim();
  if (from && to) return `${from} – ${to}`;
  if (from || to) return from || to;
  return (row.area ?? "").trim();
}

/** The extra area this row's floor calls for (apartments/duplex only). */
export function extraArea(row: UnitRow): { label: string; value: string } | null {
  if (isVillaType(row.unitType)) return null;
  if (row.floor === "Ground") return { label: "Garden", value: (row.gardenArea ?? "").trim() };
  if (row.floor === "Roof") return { label: "Terrace", value: (row.terraceArea ?? "").trim() };
  return null;
}

export function UnitTableEditor({ rows, onRow, onAdd, onRemove, projectType }: {
  rows: UnitRow[];
  onRow: (idx: number, patch: Partial<UnitRow>) => void;
  onAdd: () => void;
  onRemove: (idx: number) => void;
  projectType?: ProjectType;
}) {
  const warn = " ring-2 ring-rose-200 dark:ring-rose-900/60";
  const isCommercial = projectType === "Commercial";
  const isAdmin      = projectType === "Administrative - Clinic";
  const isHotel      = projectType === "Service Hotel Apartment";

  // Helper: "category key" for header change detection
  function rowCat(r: UnitRow) {
    if (isCommercial) return "commercial";
    if (isAdmin) return "admin";
    if (isHotel) return "hotel";
    if (isVillaType(r.unitType)) return "villa";
    const f = r.floor ?? "Typical";
    return f === "Ground" ? "apt-ground" : f === "Roof" ? "apt-roof" : "apt-typical";
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[#DCE9E6] dark:border-slate-700">

      {rows.map((row, i) => {
        const villa   = !isCommercial && !isAdmin && !isHotel && isVillaType(row.unitType);
        const floor   = row.floor ?? "Typical";
        const locked  = !isCommercial && !isAdmin && !isHotel && floorIsLocked(row.unitType);
        const hasExtra = !isCommercial && !isAdmin && !isHotel && !villa && (floor === "Ground" || floor === "Roof");
        const extraLabel = floor === "Ground" ? "Garden" : "Terrace";
        const extraVal   = floor === "Ground" ? (row.gardenArea ?? "") : (row.terraceArea ?? "");
        const started    = unitRowHasContent(row);
        const missingFrom    = started && !(row.areaFrom ?? "").trim();
        const missingExtra   = started && hasExtra && !extraVal.trim();
        const missingOutdoor = started && isCommercial && !(row.outdoorArea ?? "").trim();
        const missingPrice   = started && !(row.startingPrice ?? "").trim();
        const GRID = isCommercial ? GRID_COMMERCIAL : (isAdmin || isHotel) ? GRID_ADMIN : villa ? GRID_VILLA : aptGrid(row.floor);
        const showHeader = i === 0 || rowCat(rows[i - 1]) !== rowCat(row);

        return (
          <div key={i}>
            {showHeader && (
              <div className={`${GRID} bg-[#F5F8F7] text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400 ${i > 0 ? "border-t-2 border-[#DCE9E6] dark:border-slate-700" : ""}`}>
                <span className="px-3 py-2">Unit Type</span>
                {isCommercial ? (
                  <>
                    <span className="px-3 py-2">Built up area<span className="text-rose-400"> *</span></span>
                    <span className="px-3 py-2">Outdoor<span className="text-rose-400"> *</span></span>
                    <span className="px-3 py-2">Starting Price<span className="text-rose-400"> *</span></span>
                  </>
                ) : (isAdmin || isHotel) ? (
                  <>
                    <span className="px-3 py-2">Built up area<span className="text-rose-400"> *</span></span>
                    <span className="px-3 py-2">Starting Price<span className="text-rose-400"> *</span></span>
                  </>
                ) : villa ? (
                  <>
                    <span className="px-3 py-2">Built up area<span className="text-rose-400"> *</span></span>
                    <span className="px-3 py-2">Land</span>
                    <span className="px-3 py-2">Garden</span>
                    <span className="px-3 py-2">Starting Price<span className="text-rose-400"> *</span></span>
                  </>
                ) : (
                  <>
                    <span className="px-3 py-2">Floor</span>
                    <span className="px-3 py-2">Built up area<span className="text-rose-400"> *</span></span>
                    {hasExtra && <span className="px-3 py-2">{extraLabel}<span className="text-rose-400"> *</span></span>}
                    <span className="px-3 py-2">Starting Price<span className="text-rose-400"> *</span></span>
                  </>
                )}
                <span className="w-9" />
              </div>
            )}

            <div className={`${GRID} border-t border-[#DCE9E6] dark:border-slate-700`}>
              {/* Unit type select */}
              <select
                value={row.unitType}
                onChange={e => {
                  const v = e.target.value;
                  const patch: Partial<UnitRow> = { unitType: v };
                  if (!isCommercial && floorIsLocked(v)) patch.floor = "Roof";
                  if (!isCommercial && isVillaType(v)) patch.floor = "Typical";
                  onRow(i, patch);
                }}
                aria-label={`Row ${i + 1} unit type`}
                className={`${SELECT} ${row.unitType ? "" : "text-slate-300 dark:text-slate-600"}`}
                style={{ backgroundImage: CHEVRON }}
              >
                <option value="">Select…</option>
                {isCommercial ? (
                  COMMERCIAL_UNIT_TYPES.map(t => <option key={t} value={t}>{t}</option>)
                ) : isAdmin ? (
                  ADMIN_UNIT_TYPES.map(t => <option key={t} value={t}>{t}</option>)
                ) : isHotel ? (
                  HOTEL_UNIT_TYPES.map(t => <option key={t} value={t}>{t}</option>)
                ) : (
                  <>
                    {UNIT_TYPE_GROUPS.map(g => (
                      <optgroup key={g.label} label={g.label}>
                        {g.options.map(t => <option key={t} value={t}>{t}</option>)}
                      </optgroup>
                    ))}
                    {row.unitType && !UNIT_TYPES.includes(row.unitType as (typeof UNIT_TYPES)[number]) && (
                      <option value={row.unitType}>{row.unitType}</option>
                    )}
                  </>
                )}
              </select>

              {isCommercial ? (
                <>
                  {/* Built up area */}
                  <div className="flex min-w-0 items-center">
                    <input value={row.areaFrom ?? ""} onChange={e => onRow(i, { areaFrom: e.target.value })}
                      placeholder="144" aria-label={`Row ${i + 1} built up area from`}
                      className={`${CELL} tabular-nums${missingFrom ? warn : ""}`} />
                    <span className="shrink-0 px-0.5 text-xs text-slate-300 dark:text-slate-600">to</span>
                    <input value={row.areaTo ?? ""} onChange={e => onRow(i, { areaTo: e.target.value })}
                      placeholder="optional" aria-label={`Row ${i + 1} built up area to`}
                      className={`${CELL} tabular-nums`} />
                  </div>
                  {/* Outdoor */}
                  <input value={row.outdoorArea ?? ""} onChange={e => onRow(i, { outdoorArea: e.target.value })}
                    placeholder="required" aria-label={`Row ${i + 1} outdoor area`}
                    className={`${CELL} tabular-nums${missingOutdoor ? warn : ""}`} />
                </>
              ) : (isAdmin || isHotel) ? (
                <div className="flex min-w-0 items-center">
                  <input value={row.areaFrom ?? ""} onChange={e => onRow(i, { areaFrom: e.target.value })}
                    placeholder="144" aria-label={`Row ${i + 1} built up area from`}
                    className={`${CELL} tabular-nums${missingFrom ? warn : ""}`} />
                  <span className="shrink-0 px-0.5 text-xs text-slate-300 dark:text-slate-600">to</span>
                  <input value={row.areaTo ?? ""} onChange={e => onRow(i, { areaTo: e.target.value })}
                    placeholder="optional" aria-label={`Row ${i + 1} built up area to`}
                    className={`${CELL} tabular-nums`} />
                </div>
              ) : villa ? (
                <>
                  <div className="flex min-w-0 items-center">
                    <input value={row.areaFrom ?? ""} onChange={e => onRow(i, { areaFrom: e.target.value })}
                      placeholder="144" aria-label={`Row ${i + 1} built up area from`}
                      className={`${CELL} tabular-nums${missingFrom ? warn : ""}`} />
                    <span className="shrink-0 px-0.5 text-xs text-slate-300 dark:text-slate-600">to</span>
                    <input value={row.areaTo ?? ""} onChange={e => onRow(i, { areaTo: e.target.value })}
                      placeholder="optional" aria-label={`Row ${i + 1} built up area to`}
                      className={`${CELL} tabular-nums`} />
                  </div>
                  <input value={row.landArea ?? ""} onChange={e => onRow(i, { landArea: e.target.value })}
                    placeholder="optional" aria-label={`Row ${i + 1} land area`}
                    className={`${CELL} tabular-nums`} />
                  <input value={row.gardenArea ?? ""} onChange={e => onRow(i, { gardenArea: e.target.value })}
                    placeholder="optional" aria-label={`Row ${i + 1} garden area`}
                    className={`${CELL} tabular-nums`} />
                </>
              ) : (
                <>
                  {/* Floor */}
                  <select value={floor} onChange={e => onRow(i, { floor: e.target.value as UnitFloor })}
                    disabled={locked} aria-label={`Row ${i + 1} floor`}
                    title={locked ? "Penthouse is always a roof unit" : undefined}
                    className={`${SELECT} ${locked ? "cursor-not-allowed text-slate-400 dark:text-slate-500" : ""}`}
                    style={{ backgroundImage: locked ? "none" : CHEVRON }}>
                    {UNIT_FLOORS.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                  {/* Built up area */}
                  <div className="flex min-w-0 items-center">
                    <input value={row.areaFrom ?? ""} onChange={e => onRow(i, { areaFrom: e.target.value })}
                      placeholder="144" aria-label={`Row ${i + 1} built up area from`}
                      className={`${CELL} tabular-nums${missingFrom ? warn : ""}`} />
                    <span className="shrink-0 px-0.5 text-xs text-slate-300 dark:text-slate-600">to</span>
                    <input value={row.areaTo ?? ""} onChange={e => onRow(i, { areaTo: e.target.value })}
                      placeholder="optional" aria-label={`Row ${i + 1} built up area to`}
                      className={`${CELL} tabular-nums`} />
                  </div>
                  {/* Garden / Terrace — only on Ground or Roof */}
                  {hasExtra && (
                    <input
                      value={extraVal}
                      onChange={e => onRow(i, floor === "Ground" ? { gardenArea: e.target.value } : { terraceArea: e.target.value })}
                      placeholder={`${extraLabel} *`} aria-label={`Row ${i + 1} ${extraLabel.toLowerCase()} area`}
                      className={`${CELL} tabular-nums${missingExtra ? warn : ""}`} />
                  )}
                </>
              )}

              {/* Starting price */}
              <input value={row.startingPrice} onChange={e => onRow(i, { startingPrice: e.target.value })}
                placeholder="8,900,000" aria-label={`Row ${i + 1} starting price`}
                className={`${CELL} tabular-nums${missingPrice ? warn : ""}`} />

              <button type="button" onClick={() => onRemove(i)} aria-label={`Remove row ${i + 1}`}
                className="mr-1.5 grid h-7 w-7 place-items-center rounded-lg text-slate-300 transition hover:bg-rose-50 hover:text-rose-500 dark:text-slate-600 dark:hover:bg-rose-950 dark:hover:text-rose-400">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}

      <button type="button" onClick={onAdd}
        className="flex w-full items-center gap-1.5 border-t border-[#DCE9E6] px-3 py-2.5 text-xs font-semibold text-[#0B4F4B] transition hover:bg-[#F5F8F7] dark:border-slate-700 dark:text-[#8FD4C6] dark:hover:bg-slate-800">
        <Plus className="h-3.5 w-3.5" /> Add unit type
      </button>
    </div>
  );
}

/** Read-only table used in history and performance views. */
export function UnitTableView({ rows, compact }: { rows: UnitRow[]; compact?: boolean }) {
  const visible = rows.filter(unitRowHasContent);
  if (visible.length === 0) return null;
  const pad = compact ? "px-2.5 py-1.5" : "px-3 py-2";
  return (
    <div className="overflow-x-auto rounded-xl border border-[#DCE9E6] dark:border-slate-700">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-[#F5F8F7] text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <th className={`${pad} text-left`}>Unit Type</th>
            <th className={`${pad} text-left`}>Floor</th>
            <th className={`${pad} text-left`}>Built up area</th>
            <th className={`${pad} text-left`}>Land</th>
            <th className={`${pad} text-left`}>Garden / Terrace</th>
            <th className={`${pad} text-left`}>Starting Price</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((r, i) => {
            const villa = isVillaType(r.unitType);
            const extra = extraArea(r);
            return (
              <tr key={i} className="border-t border-[#DCE9E6] dark:border-slate-700">
                <td className={`${pad} font-medium text-slate-800 dark:text-slate-100`}>{r.unitType || "—"}</td>
                <td className={`${pad} text-slate-600 dark:text-slate-300`}>{villa ? "—" : (r.floor ?? "Typical")}</td>
                <td className={`${pad} tabular-nums text-slate-600 dark:text-slate-300`}>{formatArea(r) || "—"}</td>
                <td className={`${pad} tabular-nums text-slate-600 dark:text-slate-300`}>{villa ? (r.landArea || "—") : "—"}</td>
                <td className={`${pad} tabular-nums text-slate-600 dark:text-slate-300`}>
                  {villa
                    ? (r.gardenArea || "—")
                    : extra?.value
                      ? <><span className="text-slate-400">{extra.label} </span>{extra.value}</>
                      : "—"}
                </td>
                <td className={`${pad} tabular-nums font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]`}>{r.startingPrice || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
