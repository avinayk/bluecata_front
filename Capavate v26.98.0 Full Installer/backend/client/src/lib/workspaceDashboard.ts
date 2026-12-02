/** Navigation only: route context wins; unknown contexts retain the public home. */
export type WorkspaceDashboard =
  | "/"
  | "/founder/dashboard"
  | "/investor/dashboard"
  | "/admin/dashboard"
  | "/collective/dashboard"
  | "/collective/partner/dashboard";

export function workspaceDashboard(pathname: string): WorkspaceDashboard {
  const path = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  if (/^\/(?:founder|investor|admin)\/(?:login|signup|redeem)$/.test(path)) return "/";
  const inWorkspace = (root: string) => path === root || path.startsWith(`${root}/`);
  if (inWorkspace("/collective/partner")) return "/collective/partner/dashboard";
  if (inWorkspace("/collective")) return "/collective/dashboard";
  if (inWorkspace("/founder")) return "/founder/dashboard";
  if (inWorkspace("/investor")) return "/investor/dashboard";
  if (inWorkspace("/admin")) return "/admin/dashboard";
  return "/";
}
