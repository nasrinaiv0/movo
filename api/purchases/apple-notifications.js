"use strict";
const {
  verifyAppleNotification,
  decodeAppleTransaction,
  verifyApple,
  getProduct,
  appleEntitlement,
} = require("../lib/purchaseVerification");
const S = require("../lib/iapSecurity");
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return S.json(res, 405, { error: "method_not_allowed" });
  }
  try {
    const input = S.body(S.appleSchema, req);
    const event = await verifyAppleNotification(input.signedPayload);
    if (
      typeof event.notificationUUID !== "string" ||
      event.notificationUUID.length > 200 ||
      !event.notificationUUID
    )
      throw new Error("invalid_request");
    const db = S.adminClient();
    if (await S.duplicate(db, "apple", event.notificationUUID))
      return S.json(res, 200, { received: true, duplicate: true });
    if (!event.data?.signedTransactionInfo) {
      if (event.notificationType === "TEST")
        return S.json(res, 200, { received: true });
      throw new Error("invalid_request");
    }
    const jws = event.data.signedTransactionInfo;
    const { transaction: tx, environment } = await decodeAppleTransaction(jws);
    if (event.data.environment !== (environment === "sandbox" ? "Sandbox" : "Production"))
      throw new Error("invalid_request");
    const key = String(tx.originalTransactionId || "");
    if (!key) throw new Error("invalid_request");
    await S.lease(db, "apple", key, async (fence) => {
      const existing = await S.owner(db, "apple", key);
      // A test event cannot create an unowned tombstone in the production identity namespace.
      // The signed-in purchase/restore path claims and verifies test purchases first.
      if (!existing && environment === "sandbox") return;
      const revoked = ["REFUND", "REVOKE"].includes(event.notificationType);
      let verified;
      if (existing)
        verified = revoked
          ? appleEntitlement(tx, environment, existing.user_id)
          : await verifyApple(jws, existing.user_id);
      else {
        if (!revoked) throw new Error("iap_owner_unknown");
        if (!getProduct(tx.productId, "apple") || !tx.transactionId)
          throw new Error("invalid_request");
        verified = {
          platform: "apple",
          storeSubscriptionKey: key,
          storeTransactionId: String(tx.transactionId),
          environment: "production",
        };
      }
      if (revoked) {
        verified.status = "revoked";
        verified.paidVerified = false;
        verified.eventAt = new Date(event.signedDate).toISOString();
      }
      await S.commit(
        db,
        existing?.user_id || null,
        verified,
        fence,
        event.notificationUUID,
      );
    });
    return S.json(res, 200, { received: true });
  } catch (error) {
    return S.failure(res, error);
  }
};
