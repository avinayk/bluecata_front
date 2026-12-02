import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NewCompanyDialog } from "../NewCompanyDialog";
import { deriveCurrencyFromRegion } from "@/pages/founder/Settings";
import { composeHq } from "@/lib/canonicalFieldOptions";

vi.mock("@/hooks/use-toast",()=>({useToast:()=>({toast:vi.fn()})}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
describe("RL2781 New Company fields",()=>{
  it("posts headquarters city plus full country name and uses stage sort_order instead of alphabetic order",async()=>{
    const writes:Record<string,unknown>[]=[];
    vi.stubGlobal("fetch",vi.fn(async(url:unknown,init?:RequestInit)=>{
      if (String(url).includes("/api/company-taxonomy/company_stage")) return new Response(JSON.stringify({ok:true,terms:[
        {namespace:"company_stage",value:"Seed",label:"Seed round",active:true,sortOrder:20,createdAt:"",updatedAt:""},
        {namespace:"company_stage",value:"Pre-Seed",label:"Pre-Seed",active:true,sortOrder:10,createdAt:"",updatedAt:""},
      ]}),{status:200});
      if (String(url)==="/api/founder/companies/new") {
        writes.push(JSON.parse(String(init?.body))); return new Response(JSON.stringify({ok:true,companyId:"co_new"}),{status:200});
      }
      return new Response("{}",{status:200});
    }));
    render(<QueryClientProvider client={new QueryClient()}><NewCompanyDialog open onOpenChange={()=>{}} /></QueryClientProvider>);
    const select=await screen.findByTestId("input-new-company-stage") as HTMLSelectElement;
    await waitFor(()=>expect(select.options.length).toBe(3));
    expect([...select.options].map(o=>o.value)).toEqual(["","Pre-Seed","Seed"]);
    fireEvent.change(select,{target:{value:"Seed"}});
    fireEvent.change(screen.getByTestId("input-new-company-name"),{target:{value:"Canada Company"}});
    fireEvent.change(screen.getByTestId("input-new-company-hq"),{target:{value:"Toronto"}});
    fireEvent.change(screen.getByTestId("select-new-company-hq-country"),{target:{value:"Canada"}});
    fireEvent.click(screen.getByTestId("button-new-company-submit"));
    await waitFor(()=>expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({stage:"Seed",hq:"Toronto, Canada"});
    expect(deriveCurrencyFromRegion(String(writes[0].hq))).toBe("CAD");
  });
  it("Toronto plus the ISO full country name derives CAD without changing the currency helper",()=>{
    expect(deriveCurrencyFromRegion(composeHq("Toronto","Canada"))).toBe("CAD");
  });
});
