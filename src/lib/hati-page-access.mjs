// Server pages that load their data through a SECURITY DEFINER RPC show 404 when the RPC refuses the caller
// (no permission, inactive account, unknown id). A transient failure (network, timeout, PostgREST/DB outage)
// must not look like "page not found": the page throws instead and app/error.tsx offers "Thử lại".
//
// Refusals raised by the HATI RPCs:
//   P0001  raise exception 'denied' / 'not_found' / 'invalid' … (plpgsql default SQLSTATE)
//   P0002  select … into strict without a row (hati_v3: caller is not an active member)
//   42501  insufficient_privilege (grants, explicit permission checks)
//   PGRST116  .single() found no row
const REFUSALS = new Set(['P0001', 'P0002', '42501', 'PGRST116']);

/** True when the RPC answered and refused this caller (→ 404), false for transport/server failures (→ error page). */
export function isRefusal(error) {
  return !!error && typeof error === 'object' && REFUSALS.has(error.code);
}

/** Throw for an unexpected failure so the error boundary renders; returns normally for refusals and success. */
export function throwIfUnavailable(error) {
  if (error && !isRefusal(error)) throw new Error('HATI_DATA_UNAVAILABLE');
}
