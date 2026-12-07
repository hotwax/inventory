import { describe, expect, it } from "vitest";
import { routeBetween, storeLocations } from "@/utils/transferRoute";

describe("recommended transfer route", () => {
  const address = { facilityId: "source", countryGeoId: "USA", fromDate: 1, latitude: "40.776", longitude: "-73.954" };
  it("uses active coordinates and skips missing or invalid values", () => {
    const locations = storeLocations([
      { ...address, fromDate: 11 }, { ...address, thruDate: 10 },
      { ...address, latitude: " " }, { ...address, longitude: null },
      { ...address, latitude: 91 }, { ...address, longitude: "bad" },
      address, { ...address, latitude: 0 },
      { ...address, facilityId: "equator", latitude: 0 },
    ], 10);
    expect(locations.get("source")?.coordinates).toEqual([40.776, -73.954]);
    expect(locations.get("equator")?.coordinates[0]).toBe(0);
    expect(storeLocations([{ ...address, fromDate: 11 }, { ...address, thruDate: 10 }], 10).size).toBe(0);
  });
  it("measures straight-line miles and preserves the shipping direction", () => {
    const route = routeBetween({ coordinates: [40.776, -73.954], country: "US" }, { coordinates: [40.759, -73.968], country: "USA" });
    expect(route.miles).toBeCloseTo(1.38, 1);
    const url = new URL(route.directions);
    expect(url.searchParams.get("origin")).toBe("40.776,-73.954");
    expect(url.searchParams.get("destination")).toBe("40.759,-73.968");
    const same = { coordinates: [40, -75] as [number, number] };
    expect(routeBetween(same, same).miles).toBe(0);
  });
});
