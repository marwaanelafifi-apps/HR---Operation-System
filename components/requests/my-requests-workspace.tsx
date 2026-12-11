"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { hasPermission } from "@/lib/permissions-store";
import { parseMyRequestsTab, visibleMyRequestsTabs, type MyRequestsTab } from "@/lib/my-requests";
import { LeaveForm } from "./leave-form";
import { ExcuseForm } from "./excuse-form";
import { LetterForm } from "./letter-form";
import { MyRequestsHistory } from "./my-requests-history";

/**
 * My requests (/requests): Leave, Excuse, HR letter and History. The tab lives in `?tab=`
 * (old /requests/excuse?tab=… links redirect here; ?tab=vacation still opens Leave). Leave and
 * Excuse follow the role's submit_leave / submit_excuse switches.
 */
export function MyRequestsWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { employeeRole } = useIdentity();
  const tabs = useMemo(() => visibleMyRequestsTabs(k => hasPermission(employeeRole, k)), [employeeRole]);
  const [tab, setTab] = useState<MyRequestsTab>(() => parseMyRequestsTab(searchParams.get("tab"), tabs));
  useEffect(() => { setTab(parseMyRequestsTab(searchParams.get("tab"), tabs)); }, [searchParams, tabs]);

  const go = useCallback((value: string) => {
    const next = parseMyRequestsTab(value, tabs);
    setTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, router, searchParams, tabs]);

  const history = () => go("history");
  const firstForm = tabs.find(t => t.key !== "history")?.key ?? "letter";

  return (
    <div className="pb-8">
      <PageHeader title="My requests" description="Ask for leave, an excuse or an HR letter, and follow what HR decided. Prototype: saved in this browser only." />
      <Tabs value={tab} onValueChange={go}>
        <div className="mb-4 md:hidden">
          <Select value={tab} onValueChange={go}>
            <SelectTrigger aria-label="Request type" className="h-11 text-base"><SelectValue /></SelectTrigger>
            <SelectContent>{tabs.map(t => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <TabsList aria-label="My requests" className="mb-4 hidden md:inline-flex">
          {tabs.map(t => <TabsTrigger key={t.key} value={t.key} className="px-3.5">{t.label}</TabsTrigger>)}
        </TabsList>
        {tabs.map(t => (
          <TabsContent key={t.key} value={t.key} className="mt-0">
            {tab === t.key && (
              t.key === "leave" ? <LeaveForm onHistory={history} />
              : t.key === "excuse" ? <ExcuseForm onHistory={history} />
              : t.key === "letter" ? <LetterForm onHistory={history} />
              : <MyRequestsHistory onNew={() => go(firstForm)} />
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
