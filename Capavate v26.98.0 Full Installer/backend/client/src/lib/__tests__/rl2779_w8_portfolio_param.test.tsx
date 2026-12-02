import { beforeEach, expect, it } from "vitest";
import { getCompanyParam, setCompanyParam } from "../portfolioCompanyParam";
beforeEach(() => window.history.replaceState({}, "", "/"));
it("migrates old search links and preserves unrelated parameters", () => {
  window.history.replaceState({}, "", "/?company=old&keep=1#/investor/portfolio?tab=terms");
  expect(getCompanyParam()).toBe("old");
  expect(window.location.search).toBe("?keep=1");
  expect(window.location.hash).toContain("company=old");
  setCompanyParam("new");
  expect(getCompanyParam()).toBe("new");
  expect(window.location.hash).toContain("tab=terms");
});
it("hash selection wins over stale search.company and removes it", () => {
  window.history.replaceState({}, "", "/?company=old#/investor/portfolio?company=current");
  expect(getCompanyParam()).toBe("current");
  expect(window.location.search).toBe("");
});
