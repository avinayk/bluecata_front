import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ExistingHolderInvitationView } from "../investor/ExistingHolderInvitationView";

afterEach(cleanup);
it("offers only viewing an existing holding, never a new investment or checkout",()=>{
  render(<ExistingHolderInvitationView companyId="co_existing" companyName="Existing Company" />);
  expect(screen.getByTestId("existing-holder-invitation").textContent).toContain("already hold shares");
  expect(screen.getByRole("link",{name:"View your existing holding"}).getAttribute("href")).toBe("/investor/companies/co_existing");
  expect(screen.queryByRole("button",{name:/invest|soft.circle|commit|checkout|pay/i})).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});
