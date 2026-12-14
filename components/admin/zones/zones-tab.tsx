"use client";

import { useState } from "react";
import { Info, MapPin, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/ui/section";
import { Switch } from "@/components/ui/switch";
import { uid } from "@/lib/ids";
import { zones as defaultZones } from "@/lib/mock-data";

/**
 * Meeting zones. Prototype: this list lives in the page only. It resets on reload and the
 * meeting forms still use the default list; saving zones is available after the backend phase.
 */
export function ZonesTab() {
  const [zones, setZones] = useState(defaultZones);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);

  function add(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) { setError("Enter a zone name."); return; }
    if (zones.some(z => z.name.toLowerCase() === n.toLowerCase())) { setError(`"${n}" is already in the list.`); return; }
    setZones([...zones, { id: uid("z"), name: n, active: true }]);
    setName(""); setError("");
  }

  return (
    <Section title="Meeting zones" description={`${zones.filter(z => z.active).length} of ${zones.length} zones offered`}>
      <p className="mb-4 flex gap-2 text-sm text-info-700 dark:text-blue-300"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>Preview only: changes here reset when you reload, and the meeting forms keep using the default list. Saving zones is available after the backend phase.</span>
      </p>

      <form onSubmit={add} className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="w-full sm:max-w-xs">
          <Input value={name} onChange={e => { setName(e.target.value); setError(""); }} placeholder="e.g. Sheikh Zayed" aria-label="New zone name"
            aria-invalid={!!error} aria-describedby={error ? "zone-error" : undefined} className="text-base sm:text-sm" />
          {error && <p id="zone-error" className="mt-1 text-xs text-danger-700 dark:text-rose-300">{error}</p>}
        </div>
        <Button type="submit"><Plus className="h-4 w-4" aria-hidden /> Add zone</Button>
      </form>

      {zones.length === 0 ? (
        <EmptyState icon={<MapPin className="h-8 w-8" aria-hidden />} title="No zones" description="Add the areas salespeople meet clients in." />
      ) : (
        <ul className="-mx-4 divide-y divide-border border-y border-border last:-mb-4 last:border-b-0">
          {zones.map(z => (
            <li key={z.id} className="flex items-center gap-3 px-4 py-2.5">
              <MapPin className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-primary"><bdi>{z.name}</bdi></span>
              <span className="text-xs text-muted">{z.active ? "Offered" : "Hidden"}</span>
              <Switch checked={z.active} onCheckedChange={v => setZones(zones.map(x => x.id === z.id ? { ...x, active: v } : x))} aria-label={`Offer ${z.name}`} />
              <Button variant="ghost" size="icon" className="h-9 w-9 text-muted hover:text-danger-700" onClick={() => setDeleting(z)} aria-label={`Delete ${z.name}`}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={o => { if (!o) setDeleting(null); }}
        title={`Delete ${deleting?.name ?? "this zone"}?`}
        description="It leaves this list. Past meetings in this zone keep their zone name."
        confirmLabel="Delete zone"
        variant="danger"
        onConfirm={() => { if (deleting) setZones(zones.filter(z => z.id !== deleting.id)); setDeleting(null); }}
      />
    </Section>
  );
}
