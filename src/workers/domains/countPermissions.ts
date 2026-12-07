import { workerPost } from "@common/core/workerRemoteApi";
import { defineSyncDomain } from "@common/db/sync/defineSyncDomain";
import { inventoryDb } from "../../db/inventoryDb";
import { type PermissionGroup, permissionCards } from "../../types/countPermission";

export const countPermissionsDomain = defineSyncDomain({
  name: "countPermissions",
  table: "countPermissions",
  label: "Store count permissions",
  syncClass: "A",
  async sync(ctx) {
    const groups = new Map(permissionCards.map(card => [card.id, [] as PermissionGroup[]]));
    const response = await workerPost(ctx, "oms/dataDocumentView", {
      dataDocumentId: "SecurityGroupAndPermission",
      filterByDate: true,
      customParametersMap: {
        permissionId: permissionCards.map(card => card.id).join(","),
        permissionId_op: "in",
        groupTypeEnumId: "PRM_CLASS_TYPE",
        groupTypeEnumId_op: "equals",
        groupTypeEnumId_not: "Y",
        orderByField: "permissionId,groupId,fromDate",
        pageNoLimit: true,
      },
    });
    if(!Array.isArray(response?.entityValueList)) {throw new Error("Could not read store count permissions");}
    for(const row of response.entityValueList) {
      const assigned = groups.get(row.permissionId);
      if(!assigned || !row.groupId || row.fromDate == null) {throw new Error("Invalid store count permission");}
      assigned.push({ groupId: row.groupId, groupName: row.groupName, fromDate: row.fromDate });
    }

    const permissions = Array.from(groups, ([permissionId, grants]) => ({ permissionId, groups: grants }));

    return inventoryDb.entity(inventoryDb.tables.countPermissions).upsertMany(permissions);
  },
});
