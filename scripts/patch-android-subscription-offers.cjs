// Reproducible, fail-closed Android-only patch of the locked MPL-2.0 Capgo 8.9.6 bridge.
// The upstream source remains under its original license. No network access or dependency upgrade.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const oldSelection = "                                // list the SubscriptionOfferDetails and find the one who match the planIdentifier if not found get the first one\n                                ProductDetails.SubscriptionOfferDetails selectedOfferDetails = null;\n                                assert productDetailsItem.getSubscriptionOfferDetails() != null;\n                                NativePurchasesLog.d(\n                                    TAG,\n                                    \"Available offer details count: \" + productDetailsItem.getSubscriptionOfferDetails().size()\n                                );\n                                for (ProductDetails.SubscriptionOfferDetails offerDetails : productDetailsItem.getSubscriptionOfferDetails()) {\n                                    NativePurchasesLog.d(TAG, \"Checking offer: \" + offerDetails.getBasePlanId());\n                                    if (offerDetails.getBasePlanId().equals(planIdentifier)) {\n                                        selectedOfferDetails = offerDetails;\n                                        NativePurchasesLog.d(TAG, \"Found matching plan: \" + planIdentifier);\n                                        break;\n                                    }\n                                }\n                                if (selectedOfferDetails == null) {\n                                    selectedOfferDetails = productDetailsItem.getSubscriptionOfferDetails().get(0);\n                                    NativePurchasesLog.d(TAG, \"Using first available offer: \" + selectedOfferDetails.getBasePlanId());\n                                }\n                                productDetailsParams.setOfferToken(selectedOfferDetails.getOfferToken());\n                                NativePurchasesLog.d(\n                                    TAG,\n                                    \"Set offer token: \" + NativePurchasesLog.redactSensitive(selectedOfferDetails.getOfferToken())\n                                );\n";
const newSelection = "                                // MOVO_SUBSCRIPTION_OFFER_SELECTION_V1: never substitute a different quoted offer or plan.\n                                List<ProductDetails.SubscriptionOfferDetails> offers = productDetailsItem.getSubscriptionOfferDetails();\n                                ProductDetails.SubscriptionOfferDetails selectedOfferDetails =\n                                    MovoSubscriptionOfferSelector.select(\n                                        offers, planIdentifier, offerToken,\n                                        ProductDetails.SubscriptionOfferDetails::getBasePlanId,\n                                        ProductDetails.SubscriptionOfferDetails::getOfferId,\n                                        ProductDetails.SubscriptionOfferDetails::getOfferToken\n                                    );\n                                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK\n                                    || !productIdentifier.equals(productDetailsItem.getProductId())\n                                    || selectedOfferDetails == null) {\n                                    closeBillingClient();\n                                    call.reject(\"The selected Google Play offer changed. Refresh prices and try again.\", \"MB-OFFER-CHANGED\");\n                                    return;\n                                }\n                                productDetailsParams.setOfferToken(selectedOfferDetails.getOfferToken());\n";
function patchSubscriptionSource(source) {
  if (source.includes(newSelection) && !source.includes(oldSelection)) return source;
  if (source.split(oldSelection).length !== 2 || source.includes('MOVO_SUBSCRIPTION_OFFER_SELECTION_V1')) {
    throw new Error('Locked Android purchase bridge source drift; review the subscription patch before building.');
  }
  return source.replace(oldSelection, newSelection);
}
function apply() {
  const plugin = path.join(root, 'node_modules', '@capgo', 'native-purchases');
  const version = JSON.parse(fs.readFileSync(path.join(plugin, 'package.json'), 'utf8')).version;
  if (version !== '8.9.6') throw new Error('Unsupported Android purchase bridge version; review the offer selection patch.');
  const folder = path.join(plugin, 'android/src/main/java/ee/forgr/nativepurchases');
  const source = path.join(folder, 'NativePurchasesPlugin.java');
  const before = fs.readFileSync(source, 'utf8');
  const after = patchSubscriptionSource(before);
  const helper = fs.readFileSync(path.join(root, 'android/billing/MovoSubscriptionOfferSelector.java'), 'utf8');
  const target = path.join(folder, 'MovoSubscriptionOfferSelector.java');
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== helper) fs.writeFileSync(target, helper);
  if (before !== after) fs.writeFileSync(source, after);
  console.log('MOVO Android subscription offer policy verified (Capgo 8.9.6)');
}
if (require.main === module) apply();
module.exports = { patchSubscriptionSource, oldSelection, newSelection };
