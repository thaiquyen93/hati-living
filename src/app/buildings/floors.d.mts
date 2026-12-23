export function groupByFloor<R extends { floor: number | null; unit: string | null; code: string | null }>(rooms: readonly R[]): { floor: number | null; rooms: R[] }[];
export function floorLabel(floor: number | null): string;
export function phoneDigits(value: string | null | undefined): string;
