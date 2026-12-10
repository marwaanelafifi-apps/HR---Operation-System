"use client";

import { uid } from "@/lib/ids";
import { useState } from "react";
import { Check, MapPin, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { zones as defaultZones } from "@/lib/mock-data";

/* ── Zones ── */
export function ZonesTab() {
  const [zones, setZones] = useState(defaultZones);
  const [adding, setAdding] = useState(false);
  const [newZone, setNewZone] = useState("");
  const [saved, setSaved] = useState(false);

  const add = () => {
    if (!newZone.trim()) return;
    setZones([...zones, { id: uid("z"), name: newZone.trim(), active: true }]);
    setNewZone("");
    setAdding(false);
    setSaved(false);
  };

  const toggle = (id: string) => setZones(zones.map(z => z.id === id ? { ...z, active: !z.active } : z));
  const remove = (id: string) => setZones(zones.filter(z => z.id !== id));

  return (
    <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-brand-100 px-6 py-5 dark:border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">Meeting zones</h2>
          <p className="mt-0.5 text-sm text-slate-500">Zones available in the outside meeting request form.</p>
        </div>
        <div className="flex gap-2">
          {!adding && (
            <Button onClick={() => setAdding(true)} className="bg-brand-700 text-white hover:bg-brand-800">
              <Plus className="h-4 w-4" /> Add zone
            </Button>
          )}
        </div>
      </div>

      {adding && (
        <div className="flex items-center gap-3 border-b border-brand-100 bg-brand-25 px-6 py-4 dark:border-slate-800 dark:bg-slate-800">
          <MapPin className="h-4 w-4 shrink-0 text-brand-700" />
          <input
            autoFocus
            value={newZone}
            onChange={e => setNewZone(e.target.value)}
            onKeyDown={e => e.key === "Enter" && add()}
            placeholder="e.g. Sheikh Zayed"
            className="flex-1 rounded-xl border border-brand-100 bg-white px-3.5 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900"
          />
          <Button onClick={add} className="bg-brand-700 text-white hover:bg-brand-800"><Check className="h-4 w-4" /></Button>
          <Button variant="outline" onClick={() => { setAdding(false); setNewZone(""); }}><X className="h-4 w-4" /></Button>
        </div>
      )}

      <div className="divide-y divide-brand-100 dark:divide-slate-800">
        {zones.map(zone => (
          <div key={zone.id} className="flex items-center gap-4 px-6 py-4">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-brand-50 dark:bg-brand-800">
              <MapPin className="h-4 w-4 text-brand-700 dark:text-brand-300" />
            </div>
            <span className="flex-1 text-sm font-medium text-slate-900 dark:text-white">{zone.name}</span>
            <Badge tone={zone.active ? "success" : "default"}>{zone.active ? "Active" : "Inactive"}</Badge>
            <button
              onClick={() => toggle(zone.id)}
              className="text-xs font-semibold text-slate-500 hover:text-brand-700 dark:hover:text-brand-300"
            >
              {zone.active ? "Disable" : "Enable"}
            </button>
            <button onClick={() => remove(zone.id)} className="text-slate-300 hover:text-rose-500 dark:text-slate-600">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="border-t border-brand-100 px-6 py-4 dark:border-slate-800">
        <Button
          onClick={() => setSaved(true)}
          className="bg-brand-700 text-white hover:bg-brand-800"
        >
          {saved ? <><Check className="h-4 w-4" /> Saved</> : "Save changes"}
        </Button>
        <span className="ml-3 text-xs text-slate-400">Demo only — changes persist in this session.</span>
      </div>
    </div>
  );
}
