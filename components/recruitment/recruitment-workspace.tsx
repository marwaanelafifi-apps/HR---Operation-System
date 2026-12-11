"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { loadApplications, loadLinks, onApplicationsChanged, type ApplicationLink, type JobApplication } from "@/lib/job-applications-store";
import {
  DEFAULT_APPLICATION_SORT, EMPTY_APPLICATION_FILTERS, adjacentIn, navigationOrder, type ApplicationFilters, type ApplicationSort,
} from "@/lib/recruitment";
import { ApplicationsView, type ApplicationsViewMode } from "./applications-view";
import { LinksTab } from "./links-tab";
import { ApplicationDetail } from "./application-detail";

const APP_PARAM = "application";

function urlWith(id: string | null): string {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set(APP_PARAM, id); else url.searchParams.delete(APP_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Recruitment (HR › Recruitment). The open application lives in the URL
 * (`/hr?tab=recruitment&application=<id>`), so it survives a refresh, can be shared, and
 * the browser Back button returns to the list.
 */
export function JobApplicationsWorkspace() {
  const [apps, setApps] = useState<JobApplication[]>([]);
  const [links, setLinks] = useState<ApplicationLink[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<"applications" | "links">("applications");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Kept here (not in the list) so Back from an application returns to the same filtered view.
  const [filters, setFilters] = useState<ApplicationFilters>(EMPTY_APPLICATION_FILTERS);
  const [view, setView] = useState<ApplicationsViewMode>("list");
  const [sort, setSort] = useState<ApplicationSort>(DEFAULT_APPLICATION_SORT);
  // Whether the open detail was pushed by this page (then Back = history.back()).
  const [pushed, setPushed] = useState(false);

  const reload = useCallback(() => {
    setApps(loadApplications());
    setLinks(loadLinks());
    setLoaded(true);
  }, []);

  useEffect(() => { reload(); return onApplicationsChanged(reload); }, [reload]);

  // Read ?application= on load and whenever the browser moves through history.
  useEffect(() => {
    const read = () => { setSelectedId(new URLSearchParams(window.location.search).get(APP_PARAM)); setPushed(false); };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const open = useCallback((app: JobApplication) => {
    window.history.pushState(null, "", urlWith(app.id));
    setSelectedId(app.id);
    setPushed(true);
    window.scrollTo({ top: 0 });
  }, []);

  const back = useCallback(() => {
    if (pushed) { window.history.back(); return; }
    window.history.replaceState(null, "", urlWith(null));
    setSelectedId(null);
  }, [pushed]);

  const selected = selectedId ? apps.find(a => a.id === selectedId) : undefined;

  // Previous / Next move through the list exactly as it is filtered and sorted. Moving replaces
  // the history entry, so Back still returns to the list in one step.
  const order = useMemo(() => navigationOrder(apps, filters, sort, view), [apps, filters, sort, view]);
  const go = useCallback((app: JobApplication) => {
    window.history.replaceState(null, "", urlWith(app.id));
    setSelectedId(app.id);
    window.scrollTo({ top: 0 });
  }, []);

  // A deleted (or unknown) application drops back to the list.
  useEffect(() => {
    if (loaded && selectedId && !selected) {
      window.history.replaceState(null, "", urlWith(null));
      setSelectedId(null);
    }
  }, [loaded, selectedId, selected]);

  if (selected) {
    const nav = adjacentIn(order, selected.id);
    return <ApplicationDetail app={selected} onBack={back} nav={{ ...nav, onGo: go }} />;
  }

  return (
    <Tabs value={tab} onValueChange={v => setTab(v as typeof tab)} className="space-y-5">
      <TabsList aria-label="Recruitment">
        <TabsTrigger value="applications">Applications <span className="ml-1.5 tabular-nums text-muted">{apps.length}</span></TabsTrigger>
        <TabsTrigger value="links">Application links <span className="ml-1.5 tabular-nums text-muted">{links.length}</span></TabsTrigger>
      </TabsList>
      <TabsContent value="applications" className="mt-0">
        <ApplicationsView apps={apps} links={links} loaded={loaded} onOpen={open} onShowLinks={() => setTab("links")}
          filters={filters} setFilters={setFilters} view={view} setView={setView} sort={sort} setSort={setSort} />
      </TabsContent>
      <TabsContent value="links" className="mt-0">
        <LinksTab links={links} apps={apps} loaded={loaded} />
      </TabsContent>
    </Tabs>
  );
}
