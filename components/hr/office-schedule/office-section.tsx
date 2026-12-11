"use client";

import { useState } from "react";
import { ExternalLink, LocateFixed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { getPosition, isShortMapsLink, parseCoordinates, type GeoFailure } from "@/lib/office-location";
import type { OfficeForm } from "@/lib/office-schedule-form";
import { cn } from "@/lib/utils";

type Note = { tone: "ok" | "error"; text: string } | null;

/**
 * Office location (controlled by the Office & Schedule tab, which saves it). Location is read
 * only when the person asks, and the copy never claims more than the reading shows.
 */
export function OfficeSection({ form, set, isSet, error }: {
  form: OfficeForm;
  set: (patch: Partial<OfficeForm>) => void;
  isSet: boolean;
  error?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [note, setNote] = useState<Note>(null);

  function readLink(value: string) {
    set({ link: value });
    if (!value.trim()) return setNote(null);
    const found = parseCoordinates(value);
    if (found) {
      set({ link: value, lat: found.lat.toFixed(6), lng: found.lng.toFixed(6) });
      setAccuracy(null);
      setNote({ tone: "ok", text: "Coordinates found in the link. Check the point on the map, then save." });
    } else if (isShortMapsLink(value)) {
      setNote({ tone: "error", text: "Short links hide the location. Open the link, then copy the full address from the browser's address bar and paste that here." });
    } else {
      setNote({ tone: "error", text: "No coordinates found. Paste the full Google Maps link of the pinned office, or type latitude and longitude." });
    }
  }

  async function useHere() {
    setBusy(true);
    setNote(null);
    try {
      const fix = await getPosition();
      set({ lat: fix.lat.toFixed(6), lng: fix.lng.toFixed(6) });
      setAccuracy(fix.accuracy);
      setNote({ tone: "ok", text: "Location read. Check it on the map, then save." });
    } catch (failure) {
      const reason = failure as GeoFailure;
      setNote({ tone: "error", text: reason === "denied" ? "Location is turned off for this site. Allow it in the browser, or type the coordinates." : "Could not read your location. Type the coordinates instead." });
    } finally {
      setBusy(false);
    }
  }

  const hasPoint = form.lat.trim() !== "" && form.lng.trim() !== "" && Number.isFinite(Number(form.lat)) && Number.isFinite(Number(form.lng));

  return (
    <section aria-labelledby="office-heading" className="rounded-lg border border-border bg-surface-card shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div>
          <h2 id="office-heading" className="text-base font-semibold text-primary">Office location</h2>
          <p className="mt-0.5 text-pretty text-sm text-secondary">Check-in works only within this distance of the office.</p>
        </div>
        <Badge tone={isSet ? "success" : "warning"}>{isSet ? "Location set" : "No coordinates yet: check-in can't verify location"}</Badge>
      </div>

      <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-2">
        <FormField label="Office name" htmlFor="office-name" className="lg:col-span-2">
          <Input id="office-name" value={form.name} onChange={e => set({ name: e.target.value })} dir="auto" />
        </FormField>

        <div className="space-y-4 lg:col-span-2">
          <div>
            <p className="text-sm font-medium text-primary">Where is the office?</p>
            <p className="mt-0.5 max-w-[72ch] text-sm text-secondary">Stand inside the office and use your location, paste a Google Maps link, or type the coordinates (right-click the office in Google Maps, then click the numbers to copy them).</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={useHere} disabled={busy}>
              <LocateFixed aria-hidden className="h-4 w-4" />{busy ? "Reading location…" : "Use my current location"}
            </Button>
            {form.name.trim() && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(form.name.trim())}`} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm font-semibold text-link hover:text-link-hover hover:underline">
                Find this address on Google Maps <ExternalLink aria-hidden className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          <FormField label="Google Maps link" htmlFor="office-link" help="A full link, or the two numbers, e.g. 29.9285, 30.9188.">
            <Input id="office-link" value={form.link} onChange={e => readLink(e.target.value)} inputMode="url" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Latitude" htmlFor="office-lat">
              <Input id="office-lat" inputMode="decimal" value={form.lat} onChange={e => set({ lat: e.target.value })} className="tabular-nums" />
            </FormField>
            <FormField label="Longitude" htmlFor="office-lng">
              <Input id="office-lng" inputMode="decimal" value={form.lng} onChange={e => set({ lng: e.target.value })} className="tabular-nums" />
            </FormField>
          </div>
          {accuracy !== null && <p className="text-sm text-secondary">Device accuracy about {Math.round(accuracy)} m. Indoors it can be weaker, so a larger radius may help.</p>}
          {hasPoint && (
            <a href={`https://www.google.com/maps?q=${form.lat},${form.lng}`} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm font-semibold text-link hover:text-link-hover hover:underline">
              Check this point on Google Maps <ExternalLink aria-hidden className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        <FormField label="Allowed distance (metres)" htmlFor="office-radius" help="Between 20 and 2000. 150 m works for most buildings.">
          <Input id="office-radius" inputMode="numeric" value={form.radius} onChange={e => set({ radius: e.target.value.replace(/[^0-9]/g, "") })} className="max-w-[10rem] tabular-nums" />
        </FormField>

        {(error || note) && (
          <p role="status" className={cn("rounded-md px-3 py-2 text-sm lg:col-span-2",
            error || note?.tone === "error" ? "bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-200" : "bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200")}>
            {error ?? note?.text}
          </p>
        )}
      </div>
    </section>
  );
}
