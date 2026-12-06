"use client";

import { useState } from "react";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { StatusPill } from "@/components/ui/status-pill";
import { StatTile } from "@/components/ui/stat-tile";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/ui/pagination";
import { Timeline, TimelineItem } from "@/components/ui/timeline";
import { Toolbar, ToolbarSearch, ToolbarFilter } from "@/components/ui/toolbar";
import { Combobox } from "@/components/ui/combobox";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { AlertTriangle, Box, FileText, MoreVertical, Users } from "lucide-react";
import { PRODUCT_NAME } from "@/lib/brand";

if (process.env.NODE_ENV === "production") {
  redirect("/");
}

function ShowcaseSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold text-primary">{title}</h2>
      {children}
    </div>
  );
}

export default function DevUIPage() {
  const [checkVal, setCheckVal] = useState(false);
  const [switchVal, setSwitchVal] = useState(false);
  const [page, setPage] = useState(3);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [combo, setCombo] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [inlineVisible, setInlineVisible] = useState(true);

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-surface-page p-8">
        <div className="mx-auto max-w-5xl space-y-10">
          <PageHeader
            eyebrow="Design System"
            title={`${PRODUCT_NAME} — UI Primitives`}
            description="Dev-only showcase. Blocked in production builds."
          />

          {/* ── Color tokens ──────────────────────────────────────────── */}
          <ShowcaseSection title="Brand Scale">
            <div className="flex flex-wrap gap-2">
              {[25, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map(n => (
                <div key={n} className="text-center">
                  <div className={`h-12 w-12 rounded-md bg-brand-${n} border border-border`} style={{ background: `var(--brand-${n})` }} />
                  <p className="mt-1 text-[10px] text-muted">{n}</p>
                </div>
              ))}
            </div>
          </ShowcaseSection>

          <ShowcaseSection title="Semantic Colors">
            <div className="grid grid-cols-4 gap-4">
              {(["success", "warning", "danger", "info"] as const).map(s => (
                <div key={s} className="space-y-1">
                  <p className="text-xs font-medium capitalize text-primary">{s}</p>
                  <div className="flex gap-1">
                    <div className="h-8 w-8 rounded" style={{ background: `var(--${s}-50)` }} />
                    <div className="h-8 w-8 rounded" style={{ background: `var(--${s}-500)` }} />
                    <div className="h-8 w-8 rounded" style={{ background: `var(--${s}-700)` }} />
                  </div>
                  <StatusPill status={s === "info" ? "New" : s === "success" ? "Won" : s === "warning" ? "Waiting" : "Rejected"} />
                </div>
              ))}
            </div>
          </ShowcaseSection>

          {/* ── Typography ────────────────────────────────────────────── */}
          <ShowcaseSection title="Typography">
            <div className="space-y-2 rounded-md border border-border bg-surface-card p-4">
              <p className="text-xs text-muted">text-xs (12px) — badges, timestamps</p>
              <p className="text-sm text-secondary">text-sm (14px) — table cells, form labels</p>
              <p className="text-base text-primary">text-base (16px) — body, inputs</p>
              <p className="text-lg font-semibold text-primary">text-lg (18px) — section headings</p>
              <p className="text-xl font-semibold text-primary">text-xl (20px) — card titles</p>
              <p className="text-2xl font-semibold text-primary">text-2xl (24px) — page headings</p>
              <p className="text-3xl font-bold tabular-nums text-primary">1,500,000 EGP</p>
              <p className="font-arabic text-base text-primary" dir="rtl" lang="ar">مشروع استثماري — IBM Plex Sans Arabic</p>
            </div>
          </ShowcaseSection>

          {/* ── Buttons ───────────────────────────────────────────────── */}
          <ShowcaseSection title="Buttons">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Default</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button variant="link">Link</Button>
              <Button disabled>Disabled</Button>
              <Button size="sm">Small</Button>
              <Button size="lg">Large</Button>
              <Button size="icon"><Users className="h-4 w-4" /></Button>
            </div>
          </ShowcaseSection>

          {/* ── Badges ────────────────────────────────────────────────── */}
          <ShowcaseSection title="Badges">
            <div className="flex flex-wrap gap-2">
              <Badge>Default</Badge>
              <Badge tone="success">Success</Badge>
              <Badge tone="warning">Warning</Badge>
              <Badge tone="danger">Danger</Badge>
              <Badge tone="info">Info</Badge>
              <Badge tone="brand">Brand</Badge>
            </div>
          </ShowcaseSection>

          {/* ── Status Pills ──────────────────────────────────────────── */}
          <ShowcaseSection title="Status Pills (unified map)">
            <div className="flex flex-wrap gap-2">
              {["Fresh", "New", "Contacted", "Qualified", "Won", "Disqualified",
                "Reservation", "Contract", "Paid", "Cancelled",
                "Under Review", "Interview Scheduled", "Accepted", "Rejected",
                "Waiting", "Approved", "Declined",
                "In Progress", "Done",
                "Present", "Late", "Absent", "Leave",
              ].map(s => <StatusPill key={s} status={s} />)}
            </div>
          </ShowcaseSection>

          {/* ── Form controls ─────────────────────────────────────────── */}
          <ShowcaseSection title="Form Controls">
            <div className="grid grid-cols-2 gap-4 rounded-md border border-border bg-surface-card p-4">
              <FormField label="Name" htmlFor="name" required>
                <Input id="name" placeholder="Enter name…" />
              </FormField>
              <FormField label="Email" htmlFor="email" error="Invalid email address">
                <Input id="email" placeholder="email@example.com" />
              </FormField>
              <FormField label="Notes" htmlFor="notes" help="Optional notes about this record" className="col-span-2">
                <Textarea id="notes" placeholder="Write something…" />
              </FormField>
              <div className="flex items-center gap-3">
                <Checkbox checked={checkVal} onCheckedChange={v => setCheckVal(v === true)} id="check" />
                <label htmlFor="check" className="text-sm text-primary">Checkbox</label>
              </div>
              <div className="flex items-center gap-3">
                <Switch checked={switchVal} onCheckedChange={setSwitchVal} id="switch" />
                <label htmlFor="switch" className="text-sm text-primary">Switch</label>
              </div>
              <div>
                <p className="mb-1.5 text-sm font-medium text-primary">Combobox</p>
                <Combobox
                  options={[
                    { value: "cairo", label: "Cairo" },
                    { value: "alex", label: "Alexandria" },
                    { value: "giza", label: "Giza" },
                    { value: "sharm", label: "Sharm El-Sheikh" },
                  ]}
                  value={combo}
                  onValueChange={setCombo}
                  placeholder="Pick a city…"
                />
              </div>
            </div>
          </ShowcaseSection>

          {/* ── Stat Tiles ────────────────────────────────────────────── */}
          <ShowcaseSection title="Stat Tiles">
            <div className="grid grid-cols-4 gap-4">
              <StatTile label="Total Leads" value="1,234" tone="brand" />
              <StatTile label="Won Deals" value="45" sub="This quarter" tone="success" />
              <StatTile label="Overdue" value="12" tone="danger" />
              <StatTile label="Revenue" value="2.5M EGP" sub="YTD" tone="info" />
            </div>
          </ShowcaseSection>

          {/* ── Table ─────────────────────────────────────────────────── */}
          <ShowcaseSection title="Table">
            <Section title="Recent Leads">
              <Toolbar className="mb-3">
                <ToolbarSearch value={search} onChange={setSearch} placeholder="Search leads…" />
                <ToolbarFilter
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: "all", label: "All Statuses" },
                    { value: "fresh", label: "Fresh" },
                    { value: "contacted", label: "Contacted" },
                  ]}
                />
              </Toolbar>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">Budget</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[
                    { name: "Ahmed Hassan", status: "Contacted", source: "Facebook Ad", budget: "2,500,000" },
                    { name: "Sara Mohamed", status: "Fresh", source: "Walk-in", budget: "1,800,000" },
                    { name: "Omar Khaled", status: "Won", source: "Referral", budget: "5,000,000" },
                  ].map(row => (
                    <TableRow key={row.name}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell><StatusPill status={row.status} /></TableCell>
                      <TableCell className="text-muted">{row.source}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.budget} EGP</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button className="rounded p-1 hover:bg-brand-50 dark:hover:bg-brand-950">
                              <MoreVertical className="h-4 w-4 text-muted" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem>View Details</DropdownMenuItem>
                            <DropdownMenuItem>Assign</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-danger-700">Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>
          </ShowcaseSection>

          {/* ── Dialog ────────────────────────────────────────────────── */}
          <ShowcaseSection title="Dialog & ConfirmDialog">
            <div className="flex gap-3">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">Open Dialog</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Dialog Title</DialogTitle>
                    <DialogDescription>A description of what this dialog does.</DialogDescription>
                  </DialogHeader>
                  <p className="text-sm text-secondary">Dialog body content goes here.</p>
                  <DialogFooter>
                    <Button variant="outline">Cancel</Button>
                    <Button>Save</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
                Open Confirm
              </Button>
              <ConfirmDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title="Delete this record?"
                description="This action cannot be undone."
                confirmLabel="Delete"
                onConfirm={() => {}}
              />
            </div>
          </ShowcaseSection>

          {/* ── InlineConfirm (Phase 2 legacy) ────────────────────────── */}
          <ShowcaseSection title="InlineConfirm (Phase 2)">
            {inlineVisible && (
              <InlineConfirm
                message="Reset to default holidays? Custom holidays will be lost."
                confirmLabel="Reset"
                onConfirm={() => setInlineVisible(false)}
                onCancel={() => setInlineVisible(false)}
              />
            )}
            {!inlineVisible && (
              <Button variant="outline" size="sm" onClick={() => setInlineVisible(true)}>Show again</Button>
            )}
          </ShowcaseSection>

          {/* ── Tabs ──────────────────────────────────────────────────── */}
          <ShowcaseSection title="Tabs">
            <Tabs defaultValue="overview">
              <TabsList>
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="analytics">Analytics</TabsTrigger>
                <TabsTrigger value="settings">Settings</TabsTrigger>
              </TabsList>
              <TabsContent value="overview">
                <p className="p-4 text-sm text-secondary">Overview content</p>
              </TabsContent>
              <TabsContent value="analytics">
                <p className="p-4 text-sm text-secondary">Analytics content</p>
              </TabsContent>
              <TabsContent value="settings">
                <p className="p-4 text-sm text-secondary">Settings content</p>
              </TabsContent>
            </Tabs>
          </ShowcaseSection>

          {/* ── Tooltip ───────────────────────────────────────────────── */}
          <ShowcaseSection title="Tooltip">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline">Hover me</Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>This is a tooltip</p>
              </TooltipContent>
            </Tooltip>
          </ShowcaseSection>

          {/* ── Pagination ────────────────────────────────────────────── */}
          <ShowcaseSection title="Pagination">
            <Pagination page={page} pageCount={12} onPageChange={setPage} />
          </ShowcaseSection>

          {/* ── Timeline ──────────────────────────────────────────────── */}
          <ShowcaseSection title="Timeline">
            <Timeline>
              <TimelineItem title="Lead created" time="Dec 5, 2026 09:30 AM">
                <p>Submitted via Facebook Ad campaign</p>
              </TimelineItem>
              <TimelineItem title="Assigned to Ahmed Khalil" time="Dec 5, 2026 10:15 AM" />
              <TimelineItem title="Follow-up call" time="Dec 6, 2026 02:00 PM">
                <p>Client interested in 3-bedroom unit, North Coast</p>
              </TimelineItem>
            </Timeline>
          </ShowcaseSection>

          {/* ── Empty State ───────────────────────────────────────────── */}
          <ShowcaseSection title="Empty State">
            <Section>
              <EmptyState
                icon={<FileText className="h-10 w-10" />}
                title="No records found"
                description="Try adjusting your search or filters to find what you're looking for."
                action={<Button variant="outline" size="sm">Clear Filters</Button>}
              />
            </Section>
          </ShowcaseSection>

          {/* ── Skeleton ──────────────────────────────────────────────── */}
          <ShowcaseSection title="Skeleton Loading">
            <div className="space-y-3 rounded-md border border-border bg-surface-card p-4">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-72" />
              <Skeleton className="h-4 w-56" />
              <div className="flex gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            </div>
          </ShowcaseSection>

          {/* ── Dark mode toggle ──────────────────────────────────────── */}
          <ShowcaseSection title="Dark Mode">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => document.documentElement.classList.toggle("dark")}
              >
                Toggle dark mode
              </Button>
              <span className="text-xs text-muted">Uses .dark class on &lt;html&gt;</span>
            </div>
          </ShowcaseSection>

          {/* ── Focus ring demo ───────────────────────────────────────── */}
          <ShowcaseSection title="Focus Ring (Tab through)">
            <div className="flex gap-3">
              <Button variant="outline">Tab 1</Button>
              <Button>Tab 2</Button>
              <Input placeholder="Tab 3" className="w-40" />
              <Button variant="ghost">Tab 4</Button>
            </div>
            <p className="mt-1 text-xs text-muted">
              <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
              Every interactive element shows a brand-600 focus ring (2px, offset).
            </p>
          </ShowcaseSection>
        </div>
      </div>
    </TooltipProvider>
  );
}
