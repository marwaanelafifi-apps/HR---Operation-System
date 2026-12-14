"use client";

import { useEffect, useMemo, useState } from "react";
import { Megaphone, Plus } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { deleteAnnouncement, loadAnnouncements, onAnnouncementsChanged, togglePin, type Announcement } from "@/lib/announcements-store";
import { audienceLabel, canDeleteAnnouncement, canPinAnnouncements, canPostAnnouncements, isForMe, sortAnnouncements } from "@/lib/announcements-view";
import { loadDepartments, onDepartmentsChanged, type Department } from "@/lib/departments-store";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { AnnouncementCard } from "@/components/announcements/announcement-card";
import { ComposeDialog } from "@/components/announcements/compose-dialog";

/**
 * Announcements. Standalone at /announcements (own page header, opens on "For me"); embedded in
 * HR › Announcements (no header of its own, opens on "All").
 */
export function AnnouncementsWorkspace({ embedded = false }: { embedded?: boolean }) {
  const identity = useIdentity();
  const { employeeId, employeeName, employeeRole } = identity;
  // Phase 6d A6: CEO / Owner, Operations Admin and HR roles post, pin and delete any post; authors delete their own.
  const CAN_POST = canPostAnnouncements(employeeRole);
  const canPin = canPinAnnouncements(employeeRole);
  const [all, setAll] = useState<Announcement[]>([]);
  const [depts, setDepts] = useState<Department[]>([]);
  const [people, setPeople] = useState<Employee[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [composing, setComposing] = useState(false);
  const [view, setView] = useState<"mine" | "all">(embedded ? "all" : "mine");
  const [deleting, setDeleting] = useState<Announcement | null>(null);

  useEffect(() => {
    const refreshA = () => setAll(loadAnnouncements());
    const refreshD = () => setDepts(loadDepartments());
    refreshA(); refreshD(); setPeople(loadEmployees()); setLoaded(true);
    const u1 = onAnnouncementsChanged(refreshA);
    const u2 = onDepartmentsChanged(refreshD);
    return () => { u1(); u2(); };
  }, []);

  const mine = useMemo(() => all.filter(a => isForMe(a, depts, employeeId)), [all, depts, employeeId]);
  const shown = sortAnnouncements(view === "mine" ? mine : all);
  const newButton = CAN_POST && <Button onClick={() => setComposing(true)}><Plus aria-hidden className="h-4 w-4" /> New announcement</Button>;

  return (
    <div className={embedded ? "space-y-4" : "space-y-4 pb-8"}>
      {!embedded && (
        <PageHeader title="Announcements"
          description={mine.length > 0 ? `${mine.length} announcement${mine.length === 1 ? "" : "s"} for you.` : "Company news and notices."}
          actions={newButton} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={view} onValueChange={v => setView(v as "mine" | "all")}>
          <TabsList aria-label="Which announcements">
            <TabsTrigger value="mine" aria-controls="announcements-results" className="gap-1.5">For me <span className="tabular-nums text-muted">{mine.length}</span></TabsTrigger>
            <TabsTrigger value="all" aria-controls="announcements-results" className="gap-1.5">All <span className="tabular-nums text-muted">{all.length}</span></TabsTrigger>
          </TabsList>
        </Tabs>
        {embedded && newButton}
      </div>

      <section id="announcements-results" aria-label="Announcements">
      {!loaded ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading announcements"><Skeleton className="h-28 w-full" /><Skeleton className="h-28 w-full" /></div>
      ) : shown.length === 0 ? (
        <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<Megaphone className="h-8 w-8" aria-hidden />}
          title={view === "mine" && all.length > 0 ? "Nothing addressed to you" : "No announcements yet"}
          description={CAN_POST ? "Post one to everyone, a department or chosen people." : "Check back soon."}
          action={newButton || undefined} />
      ) : (
        <div className="max-w-3xl space-y-3">
          {shown.map(ann => (
            <AnnouncementCard key={ann.id} ann={ann} audience={audienceLabel(ann, depts, people)} canPin={canPin} canDelete={canDeleteAnnouncement(ann, identity)}
              onDelete={() => setDeleting(ann)} onPin={() => togglePin(ann.id)} />
          ))}
        </div>
      )}
      </section>

      <ComposeDialog open={composing} onOpenChange={setComposing} depts={depts} people={people} postedBy={employeeName} postedById={employeeId} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={o => { if (!o) setDeleting(null); }}
        title="Delete this announcement?"
        description={deleting ? `"${deleting.title}" disappears from Home and Announcements for everyone it was sent to. This cannot be undone.` : ""}
        confirmLabel="Delete announcement"
        onConfirm={() => { if (deleting) deleteAnnouncement(deleting.id); setDeleting(null); }}
      />
    </div>
  );
}
