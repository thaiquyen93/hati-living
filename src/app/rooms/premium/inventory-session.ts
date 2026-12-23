// UI lifecycle only: auth event decisions never grant access.
export type InventorySessionAction = "load" | "clear" | "ignore";
export function inventorySessionAction(
  previous: string | null | undefined,
  event: string,
  next: string | null,
): InventorySessionAction {
  if (event === "SIGNED_OUT") return "clear";
  if (previous === undefined || previous !== next || event === "USER_UPDATED")
    return next ? "load" : "clear";
  return "ignore";
}
