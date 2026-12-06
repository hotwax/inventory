import { useSeedData } from "@common/db";
import { computed } from "vue";
import { bootstrapState, startAppDbSync } from "@/db/appDbSync";

interface Facility {
  facilityId: string;
  facilityName?: string;
  facilityTypeId?: string;
  parentTypeId?: string;
}

function isPhysical(facility: Facility) {
  return facility.facilityTypeId !== "VIRTUAL_FACILITY" && facility.parentTypeId !== "VIRTUAL_FACILITY";
}

function storeLocations(facilities: Facility[], memberships: Record<string, any>[]) {
  const ids = new Set(memberships.map(row => row.facilityId));

  return facilities.filter(facility => ids.has(facility.facilityId));
}

async function waitForDirectories(...domains: string[]) {
  await startAppDbSync();
  for(const domain of ["__start", ...domains]) {
    if(bootstrapState.errors[domain]) {throw new Error(bootstrapState.errors[domain]);}
  }
}

export function useInventoryFacilities(storeId: () => string = () => "") {
  const seed = useSeedData();
  const facilities = computed(() => (seed.facilities() as Facility[]).filter(isPhysical));
  const members = computed(() => storeLocations(seed.facilities() as Facility[], seed.productStoreFacilities(storeId())));
  const storeFacilities = computed(() => members.value.filter(isPhysical));
  const configFacilities = computed(() => members.value.filter(row => row.facilityTypeId === "CONFIGURATION"));

  async function readAllFacilities() {
    const { data, synced } = seed.facilities.withSync();
    if(synced) {return data as Facility[];}
    await waitForDirectories("facility");

    return await seed.getFacilities() as Facility[];
  }

  async function readRetailStores() {
    return (await readAllFacilities()).filter(s => s.facilityTypeId === "RETAIL_STORE" || s.parentTypeId === "RETAIL_STORE");
  }

  // Validate deep links and inventory scope against the complete store membership on a cold launch.
  async function readStoreFacilities() {
    if(seed.facilities.withSync().synced && seed.productStoreFacilities.withSync(storeId()).synced) {return storeFacilities.value;}
    await waitForDirectories("facility", "productStoreFacility");
    const [locations, memberships] = await Promise.all([seed.getFacilities(), seed.getProductStoreFacilities(storeId())]);

    return storeLocations(locations as Facility[], memberships).filter(isPhysical);
  }

  return { facilities, storeFacilities, configFacilities, readAllFacilities, readRetailStores, readStoreFacilities };
}
