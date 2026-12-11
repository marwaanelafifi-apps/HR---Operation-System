"use client";

import { useCallback, useRef } from "react";
import { pickReturnTarget } from "@/lib/return-focus";

// Radix returns focus on close only when the dialog was opened by its own <Dialog.Trigger>.
// Most dialogs here are controlled and opened from a button, a table row or a menu item, so
// focus fell back to <body>. Dialog and Sheet record who opened them and give focus back.

let lastTarget: HTMLElement | null = null;
let installed = false;

/** The most recent element the user focused or pressed (Safari does not focus clicked buttons). */
function track() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  const remember = (e: Event) => {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>("button, a[href], input, select, textarea, [tabindex], [role]") : null;
    if (el) lastTarget = el;
  };
  document.addEventListener("focusin", remember, true);
  document.addEventListener("pointerdown", remember, true);
}
track();

const DIALOG = '[role="dialog"], [role="alertdialog"]';
const MENU_ITEM = '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]';

/** A menu item disappears with its menu: give focus to the button that opened the menu instead. */
function openerOf(el: HTMLElement | null): HTMLElement | null {
  if (!el || el === document.body) return null;
  if (!el.closest(MENU_ITEM)) return el;
  const id = el.closest('[role="menu"]')?.getAttribute("aria-labelledby");
  return id ? document.getElementById(id) : null;
}

const chains = new WeakMap<Element, HTMLElement[]>();

/**
 * Wires `onOpenAutoFocus` / `onCloseAutoFocus` of a Radix Dialog.Content. The opener comes
 * first; when it was inside another dialog, that dialog's own opener follows, so closing the
 * second of two chained dialogs still lands on the page.
 */
export function useReturnFocus(
  onOpenAutoFocus?: (e: Event) => void,
  onCloseAutoFocus?: (e: Event) => void,
) {
  const chain = useRef<HTMLElement[]>([]);

  const handleOpen = useCallback((e: Event) => {
    const active = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement : lastTarget;
    const content = e.target instanceof Element ? e.target : null;
    const start = active && content?.contains(active) ? null : active;
    const opener = openerOf(start);
    const parent = start?.closest(DIALOG);
    chain.current = [opener, ...(parent ? chains.get(parent) ?? [] : [])].filter((x): x is HTMLElement => !!x);
    if (content) chains.set(content, chain.current);
    onOpenAutoFocus?.(e);
  }, [onOpenAutoFocus]);

  const handleClose = useCallback((e: Event) => {
    onCloseAutoFocus?.(e);
    if (e.defaultPrevented) return;
    const target = pickReturnTarget(chain.current, el => el.isConnected && !el.matches(":disabled") && el.getClientRects().length > 0);
    if (!target) return;
    e.preventDefault();
    target.focus({ preventScroll: true });
  }, [onCloseAutoFocus]);

  return { onOpenAutoFocus: handleOpen, onCloseAutoFocus: handleClose };
}
