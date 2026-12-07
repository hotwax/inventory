import { activeAt } from "@/utils/transferPlanning";

export type Coordinates = [number, number];
interface StoreLocation {
  coordinates: Coordinates;
  country?: string;
}

export interface StoreAddress {
  facilityId: string;
  fromDate: number;
  thruDate?: number;
  latitude?: number | string | null;
  longitude?: number | string | null;
  countryGeoId?: string;
}

export function storeLocations(rows: StoreAddress[], now: number) {
  const stores = new Map<string, StoreLocation>();
  // The document sorts newest first. Use the first active, geocoded address per store.
  for(const row of rows) {
    if(stores.has(row.facilityId) || !activeAt(row, now)) {continue;}
    const lat = Number(row.latitude), lon = Number(row.longitude);
    if(!String(row.latitude ?? "").trim() || !String(row.longitude ?? "").trim() ||
      !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {continue;}
    stores.set(row.facilityId, { coordinates: [lat, lon], country: row.countryGeoId });
  }

  return stores;
}

// Planning comparison for the contiguous US only. Published One Rate price effective June 26, 2026.
// This is per FedEx Large Box, independent of distance, quantity or the retailer's carrier agreement.
export const parcelReference = { usd: 32.05, source: "https://www.fedex.com/en-us/shipping/one-rate.html" } as const;
function contiguousUS({ country, coordinates: [lat, lon] }: StoreLocation) {
  return ["US", "USA"].includes(country || "") && lat >= 24.3 && lat <= 49.4 && lon >= -124.9 && lon <= -66.9;
}

export function routeBetween(origin: StoreLocation, destination: StoreLocation) {
  const from = origin.coordinates, to = destination.coordinates;
  const rad = Math.PI / 180;
  const a = Math.sin((to[0] - from[0]) * rad / 2) ** 2 +
    Math.cos(from[0] * rad) * Math.cos(to[0] * rad) * Math.sin((to[1] - from[1]) * rad / 2) ** 2;
  const miles = 3958.76 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
  const params = new URLSearchParams({ api: "1", origin: from.join(","), destination: to.join(","), travelmode: "driving" });

  return { miles, parcel: contiguousUS(origin) && contiguousUS(destination) ? parcelReference : undefined, directions: `https://www.google.com/maps/dir/?${params}` };
}
