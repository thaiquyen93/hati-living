export function partnerCatalogEnabled() {
  return process.env.LIVO_PARTNER_CATALOG_DISABLED !== "1";
}
