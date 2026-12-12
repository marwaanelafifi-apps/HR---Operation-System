import { WAIcon } from "@/components/ui/wa-icon";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/brand";
import { toWhatsAppNumber } from "@/lib/format";

/** "Need help? WhatsApp HR on … or email …", or, with no contact configured, the WhatsApp thread the link came in. */
export function SupportContact({ lead = "Need help?" }: { lead?: string }) {
  const wa = SUPPORT_PHONE ? toWhatsAppNumber(SUPPORT_PHONE) : null;
  if (!wa && !SUPPORT_EMAIL) {
    return <>{lead} Reply to the WhatsApp message that sent you this link, or contact our HR team.</>;
  }
  return (
    <>
      {lead}{" "}
      {wa && (
        <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-link underline-offset-4 hover:text-link-hover hover:underline">
          <WAIcon className="h-3.5 w-3.5" /> WhatsApp HR
        </a>
      )}
      {wa && SUPPORT_EMAIL && " or "}
      {SUPPORT_EMAIL && (
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-link underline-offset-4 hover:text-link-hover hover:underline">{SUPPORT_EMAIL}</a>
      )}
      .
    </>
  );
}
