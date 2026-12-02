export function recommendedRoundVehicle(
  visible: readonly string[], stage: string | null | undefined, hasPriorPricedRound: boolean,
): string | null {
  if (!visible.length) return null;
  const pricedStage = /^(series[_ -]?[a-z]|growth|late[_ -]?stage|expansion|public)$/i.test(stage?.trim() ?? "");
  const preferences = hasPriorPricedRound || pricedStage
    ? ["preferred", "safe_post", "safe_pre", "convertible_note"]
    : ["safe_post", "safe_pre", "convertible_note", "preferred"];
  return preferences.find(value => visible.includes(value)) ?? visible[0];
}
