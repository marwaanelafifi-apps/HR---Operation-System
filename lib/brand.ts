export const PRODUCT_NAME = "B Investment OpsHub";

/**
 * Who candidates and new employees contact from the public pages (footer, expired / locked
 * states). Set NEXT_PUBLIC_SUPPORT_PHONE (WhatsApp) and / or NEXT_PUBLIC_SUPPORT_EMAIL; when
 * neither is set the pages point back to the WhatsApp message that brought the person there.
 */
export const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? "";
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "";
