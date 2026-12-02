import { expect, it } from "vitest";
import { recommendedRoundVehicle } from "../roundVehicleRecommendation";
const visible = ["safe_post", "safe_pre", "convertible_note", "preferred"];
it("selects exactly one early-stage vehicle without priced history", () => {
  expect(recommendedRoundVehicle(visible, "seed", false)).toBe("safe_post");
});
it("selects priced equity for recorded later stage or prior priced history", () => {
  expect(recommendedRoundVehicle(visible, "series_a", false)).toBe("preferred");
  expect(recommendedRoundVehicle(visible, "seed", true)).toBe("preferred");
});
it("always recommends exactly one visible vehicle, including non-equity categories", () => {
  expect(recommendedRoundVehicle(["warrant"], null, true)).toBe("warrant");
  expect(recommendedRoundVehicle(["option_pool"], "seed", false)).toBe("option_pool");
  expect(recommendedRoundVehicle([], "seed", false)).toBeNull();
  expect(visible.filter(v => v === recommendedRoundVehicle(visible, null, false))).toHaveLength(1);
});
