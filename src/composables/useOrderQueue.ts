import { commonUtil, logger, translate } from "@common";
import { reactive, ref } from "vue";
import { useOrderStore } from "@/store/order";
import { useUtilStore } from "@/store/util";

interface OrderProduct {
  productId: string;
  sku?: string;
}

export function useOrderQueue() {
  const orders = useOrderStore();
  const util = useUtilStore();
  const pendingProductIds = reactive(new Set<string>());
  const showBulkProgress = ref(false);
  // OMS assigns item sequence IDs. Submit one item at a time for this order.
  let previous = Promise.resolve();

  function isProductInOrder(productId: string) {
    return orders.current.items?.some((item: any) => item.productId === productId && item.statusId !== "ITEM_CANCELLED");
  }

  function addProduct(product: OrderProduct) {
    const { orderId, facilityId } = orders.current;
    const { productId, sku } = product;
    if(!orderId || !productId || pendingProductIds.has(productId) || isProductInOrder(productId)) {return;}
    pendingProductIds.add(productId);
    if(pendingProductIds.size > 1) {showBulkProgress.value = true;}

    previous = previous.then(async () => {
      try {
        const costs = await util.fetchProductsAverageCost([productId], facilityId);
        const item = {
          orderId,
          productId,
          shipGroupSeqId: "00001",
          quantity: 1,
          idType: "SKU",
          idValue: sku,
          unitPrice: costs[productId] || 0,
          unitListPrice: 0,
        };
        const response = await orders.addOrderItem(item);
        if(commonUtil.hasError(response)) {throw response.data;}
        if(orders.current.orderId === orderId) {
          orders.current.items ||= [];
          orders.current.items.push({ ...item, statusId: "ITEM_CREATED", orderItemSeqId: response.data.orderItemSeqId });
        }
      } catch (error) {
        logger.error("Failed to add product to order", error);
        commonUtil.showToast(`${translate("Failed to add product to order")}. ${commonUtil.getErrorMessage(error)}`, { position: "top" });
      } finally {
        pendingProductIds.delete(productId);
        if(!pendingProductIds.size) {showBulkProgress.value = false;}
      }
    });

    return previous;
  }

  return { addProduct, isProductInOrder, pendingProductIds, showBulkProgress };
}
