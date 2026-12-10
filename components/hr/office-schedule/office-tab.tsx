"use client";

import { useEffect, useState } from "react";
import { getPosition, isShortMapsLink, loadOffice, parseCoordinates, saveOffice, type GeoFailure } from "@/lib/office-location";
import { Check, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

/* ── Office location ── */
const inputClass = "w-full rounded-xl border border-brand-100 bg-transparent px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-700 dark:border-slate-700";

export function OfficeTab() {
  const [name, setName] = useState("");
  const [radius, setRadius] = useState("150");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [link, setLink] = useState("");
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [isSet, setIsSet] = useState(false);

  useEffect(() => {
    const saved = loadOffice();
    setName(saved.name);
    setRadius(saved.radius);
    if (saved.mapsLink) setLink(saved.mapsLink);
    if (saved.lat !== undefined && saved.lng !== undefined) {
      setLat(String(saved.lat));
      setLng(String(saved.lng));
      setIsSet(true);
    }
  }, []);

  function readLink(value: string) {
    setLink(value);
    if (!value.trim()) return setMessage(null);
    const found = parseCoordinates(value);
    if (found) {
      setLat(found.lat.toFixed(6));
      setLng(found.lng.toFixed(6));
      setAccuracy(null);
      setMessage({ tone: "ok", text: "Coordinates found in the link. Check the point on the map, then save." });
    } else if (isShortMapsLink(value)) {
      setMessage({ tone: "error", text: "Short links hide the location. Open the link, then copy the full address from the browser's address bar and paste that here." });
    } else {
      setMessage({ tone: "error", text: "No coordinates found. Paste the full Google Maps link of the pinned office, or type latitude and longitude." });
    }
  }

  async function useHere() {
    setBusy(true);
    setMessage(null);
    try {
      const fix = await getPosition();
      setLat(fix.lat.toFixed(6));
      setLng(fix.lng.toFixed(6));
      setAccuracy(fix.accuracy);
      setMessage({ tone: "ok", text: "Location read. Check it on the map, then save." });
    } catch (failure) {
      const reason = failure as GeoFailure;
      setMessage({ tone: "error", text: reason === "denied" ? "Location is turned off for this site. Allow it in the browser, or type the coordinates." : "Could not read your location. Type the coordinates instead." });
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const latitude = Number(lat);
    const longitude = Number(lng);
    const metres = Number(radius);
    if (!name.trim()) return setMessage({ tone: "error", text: "Enter a name for the office." });
    if (lat.trim() === "" || lng.trim() === "" || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return setMessage({ tone: "error", text: "Enter valid coordinates, for example 29.9285 and 30.9188." });
    if (!Number.isFinite(metres) || metres < 20 || metres > 2000) return setMessage({ tone: "error", text: "Radius must be between 20 and 2000 metres." });
    saveOffice({ name: name.trim(), radius: String(Math.round(metres)), lat: latitude, lng: longitude, mapsLink: link.trim() || undefined });
    setIsSet(true);
    setMessage({ tone: "ok", text: "Saved. Check-in now uses this location." });
  }

  const hasPoint = lat.trim() !== "" && lng.trim() !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));

  return (
    <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3 border-b border-brand-100 px-6 py-5 dark:border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">Office location</h2>
          <p className="mt-0.5 text-sm text-slate-500">Employees can check in only within this radius of the office.</p>
        </div>
        <Badge tone={isSet ? "success" : "warning"}>{isSet ? "Set" : "Not set"}</Badge>
      </div>

      <div className="space-y-5 p-6">
        <div>
          <label htmlFor="office-name" className="mb-1.5 block text-sm font-medium">Office name</label>
          <input id="office-name" className={inputClass} value={name} onChange={e => { setName(e.target.value); setMessage(null); }} placeholder="B Investment HQ, 6th of October" />
        </div>

        <div className="rounded-2xl border border-brand-100 bg-brand-25 p-4 dark:border-slate-800 dark:bg-slate-800/60">
          <p className="text-sm font-medium">Where is the office?</p>
          <p className="mt-0.5 text-xs text-slate-500">Stand inside the office and tap the button, or type the coordinates from Google Maps (right-click the office, then click the numbers to copy).</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button onClick={useHere} disabled={busy} className="bg-brand-700 text-white hover:bg-brand-800">
              <MapPin className="h-4 w-4" />{busy ? "Reading location…" : "Use my current location"}
            </Button>
            {name.trim() && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name.trim())}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">Find this address on Google Maps</a>}
          </div>
          <div className="mt-4">
            <label htmlFor="office-link" className="mb-1.5 block text-sm font-medium">Or paste a Google Maps link</label>
            <input id="office-link" className={inputClass} value={link} onChange={e => readLink(e.target.value)} placeholder="https://www.google.com/maps/place/…  or  29.9285, 30.9188" />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="office-lat" className="mb-1.5 block text-sm font-medium">Latitude</label>
              <input id="office-lat" inputMode="decimal" className={inputClass} value={lat} onChange={e => { setLat(e.target.value); setMessage(null); }} placeholder="29.9285" />
            </div>
            <div>
              <label htmlFor="office-lng" className="mb-1.5 block text-sm font-medium">Longitude</label>
              <input id="office-lng" inputMode="decimal" className={inputClass} value={lng} onChange={e => { setLng(e.target.value); setMessage(null); }} placeholder="30.9188" />
            </div>
          </div>
          {accuracy !== null && <p className="mt-2 text-xs text-slate-500">Device accuracy about {Math.round(accuracy)} m. Indoors it can be weaker, so a larger radius may help.</p>}
          {hasPoint && <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">Check this point on Google Maps</a>}
        </div>

        <div className="max-w-xs">
          <label htmlFor="office-radius" className="mb-1.5 block text-sm font-medium">Allowed radius (metres)</label>
          <input id="office-radius" inputMode="numeric" className={inputClass} value={radius} onChange={e => { setRadius(e.target.value.replace(/[^0-9]/g, "")); setMessage(null); }} placeholder="150" />
          <p className="mt-1 text-xs text-slate-400">150 m works for most buildings.</p>
        </div>

        {message && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${message.tone === "ok" ? "bg-brand-50 text-brand-800 dark:bg-brand-800 dark:text-brand-100" : "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200"}`}>{message.text}</p>}
      </div>

      <div className="border-t border-brand-100 px-6 py-4 dark:border-slate-800">
        <Button onClick={save} className="bg-brand-700 text-white hover:bg-brand-800"><Check className="h-4 w-4" />Save office location</Button>
        <span className="ml-3 text-xs text-slate-400">Demo only: saved in this browser.</span>
      </div>
    </div>
  );
}
