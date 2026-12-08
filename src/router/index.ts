import { Login, commonUtil, translate, useAuth } from "@common";
import { createRouter, createWebHistory } from "@ionic/vue-router";
import type { RouteLocationNormalized, RouteRecordRaw } from "vue-router";
import { Actions } from "@/authorization/actions";
import { useUserStore } from "@/store/user";

const InventoryReports = () => import("@/views/InventoryReports.vue");
const Settings = () => import("@/views/Settings.vue");

// Cycle Count Admin (excluding store execution views)
const CycleCountFind = () => import("@/views/cycle-count/CycleCountFind.vue");
const AssignedDetail = () => import("@/views/cycle-count/AssignedDetail.vue");
const PendingReviewDetail = () => import("@/views/cycle-count/PendingReviewDetail.vue");
const ClosedDetail = () => import("@/views/cycle-count/ClosedDetail.vue");
const CreateCycleCount = () => import("@/views/cycle-count/CreateCycleCount.vue");
const CycleCountBulkUpload = () => import("@/views/cycle-count/CycleCountBulkUpload.vue");
const ExportHistory = () => import("@/views/cycle-count/ExportHistory.vue");
const StorePermissions = () => import("@/views/cycle-count/StorePermissions.vue");

// Transfers
const TransferDashboard = () => import("@/views/transfers/TransferDashboard.vue");
const TransferOrders = () => import("@/views/transfers/TransferOrders.vue");
const TransferOrderDetail = () => import("@/views/transfers/TransferOrderDetail.vue");
const CreateTransferOrder = () => import("@/views/transfers/CreateTransferOrder.vue");
const TransferBulkUpload = () => import("@/views/transfers/TransferBulkUpload.vue");
const InventoryTransfers = () => import("@/views/transfers/InventoryTransfers.vue");

// Inventory Find & Detail
const Inventory = () => import("@/views/inventory/Inventory.vue");
const InventoryDetail = () => import("@/views/inventory/InventoryDetail.vue");

const authGuard = (to: RouteLocationNormalized) => {
  if(!useAuth().isAuthenticated.value) {
    localStorage.setItem("requestedPagePath", to.path);

    return { path: "/login" };
  }
};

const loginGuard = () => {
  if(useAuth().isAuthenticated.value) {
    return { path: "/reports" };
  }
};

const requirePermission = (permissionId: string) => (to: RouteLocationNormalized) => {
  const login = authGuard(to);
  if(login) {return login;}
  if(!useUserStore().hasPermission(permissionId)) {
    commonUtil.showToast(translate("You do not have permission to view this page."));

    return { path: "/reports" };
  }
};

const routes: Array<RouteRecordRaw> = [
  { path: "/", redirect: "/reports" },
  { path: "/login", name: "Login", component: Login, beforeEnter: loginGuard },
  { path: "/reports", name: "InventoryReports", component: InventoryReports, beforeEnter: authGuard },
  { path: "/settings", name: "Settings", component: Settings, beforeEnter: authGuard },

  // Cycle Count Admin routes
  { path: "/assigned", name: "Assigned", component: CycleCountFind, props: { queue: "assigned" }, beforeEnter: requirePermission(Actions.APP_COUNT_ASSIGNED_VIEW) },
  { path: "/assigned/:workEffortId", name: "AssignedDetail", component: AssignedDetail, props: true, beforeEnter: requirePermission(Actions.APP_COUNT_ASSIGNED_VIEW) },
  { path: "/pending-review", name: "PendingReview", component: CycleCountFind, props: { queue: "pendingReview" }, beforeEnter: requirePermission(Actions.APP_COUNT_PENDING_REVIEW_VIEW) },
  { path: "/pending-review/:workEffortId", name: "PendingReviewDetail", component: PendingReviewDetail, props: true, beforeEnter: requirePermission(Actions.APP_COUNT_PENDING_REVIEW_VIEW) },
  { path: "/closed", name: "Closed", component: CycleCountFind, props: { queue: "closed" }, beforeEnter: requirePermission(Actions.APP_COUNT_CLOSED_VIEW) },
  { path: "/closed/:workEffortId", name: "ClosedDetail", component: ClosedDetail, props: true, beforeEnter: requirePermission(Actions.APP_COUNT_CLOSED_VIEW) },
  { path: "/variances/reasons", name: "VarianceReasons", component: () => import("@/views/cycle-count/VarianceReasons.vue"), beforeEnter: requirePermission(Actions.APP_INV_COUNT_ADMIN) },
  { path: "/variances", name: "Variances", component: () => import("@/views/cycle-count/Variances.vue"), beforeEnter: requirePermission(Actions.APP_VARIANCE_VIEW) },
  { path: "/create-cycle-count", name: "CreateCycleCount", component: CreateCycleCount, beforeEnter: requirePermission(Actions.APP_COUNT_CREATE) },
  { path: "/cycle-count-bulk-upload", name: "CycleCountBulkUpload", component: CycleCountBulkUpload, beforeEnter: requirePermission(Actions.APP_COUNT_BULK_UPLOAD) },
  { path: "/export-history", name: "ExportHistory", component: ExportHistory, beforeEnter: requirePermission(Actions.APP_COUNT_EXPORT_HISTORY) },
  { path: "/store-permissions", name: "StorePermissions", component: StorePermissions, beforeEnter: requirePermission(Actions.APP_COUNT_STORE_PERMISSIONS) },

  { path: "/purchase-orders", name: "PurchaseOrders", component: () => import("@/views/purchase/PurchaseOrders.vue"), beforeEnter: requirePermission(Actions.APP_PURCHASE_ORDER_VIEW) },
  { path: "/purchase-orders/:orderId", name: "PurchaseOrderDetail", component: () => import("@/views/purchase/PurchaseOrderDetail.vue"), props: true, beforeEnter: requirePermission(Actions.APP_PURCHASE_ORDER_VIEW) },

  // Transfers routes
  {
    path: "/transfers/plan", component: () => import("@/views/transfers/TransferPlanningLayout.vue"), beforeEnter: requirePermission(Actions.APP_TRANSFERS_VIEW),
    children: [
      { path: "", name: "PlanTransfers", component: () => import("@/views/transfers/PlanTransfers.vue") },
      { path: "opportunities/:styleId/:facilityId/:color?", name: "TransferOpportunity", component: () => import("@/views/transfers/TransferOpportunity.vue"), props: true },
    ],
  },
  { path: "/transfers/plan/draft", name: "PlannedTransferOrder", component: CreateTransferOrder, beforeEnter: requirePermission(Actions.APP_TRANSFER_ORDER_CREATE) },
  { path: "/transfers/dashboard", name: "TransferDashboard", component: TransferDashboard, beforeEnter: requirePermission(Actions.APP_TRANSFERS_VIEW) },
  { path: "/transfers/orders", name: "TransferOrders", component: TransferOrders, beforeEnter: requirePermission(Actions.APP_TRANSFERS_VIEW) },
  { path: "/transfers/orders/:orderId", name: "TransferOrderDetail", component: TransferOrderDetail, props: true, beforeEnter: requirePermission(Actions.APP_TRANSFERS_VIEW) },
  { path: "/transfers/create-order", name: "CreateTransferOrder", component: CreateTransferOrder, beforeEnter: requirePermission(Actions.APP_TRANSFER_ORDER_CREATE) },
  { path: "/transfers/bulk-upload", name: "TransferBulkUpload", component: TransferBulkUpload, beforeEnter: requirePermission(Actions.APP_TRANSFER_ORDER_CREATE) },
  { path: "/transfers/inventory", name: "InventoryTransfers", component: InventoryTransfers, beforeEnter: requirePermission(Actions.APP_TRANSFERS_VIEW) },
  { path: "/transfers/discrepancies", redirect: to => ({ path: "/transfers/dashboard", query: to.query, hash: "#receiving" }) },

  // Inventory Find & Detail
  { path: "/inventory", name: "Inventory", component: Inventory, beforeEnter: requirePermission(Actions.APP_INVENTORY_VIEW) },
  { path: "/inventory/:productId", name: "Inventory detail", component: InventoryDetail, props: true, beforeEnter: requirePermission(Actions.APP_INVENTORY_VIEW) },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
