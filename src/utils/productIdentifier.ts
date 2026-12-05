import { commonUtil } from "@common";

function normalizeProduct(product: any) {
  if(!product) {return {};}

  const goodIdentifications = Array.isArray(product.goodIdentifications)
    ? product.goodIdentifications.map((identification: any) => {
      if(typeof identification === "string") {return identification;}

      const type = identification.type ||
          identification.goodIdentificationTypeId ||
          identification.idType ||
          identification.identKey ||
          identification.goodIdentificationType;
      const value = identification.value ||
          identification.idValue ||
          identification.identValue ||
          identification.goodIdentificationValue;

      return type && value ? { type, value } : identification;
    })
    : product.goodIdentifications;

  return {
    ...product,
    goodIdentifications
  }
}

function isUsableInternalName(value: any, productId: any) {
  if(!value) {return false;}
  const internalName = String(value).trim();
  if(!internalName || internalName === String(productId || "")) {return false;}

  return !/^\d{10,}$/.test(internalName);
}

function identifierValue(identifier: string, product: any) {
  const value = commonUtil.getProductIdentificationValue(identifier, product);
  if(value) {return value;}
  if(identifier === "groupName") {return product.parentProductName;}
  if(identifier === "SHOPIFY_PROD_SKU") {return commonUtil.getProductIdentificationValue("SKU", product);}

  return "";
}

export function getPrimaryProductIdentifier(productIdentificationPref: any, product: any) {
  const normalizedProduct = normalizeProduct(product);

  return identifierValue(productIdentificationPref?.primaryId || "SKU", normalizedProduct) ||
    identifierValue("SKU", normalizedProduct) ||
    (isUsableInternalName(normalizedProduct.internalName, normalizedProduct.productId) ? normalizedProduct.internalName : "") ||
    normalizedProduct.productName ||
    normalizedProduct.parentProductName ||
    normalizedProduct.title ||
    normalizedProduct.productId ||
    "";
}

export function getSecondaryProductIdentifier(productIdentificationPref: any, product: any) {
  if(productIdentificationPref?.secondaryId === "") {return "";}
  const normalizedProduct = normalizeProduct(product);

  return identifierValue(productIdentificationPref?.secondaryId || "productId", normalizedProduct) ||
    normalizedProduct.productId ||
    "";
}
