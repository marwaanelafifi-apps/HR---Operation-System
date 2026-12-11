"use client";

import { useEffect, useRef, useState } from "react";
import { startMeeting, updateLiveLocation, type VisitRequest } from "@/lib/requests-store";
import { readAttendanceRecord, writeAttendanceRecord } from "@/lib/attendance-store";
import { postLiveLocation } from "@/lib/live-location";
import { useIdentity } from "@/components/identity-context";

/** Live GPS tracking for the signed-in employee's started meetings (one watch per meeting). */
export function useLiveTracking(visits: VisitRequest[]) {
  const { employeeId } = useIdentity();
  const [gpsLost, setGpsLost] = useState(false);
  // watchId per meeting id
  const watchRefs = useRef<Record<string, number>>({});

  // Begin live GPS tracking for a meeting; dedupes so one watch per meeting.
  function beginWatch(visitId: string) {
    if (!navigator.geolocation || watchRefs.current[visitId] !== undefined) return;
    const push = (pos: GeolocationPosition) => {
      setGpsLost(false);
      updateLiveLocation(visitId, pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
      void postLiveLocation(visitId, pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
    };
    const watchId = navigator.geolocation.watchPosition(
      push,
      err => { if (err.code === err.PERMISSION_DENIED || err.code === err.POSITION_UNAVAILABLE) setGpsLost(true); },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    // Periodic fallback: some browsers throttle watchPosition; poll every 10s to keep relay fresh
    const intervalId = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(push, () => {}, { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 });
    }, 10000);
    watchRefs.current[visitId] = watchId;
    (watchRefs.current as Record<string, unknown>)[`${visitId}_interval`] = intervalId;
  }

  // On mount / when visits load, resume tracking any meeting already started (survives page reloads).
  useEffect(() => {
    visits.filter(v => v.startedAt && !v.closed).forEach(v => beginWatch(v.id));
  }, [visits]);

  // Stop all watches + intervals on unmount
  useEffect(() => {
    const refs = watchRefs.current as Record<string, unknown>;
    return () => {
      Object.entries(refs).forEach(([key, val]) => {
        if (key.endsWith("_interval")) window.clearInterval(val as number);
        else navigator.geolocation?.clearWatch(val as number);
      });
    };
  }, []);

  const hasLiveMeeting = visits.some(v => v.startedAt && !v.closed);

  async function handleStart(v: VisitRequest) {
    if (!navigator.geolocation) { startMeeting(v.id); beginWatch(v.id); return; }

    // Capture GPS at meeting start
    let startLoc: { lat: number; lng: number; accuracy?: number } | undefined;
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000 })
      );
      startLoc = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
    } catch { /* GPS unavailable */ }

    startMeeting(v.id, startLoc);

    // If the employee hasn't checked in yet, record a field check-in from the meeting location
    const todayRecord = readAttendanceRecord();
    if (!todayRecord.checkIn) {
      try {
        const pos = startLoc
          ? { coords: { latitude: startLoc.lat, longitude: startLoc.lng, accuracy: startLoc.accuracy } } as GeolocationPosition
          : await new Promise<GeolocationPosition>((resolve, reject) =>
              navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000 })
            );
        writeAttendanceRecord({
          ...todayRecord,
          checkIn: {
            at: new Date().toISOString(),
            employeeId,
            distance: null,
            accuracy: pos.coords.accuracy,
            waived: false,
            kind: "field",
            meetingId: v.id,
            meetingZone: v.zone,
            projectName: v.projectName,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          },
        });
      } catch {
        // GPS unavailable — record field check-in without coordinates
        writeAttendanceRecord({
          ...todayRecord,
          checkIn: {
            at: new Date().toISOString(),
            employeeId,
            distance: null,
            accuracy: null,
            waived: true,
            kind: "field",
            meetingId: v.id,
            meetingZone: v.zone,
            projectName: v.projectName,
          },
        });
      }
    }

    beginWatch(v.id);
  }

  function stopWatch(visitId: string) {
    const wid = watchRefs.current[visitId];
    if (wid !== undefined) {
      navigator.geolocation?.clearWatch(wid);
      delete watchRefs.current[visitId];
    }
  }

  return { gpsLost, hasLiveMeeting, handleStart, stopWatch };
}
