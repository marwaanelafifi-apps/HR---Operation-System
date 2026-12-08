"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { OutsideMeetingForm } from "@/components/outside-meeting-form";

export function FormDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <header className="border-b border-border px-5 py-4 pr-12 sm:px-6">
          <DialogTitle>New client meeting</DialogTitle>
          <DialogDescription className="mt-1">Management approves the request before the meeting day.</DialogDescription>
        </header>
        <div className="flex-1 overflow-y-auto">
          <OutsideMeetingForm onDone={onClose} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
