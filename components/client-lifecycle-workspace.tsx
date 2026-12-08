"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DealsWorkspace } from "@/components/deals-workspace";
import { AllRequestsWorkspace } from "@/components/all-requests-workspace";
import { AllMeetingsWorkspace } from "@/components/all-meetings-workspace";
import { SalesTargetWorkspace } from "@/components/sales-target-workspace";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LIFECYCLE_TABS, parseLifecycleTab, type LifecycleTab } from "@/lib/client-lifecycle";

/**
 * Team Pipeline (/client-lifecycle): the sales team's requests, meetings, deals and targets.
 * The tab is kept in `?tab=` so Back, refresh and shared links land on the same tab.
 * Below 768 px the tab strip becomes a Select so nothing scrolls sideways.
 */
export function ClientLifecycleWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<LifecycleTab>(() => parseLifecycleTab(searchParams.get("tab")));

  // Follow the URL when it changes underneath us (Back / Forward, command palette, redirects).
  useEffect(() => { setTab(parseLifecycleTab(searchParams.get("tab"))); }, [searchParams]);

  function changeTab(value: string) {
    const next = parseLifecycleTab(value);
    setTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div>
      <PageHeader title="Team Pipeline" description="Client requests, meetings, deals and sales targets across the sales team." />

      <Tabs value={tab} onValueChange={changeTab}>
        <div className="mb-5 md:hidden">
          <Select value={tab} onValueChange={changeTab}>
            <SelectTrigger aria-label="Section" className="h-11 text-base">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LIFECYCLE_TABS.map(t => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <TabsList aria-label="Team Pipeline sections" className="mb-5 hidden h-auto flex-wrap justify-start gap-1 md:inline-flex">
          {LIFECYCLE_TABS.map(t => (
            <TabsTrigger key={t.key} value={t.key} className="px-4">{t.label}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="requests" className="mt-0"><AllRequestsWorkspace /></TabsContent>
        <TabsContent value="meetings" className="mt-0"><AllMeetingsWorkspace /></TabsContent>
        <TabsContent value="deals" className="mt-0"><DealsWorkspace embedded /></TabsContent>
        <TabsContent value="targets" className="mt-0"><SalesTargetWorkspace embedded /></TabsContent>
      </Tabs>
    </div>
  );
}
