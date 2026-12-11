"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useIdentity } from "@/components/identity-context";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FINANCE_TABS, parseFinanceTab, withTab, type FinanceTab } from "@/lib/attendance-view";
import { hasPermission } from "@/lib/permissions-store";
import { AttendanceSection } from "./attendance-section";
import { SuppliesExpenseSection } from "./supplies-expenses";

export function FinanceWorkspace() {
  const { employeeRole } = useIdentity();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Team attendance follows "View team attendance"; supply costs follow "Office Supplies — view request cost".
  const allowed = FINANCE_TABS.filter(t => (t.key === "attendance" ? hasPermission(employeeRole, "view_team_attendance") : hasPermission(employeeRole, "supplies_view_cost"))).map(t => t.key);
  const tab = parseFinanceTab(searchParams.get("tab"), allowed);
  const changeTab = (t: string) => router.replace(`${pathname}?${withTab(searchParams.toString(), t as FinanceTab)}`, { scroll: false });

  return (
    <div className="pb-8">
      <PageHeader title="Finance" description="Attendance-based deductions and bonuses per employee, and office supply spending." />
      {tab === null ? (
        <EmptyState title="Nothing to show for your role" description="Finance shows team attendance and supply costs. Your role has neither switch in Settings › Roles." />
      ) : (
        <Tabs value={tab} onValueChange={changeTab}>
          <TabsList aria-label="Finance sections" className="mb-4">
            {FINANCE_TABS.filter(t => allowed.includes(t.key)).map(t => (
              <TabsTrigger key={t.key} value={t.key} className="min-h-11 px-4">
                <span className="sm:hidden">{t.short}</span><span className="hidden sm:inline">{t.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          {allowed.includes("attendance") && <TabsContent value="attendance" className="mt-0"><AttendanceSection /></TabsContent>}
          {allowed.includes("supplies") && <TabsContent value="supplies" className="mt-0"><SuppliesExpenseSection /></TabsContent>}
        </Tabs>
      )}
    </div>
  );
}
