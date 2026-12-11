"use client";

import { useState } from "react";
import { BellRing, ChevronDown, ChevronUp, Pin, PinOff, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtDateGB, fmtTimeShort } from "@/lib/format";
import type { Announcement } from "@/lib/announcements-store";
import { cn } from "@/lib/utils";

/** One post: who it is for, who posted it and when, the message (long ones fold). */
export function AnnouncementCard({ ann, audience, canPin, canDelete, onDelete, onPin }: {
  ann: Announcement;
  audience: string;
  canPin: boolean;
  canDelete: boolean;
  onDelete: () => void;
  onPin: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const isLong = ann.body.length > 220;
  const urgent = ann.priority === "urgent";
  const bodyId = `ann-body-${ann.id}`;

  return (
    <article aria-labelledby={`ann-${ann.id}`} className={cn(
      "rounded-lg border bg-surface-card p-4 shadow-sm sm:p-5",
      urgent ? "border-rose-200 dark:border-rose-900" : "border-border",
    )}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {urgent && <Badge tone="danger" className="gap-1 py-0.5"><BellRing aria-hidden className="h-3 w-3" />Urgent</Badge>}
            {ann.pinned && <Badge tone="brand" className="gap-1 py-0.5"><Pin aria-hidden className="h-3 w-3" />Pinned</Badge>}
            <span className="inline-flex items-center gap-1 text-xs font-medium text-secondary"><Users aria-hidden className="h-3.5 w-3.5 text-muted" />{audience}</span>
          </div>
          <h2 id={`ann-${ann.id}`} className="mt-2 text-base font-semibold text-primary" dir="auto">{ann.title}</h2>
          <p className="mt-0.5 text-xs text-muted">
            {ann.postedBy} · {fmtDateGB(ann.postedAt)} at {fmtTimeShort(ann.postedAt)}
          </p>
        </div>
        {(canPin || canDelete) && (
          <div className="flex shrink-0 gap-1">
            {canPin && (
              <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onPin} aria-label={ann.pinned ? `Unpin "${ann.title}"` : `Pin "${ann.title}" to the top`}>
                {ann.pinned ? <PinOff aria-hidden className="h-4 w-4" /> : <Pin aria-hidden className="h-4 w-4" />}
              </Button>
            )}
            {canDelete && <Button variant="ghost" size="icon" className="h-9 w-9 text-danger-700 hover:bg-danger-50 dark:text-rose-300 dark:hover:bg-rose-950" onClick={onDelete} aria-label={`Delete "${ann.title}"`}>
              <Trash2 aria-hidden className="h-4 w-4" />
            </Button>}
          </div>
        )}
      </div>

      <p id={bodyId} dir="auto" className={cn("mt-3 max-w-[72ch] whitespace-pre-wrap text-sm leading-6 text-secondary", !expanded && isLong && "line-clamp-3")}>
        {ann.body}
      </p>
      {isLong && (
        <Button variant="link" size="sm" className="mt-1 h-auto gap-1 px-0" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded(e => !e)}>
          {expanded ? <><ChevronUp aria-hidden className="h-3.5 w-3.5" />Show less</> : <><ChevronDown aria-hidden className="h-3.5 w-3.5" />Read all</>}
        </Button>
      )}
    </article>
  );
}
