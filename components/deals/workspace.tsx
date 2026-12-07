// Barrel — re-exports the split deals workspace modules.
// The original 999-line monolith was split in Phase 5a into focused files
// under components/deals/.  This file keeps the public surface identical.
export { DealsWorkspace } from "./deals-page";
export { CreateDealFromLead, SubmitDealFromLead } from "./submit-deal";
