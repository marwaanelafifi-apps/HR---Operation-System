import { describe, expect, it } from "vitest";
import { pickReturnTarget } from "./return-focus";

type Fake = { id: string; connected: boolean };
const usable = (el: Fake) => el.connected;

describe("pickReturnTarget", () => {
  it("returns the opener while it is still on the page", () => {
    expect(pickReturnTarget([{ id: "edit", connected: true }], usable)?.id).toBe("edit");
  });
  it("falls back to the opener of the dialog the opener sat in", () => {
    const chain = [{ id: "accept-in-dialog", connected: false }, { id: "row-button", connected: true }];
    expect(pickReturnTarget(chain, usable)?.id).toBe("row-button");
  });
  it("leaves the choice to Radix when nothing in the chain can take focus", () => {
    expect(pickReturnTarget([{ id: "deleted-row", connected: false }], usable)).toBeUndefined();
    expect(pickReturnTarget([], usable)).toBeUndefined();
  });
});
