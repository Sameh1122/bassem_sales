import { findSku, round2 } from './pricingEngine.js';

export function getAgentStockMap(store, agentId) {
  if (!store.van_stock || typeof store.van_stock !== 'object' || Array.isArray(store.van_stock)) {
    store.van_stock = {};
  }
  const key = String(agentId);
  if (!store.van_stock[key] || typeof store.van_stock[key] !== 'object' || Array.isArray(store.van_stock[key])) {
    store.van_stock[key] = {};
  }
  return store.van_stock[key];
}

export function recomputeClosingPieces(entry) {
  const opening = Number(entry.openingPieces) || 0;
  const loaded = Number(entry.loadedPieces) || 0;
  const sold = Number(entry.soldPieces) || 0;
  const rtvGood = Number(entry.rtvGoodPieces) || 0;
  // Invariant: bad/expired returns (rtvBadPieces) are quarantined and NEVER enter sellable closingPieces
  entry.closingPieces = Math.max(0, Math.round(opening + loaded - sold + rtvGood));
  return entry.closingPieces;
}

export function getOrCreateSkuStock(store, agentId, skuCode, nowIso = new Date().toISOString()) {
  const agentMap = getAgentStockMap(store, agentId);
  const code = String(skuCode).trim().toUpperCase();
  if (!agentMap[code]) {
    agentMap[code] = {
      agentId: Number(agentId),
      skuCode: code,
      openingPieces: 0,
      loadedPieces: 0,
      soldPieces: 0,
      rtvGoodPieces: 0,
      rtvBadPieces: 0,
      closingPieces: 0,
      updatedAt: nowIso
    };
  }
  recomputeClosingPieces(agentMap[code]);
  return agentMap[code];
}

export function formatStockEntry(store, entry) {
  const sku = findSku(store, entry.skuCode);
  const caseFactor = Number(sku?.uomConversions?.case) > 0 ? Number(sku.uomConversions.case) : 24;
  const closing = recomputeClosingPieces(entry);
  const closingCases = Math.floor(closing / caseFactor);
  const closingRemainderPieces = closing % caseFactor;
  return {
    ...entry,
    skuName: sku?.nameEn || sku?.name || entry.skuCode,
    caseFactor,
    closingCases,
    closingRemainderPieces,
    closingCasesExact: round2(closing / caseFactor)
  };
}

/**
 * Checks whether an agent's van has enough sellable closingPieces for all line items.
 * Aggregates requested basePieces per SKU across multiple lines (including FOC lines).
 */
export function checkVanStockAvailability(store, agentId, pricedItems = []) {
  const requestedBySku = new Map();
  for (const item of pricedItems) {
    const code = (item?.skuCode || '').toString().trim().toUpperCase();
    if (!code) continue;
    const pieces = Math.max(0, Math.round(Number(item.basePieces ?? item.qty ?? 0)));
    if (pieces <= 0) continue;
    requestedBySku.set(code, (requestedBySku.get(code) || 0) + pieces);
  }

  const agentMap = getAgentStockMap(store, agentId);
  const shortages = [];

  for (const [skuCode, requestedPieces] of requestedBySku.entries()) {
    const entry = agentMap[skuCode];
    const availablePieces = entry ? recomputeClosingPieces(entry) : 0;
    if (availablePieces < requestedPieces) {
      shortages.push({
        skuCode,
        availablePieces,
        requestedPieces,
        shortfallPieces: requestedPieces - availablePieces
      });
    }
  }

  if (shortages.length > 0) {
    return {
      ok: false,
      shortage: shortages[0],
      shortages
    };
  }

  return { ok: true, requestedBySku };
}

/**
 * Atomically deducts soldPieces from van_stock for an agent after availability is verified.
 */
export function deductVanStockForOrder(store, agentId, pricedItems = [], nowIso = new Date().toISOString()) {
  const check = checkVanStockAvailability(store, agentId, pricedItems);
  if (!check.ok) {
    return check;
  }

  const deducted = [];
  for (const [skuCode, pieces] of check.requestedBySku.entries()) {
    const entry = getOrCreateSkuStock(store, agentId, skuCode, nowIso);
    entry.soldPieces = Math.round((Number(entry.soldPieces) || 0) + pieces);
    recomputeClosingPieces(entry);
    entry.updatedAt = nowIso;
    deducted.push({
      skuCode,
      deductedPieces: pieces,
      remainingClosingPieces: entry.closingPieces
    });
  }

  return { ok: true, deducted };
}
