import { commonUtil, logger, translate } from "@common";
import { reactive, ref } from "vue";
import { containsActiveProduct, useOrderStore } from "@/store/order";

interface OrderProduct {
  productId: string;
  sku?: string;
}

export function useOrderQueue() {
  const orders = useOrderStore();
  const pendingProductIds = reactive(new Set<string>());
  const showBulkProgress = ref(false);
  // OMS assigns item sequence IDs. Submit one item at a time for this order.
  let previous = Promise.resolve();

  function isProductInOrder(productId: string) {
    return containsActiveProduct(orders.current.items ?? [], productId);
  }

  function addProduct(product: OrderProduct) {
    const { orderId, facilityId } = orders.current;
    const { productId } = product;
    const shipGroup = orders.current.shipGroupSeqId ?? "00001";
    if(!orderId || !productId || pendingProductIds.has(productId) || isProductInOrder(productId)) {return;}
    pendingProductIds.add(productId);
    if(pendingProductIds.size > 1) {showBulkProgress.value = true;}

    previous = previous.then(async () => {
      try {
        const item = await orders.addProductLine(orderId, shipGroup, facilityId, productId, 1);
        if(orders.current.orderId === orderId) {
          orders.current.items ||= [];
          orders.current.items.push(item);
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
