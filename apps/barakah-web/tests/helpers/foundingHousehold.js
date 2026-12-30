import { beforeEach } from "vitest";
import { enterHouseholdForTests } from "../../lib/db.js";

// Older tests act as one request of the founding household.
// A file that chooses households itself sets globalThis.ownHouseholds = true first.
beforeEach(() => enterHouseholdForTests(globalThis.ownHouseholds ? null : "home-1"));
