"use client";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/ui/section";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { KnowledgeFieldConfig } from "@/lib/crm-task-config";
import { fieldTypeLabel } from "@/lib/crm-task-rules";
import { cn } from "@/lib/utils";

type Props = {
  fields: KnowledgeFieldConfig[];
  onToggle: (key: string, enabled: boolean) => void;
  onLabel: (key: string, lang: "En" | "Ar", value: string) => void;
};

/** Projects in Market form fields: a table at ≥1024 px, cards below. Order is the form's order. */
export function AssessmentFields({ fields, onToggle, onLabel }: Props) {
  const shown = fields.filter(f => f.enabled).length;
  return (
    <Section
      title="Projects in Market form"
      description={`${shown} of ${fields.length} fields shown. Hidden fields leave the form and the voice reference card.`}
    >
      <div className="hidden lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">#</TableHead>
              <TableHead>English label</TableHead>
              <TableHead>Arabic label</TableHead>
              <TableHead className="w-44">Type</TableHead>
              <TableHead className="w-24 text-right">Shown</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fields.map((f, i) => (
              <TableRow key={f.key} className={cn(!f.enabled && "bg-surface-page")}>
                <TableCell className="tabular-nums text-muted">{i + 1}</TableCell>
                <TableCell>
                  <Input value={f.labelEn} onChange={e => onLabel(f.key, "En", e.target.value)} disabled={!f.enabled} aria-label={`Field ${i + 1} English label`} />
                </TableCell>
                <TableCell>
                  <Input value={f.labelAr} onChange={e => onLabel(f.key, "Ar", e.target.value)} disabled={!f.enabled} dir="rtl" className="text-right" aria-label={`Field ${i + 1} Arabic label`} />
                </TableCell>
                <TableCell><FieldType field={f} /></TableCell>
                <TableCell className="text-right">
                  <Switch checked={f.enabled} onCheckedChange={v => onToggle(f.key, v)} aria-label={`Show ${f.labelEn || `field ${i + 1}`}`} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ol className="-mx-4 divide-y divide-border border-y border-border last:-mb-4 last:border-b-0 lg:hidden">
        {fields.map((f, i) => (
          <li key={f.key} className={cn("px-4 py-3", !f.enabled && "bg-surface-page")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-primary"><span className="tabular-nums text-muted">{i + 1}.</span> {f.labelEn || "Untitled field"}</p>
                <div className="mt-1"><FieldType field={f} /></div>
              </div>
              <Switch checked={f.enabled} onCheckedChange={v => onToggle(f.key, v)} aria-label={`Show ${f.labelEn || `field ${i + 1}`}`} />
            </div>
            {f.enabled && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Input value={f.labelEn} onChange={e => onLabel(f.key, "En", e.target.value)} aria-label={`Field ${i + 1} English label`} className="text-base sm:text-sm" />
                <Input value={f.labelAr} onChange={e => onLabel(f.key, "Ar", e.target.value)} dir="rtl" className="text-right text-base sm:text-sm" aria-label={`Field ${i + 1} Arabic label`} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </Section>
  );
}

function FieldType({ field }: { field: KnowledgeFieldConfig }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-secondary">
      {fieldTypeLabel(field)}
      {field.required && <Badge tone="default">Required</Badge>}
    </span>
  );
}
