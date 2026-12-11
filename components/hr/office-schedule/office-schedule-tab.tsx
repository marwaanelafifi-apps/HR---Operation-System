"use client";

import { useEffect, useState } from "react";
import { SaveBar } from "@/components/admin/shared/save-bar";
import { useUnsavedGuard } from "@/components/admin/shared/unsaved-guard";
import { Skeleton } from "@/components/ui/skeleton";
import { loadOffice, saveOffice } from "@/lib/office-location";
import { DEFAULT_SCHEDULE, loadWorkSchedule, saveWorkSchedule } from "@/lib/work-schedule";
import {
  mergeSchedule, officeError, sameOffice, sameSchedule, scheduleEdits, type OfficeForm, type ScheduleEdits,
} from "@/lib/office-schedule-form";
import { OfficeSection } from "./office-section";
import { ScheduleSections } from "./schedule-sections";

const EMPTY_OFFICE: OfficeForm = { name: "", radius: "150", lat: "", lng: "", link: "" };

function readOffice(): OfficeForm {
  const o = loadOffice();
  return { name: o.name, radius: o.radius, lat: o.lat !== undefined ? String(o.lat) : "", lng: o.lng !== undefined ? String(o.lng) : "", link: o.mapsLink ?? "" };
}

/**
 * HR › Office & Schedule. One save model for the whole tab: edits stay local, the sticky bar
 * shows when anything changed (Save / Discard), leaving the tab or the page asks first.
 * Holidays are not part of this save (the Holidays tab owns them).
 */
export function OfficeScheduleTab() {
  const [loaded, setLoaded] = useState(false);
  const [office, setOffice] = useState<OfficeForm>(EMPTY_OFFICE);
  const [officeBase, setOfficeBase] = useState<OfficeForm>(EMPTY_OFFICE);
  const [edits, setEdits] = useState<ScheduleEdits>(scheduleEdits(DEFAULT_SCHEDULE));
  const [editsBase, setEditsBase] = useState<ScheduleEdits>(scheduleEdits(DEFAULT_SCHEDULE));
  const [error, setError] = useState<string | undefined>();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const o = readOffice(); setOffice(o); setOfficeBase(o);
    const s = scheduleEdits(loadWorkSchedule()); setEdits(s); setEditsBase(s);
    setLoaded(true);
  }, []);

  const officeDirty = !sameOffice(office, officeBase);
  const scheduleDirty = !sameSchedule(edits, editsBase);
  const dirty = officeDirty || scheduleDirty;
  useUnsavedGuard(dirty);

  // Closing or reloading the browser tab with unsaved edits asks first (the browser's own prompt).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => { if (!saved) return; const t = window.setTimeout(() => setSaved(false), 2500); return () => window.clearTimeout(t); }, [saved]);

  function save() {
    if (officeDirty) {
      const problem = officeError(office);
      if (problem) { setError(`Office location: ${problem}`); return; }
      saveOffice({ name: office.name.trim(), radius: String(Math.round(Number(office.radius))), lat: Number(office.lat), lng: Number(office.lng), mapsLink: office.link.trim() || undefined });
      setOfficeBase(office);
    }
    if (scheduleDirty) {
      saveWorkSchedule(mergeSchedule(loadWorkSchedule(), edits));
      setEditsBase(edits);
    }
    setError(undefined);
    setSaved(true);
  }

  function discard() {
    setOffice(officeBase);
    setEdits(editsBase);
    setError(undefined);
  }

  if (!loaded) return <div className="space-y-3" aria-busy="true" aria-label="Loading office settings"><Skeleton className="h-64 w-full" /><Skeleton className="h-80 w-full" /></div>;

  const parts = [officeDirty && "office location", scheduleDirty && "schedule"].filter(Boolean).join(" and ");

  return (
    <div className="space-y-5">
      <OfficeSection form={office} set={patch => { setOffice(f => ({ ...f, ...patch })); setError(undefined); }}
        isSet={officeBase.lat !== "" && officeBase.lng !== ""} error={error} />
      <ScheduleSections edits={edits} set={next => { setEdits(next); setError(undefined); }} />
      <SaveBar dirty={dirty} saved={saved} error={error} onSave={save} onDiscard={discard}
        note={parts ? `${parts.charAt(0).toUpperCase()}${parts.slice(1)} changed. Attendance and Finance use the saved version.` : undefined} />
    </div>
  );
}
