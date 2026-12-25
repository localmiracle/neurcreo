import { parse } from "csv-parse/browser/esm/sync";
import { BatchFormatError, readBatchInput } from "./batch-input";

// A row's explicit brand wins over the common selection, as in import-apps.
// Existing packages without a brand are resolved definitively on the server.
export function importBrandCount(input: string, assignedBrand = "") {
  if (!input.trim()) return 0;
  try {
    const { rows } = readBatchInput(input, parse);
    const brands = new Set<string>();
    for (const row of rows) {
      const brand = row.brand?.trim() || assignedBrand || row.name?.trim();
      if (brand) brands.add(brand.toLowerCase());
    }
    return brands.size;
  } catch (error) {
    if (error instanceof BatchFormatError) return 0;
    throw error;
  }
}
