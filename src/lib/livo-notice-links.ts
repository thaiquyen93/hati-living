// V4.7.3: Only allow known internal destinations, never trust arbitrary URLs.
const staffTabs = new Map([
  ["task", "task"],
  ["request", "request"],
  ["assignment", "customer"],
  ["paid", "commission"],
  ["viewing", "viewing"],
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function destination(
  n: { event_key: string; route: string },
  role: string,
) {
  if (
    !["admin", "manager", "staff"].includes(role) ||
    typeof n.event_key !== "string"
  )
    return null;
  const [kind, id] = n.event_key.split(":");
  const exact = UUID.test(id ?? "");
  const manager = role === "admin" || role === "manager";
  // LIVO_DELETE_V1
  if (
    kind === "room-delete" &&
    exact &&
    manager &&
    n.route === "/rooms/deletion"
  )
    return "/rooms/deletion";
  if (kind === "livo-news" && exact && n.route === "/news")
    return `/news?id=${id}`;
  if (
    kind === "room-pending" &&
    exact &&
    manager &&
    n.route === "/rooms/premium"
  )
    return `/rooms/${id}/manage/premium`;
  if (
    kind === "task" &&
    exact &&
    manager &&
    n.route === "/customers/premium/tasks"
  )
    return `/customers/premium/tasks?livoFocus=${id}`;
  if (
    kind === "request" &&
    exact &&
    manager &&
    n.route === "/customers/premium/staff-requests"
  )
    return `/customers/premium/staff-requests?livoFocus=${id}`;
  if (
    kind === "debt" &&
    exact &&
    manager &&
    n.route === "/customers/premium/finance"
  )
    return `/customers/premium/finance?livoFocus=${id}`;
  if (role === "staff" && n.route === "/staff/center") {
    const tab = staffTabs.get(kind);
    if (tab)
      return `/staff/center?livoTab=${tab}${exact && (tab === "task" || tab === "request") ? "&livoFocus=" + id : ""}`;
  }
  if (kind === "room" && exact && manager && n.route === "/rooms/new")
    return `/rooms/${id}/manage`;
  return null;
}

// Only resolve IDs against deals returned by the current authorized snapshot.
// A miss keeps the request pending until the user pages, dismisses it or changes sessions.
export function resolveDealFocus(
  id: string | null,
  role: string,
  deals: readonly { id: string }[],
) {
  if (!id || !UUID.test(id) || (role !== "admin" && role !== "manager"))
    return null;
  const match = deals.find(
    (deal) =>
      typeof deal.id === "string" && deal.id.toLowerCase() === id.toLowerCase(),
  );
  return match
    ? { kind: "found" as const, id: match.id }
    : { kind: "pending" as const, id };
}
