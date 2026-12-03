// MOVO fail-closed patch for the locked MPL-2.0 Capgo 8.10.0 bridge.
// Exact tagged Git blob required; npm ci separately checks lockfile integrity.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const expectedVersion = '8.10.0';
const expectedSourceBlob = 'a304e71e3838c60a3baa693c2d306bfc5e0c45d1';
const oldSelection = "                                NativePurchasesLog.d(TAG, \"Processing subscription product\");\n                                // Prefer an explicit offerToken, then the planIdentifier's base\n                                // plan, then the first offer. See SubscriptionOfferSelector.\n                                List<ProductDetails.SubscriptionOfferDetails> subscriptionOffers =\n                                    productDetailsItem.getSubscriptionOfferDetails();\n                                NativePurchasesLog.d(\n                                    TAG,\n                                    \"Available offer details count: \" + (subscriptionOffers == null ? 0 : subscriptionOffers.size())\n                                );\n\n                                SubscriptionOfferPurchaseResult subscriptionSelection = resolveSubscriptionOfferForPurchase(\n                                    subscriptionOffers,\n                                    planIdentifier,\n                                    offerToken\n                                );\n                                if (subscriptionSelection.outcome == SubscriptionOfferPurchaseOutcome.NO_OFFERS) {\n                                    NativePurchasesLog.w(TAG, \"No subscription offer details found for product: \" + productIdentifier);\n                                    abortPurchaseClientFlow(\n                                        purchaseClient,\n                                        call,\n                                        \"No subscription offer details found for product: \" + productIdentifier\n                                    );\n                                    return;\n                                }\n                                if (subscriptionSelection.outcome == SubscriptionOfferPurchaseOutcome.OFFER_TOKEN_NOT_FOUND) {\n                                    rejectOfferTokenNotFoundForPurchase(call, productIdentifier, purchaseClient);\n                                    return;\n                                }\n\n";
const newSelection = "                                NativePurchasesLog.d(TAG, \"Processing subscription product\");\n                                // MOVO_SUBSCRIPTION_OFFER_SELECTION_V2: require the requested product and base plan.\n                                if (!productIdentifier.equals(productDetailsItem.getProductId())) {\n                                    rejectOfferTokenNotFoundForPurchase(call, productIdentifier, purchaseClient);\n                                    return;\n                                }\n                                List<ProductDetails.SubscriptionOfferDetails> subscriptionOffers =\n                                    productDetailsItem.getSubscriptionOfferDetails();\n                                NativePurchasesLog.d(\n                                    TAG,\n                                    \"Available offer details count: \" + (subscriptionOffers == null ? 0 : subscriptionOffers.size())\n                                );\n\n                                SubscriptionOfferPurchaseResult subscriptionSelection = resolveSubscriptionOfferForPurchase(\n                                    subscriptionOffers,\n                                    planIdentifier,\n                                    offerToken\n                                );\n                                if (subscriptionSelection.outcome == SubscriptionOfferPurchaseOutcome.NO_OFFERS) {\n                                    NativePurchasesLog.w(TAG, \"No subscription offer details found for product: \" + productIdentifier);\n                                    abortPurchaseClientFlow(\n                                        purchaseClient,\n                                        call,\n                                        \"No subscription offer details found for product: \" + productIdentifier\n                                    );\n                                    return;\n                                }\n                                if (subscriptionSelection.outcome == SubscriptionOfferPurchaseOutcome.OFFER_TOKEN_NOT_FOUND) {\n                                    rejectOfferTokenNotFoundForPurchase(call, productIdentifier, purchaseClient);\n                                    return;\n                                }\n\n";
const oldResolver = "        int selectedIndex = SubscriptionOfferSelector.selectIndex(\n            SubscriptionOfferSelector.adapt(subscriptionOffers),\n            planIdentifier,\n            offerToken\n        );\n        if (selectedIndex == SubscriptionOfferSelector.NOT_FOUND) {\n            return SubscriptionOfferPurchaseResult.offerTokenNotFound();\n        }\n        ProductDetails.SubscriptionOfferDetails selected = subscriptionOffers.get(selectedIndex);\n        return SubscriptionOfferPurchaseResult.ok(selected.getOfferToken(), selected.getBasePlanId());";
const newResolver = "        ProductDetails.SubscriptionOfferDetails selected = MovoSubscriptionOfferSelector.select(\n            subscriptionOffers, planIdentifier, offerToken,\n            ProductDetails.SubscriptionOfferDetails::getBasePlanId,\n            ProductDetails.SubscriptionOfferDetails::getOfferId,\n            ProductDetails.SubscriptionOfferDetails::getOfferToken\n        );\n        if (selected == null) {\n            return SubscriptionOfferPurchaseResult.offerTokenNotFound();\n        }\n        return SubscriptionOfferPurchaseResult.ok(selected.getOfferToken(), selected.getBasePlanId());";
function replaceExact(source, before, after) {
  if (source.split(before).length !== 2) throw new Error('Locked Android purchase bridge source drift; review the subscription patch before building.');
  return source.replace(before, after);
}
function patchSubscriptionSource(source) {
  if (source.includes(newSelection) && source.includes(newResolver) && !source.includes(oldSelection) && !source.includes(oldResolver)) {
    if (source.split(newSelection).length !== 2 || source.split(newResolver).length !== 2) throw new Error('Duplicate patched subscription policy.');
    return source;
  }
  if (source.includes('MOVO_SUBSCRIPTION_OFFER_SELECTION_V2')) throw new Error('Incomplete subscription policy.');
  return replaceExact(replaceExact(source, oldResolver, newResolver), oldSelection, newSelection);
}
function sourceBlob(source) {
  const bytes = Buffer.from(source, 'utf8');
  return crypto.createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
}
function verifyTaggedSource(patched) {
  const original = replaceExact(replaceExact(patched, newResolver, oldResolver), newSelection, oldSelection);
  if (sourceBlob(original) !== expectedSourceBlob) throw new Error('Locked Capgo source fingerprint differs from reviewed tag; stop and review.');
}
function apply() {
  const plugin = path.join(root, 'node_modules', '@capgo', 'native-purchases');
  const version = JSON.parse(fs.readFileSync(path.join(plugin, 'package.json'), 'utf8')).version;
  if (version !== expectedVersion) throw new Error('Unsupported Android purchase bridge version; review the offer selection patch.');
  const folder = path.join(plugin, 'android/src/main/java/ee/forgr/nativepurchases');
  const source = path.join(folder, 'NativePurchasesPlugin.java');
  const before = fs.readFileSync(source, 'utf8');
  const after = patchSubscriptionSource(before);
  verifyTaggedSource(after);
  const helper = fs.readFileSync(path.join(root, 'android/billing/MovoSubscriptionOfferSelector.java'), 'utf8');
  const target = path.join(folder, 'MovoSubscriptionOfferSelector.java');
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== helper) fs.writeFileSync(target, helper);
  if (before !== after) fs.writeFileSync(source, after);
  console.log('MOVO Android subscription offer policy verified (Capgo 8.10.0)');
}
if (require.main === module) apply();
module.exports = { patchSubscriptionSource, verifyTaggedSource, oldSelection, newSelection, oldResolver, newResolver, expectedSourceBlob };
