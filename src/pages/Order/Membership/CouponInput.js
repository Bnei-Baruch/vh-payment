import React, { useState } from "react";
import { Box, Button, TextField, Typography } from "@material-ui/core";
import { useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import { useHistory } from "react-router-dom";

import { redeemCoupon, formatChargeDay } from "../../../services/couponservice";
import { createScheduledOrder } from "../../../services/orderservice";
import { getProfile } from "../../../services/userservice";
import { setMembershipProduct, setCouponMessage } from "../../../redux/actions/orderActions";

// Coupon redemption on the membership price-summary step. On success it clears
// the cached membership product, which makes useMembershipProduct re-fetch the
// price — the coupon then shows in the pricing breakdown (v2Details.discounts).
// A pay-at-course-end coupon (charge_on) charges nothing now: it registers a
// scheduled order at once, and "Save card" opens the update-card screen for it.
export default function CouponInput() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const history = useHistory();
  const user = useSelector((state) => state.user);
  const currency = useSelector((state) => state.currency);
  const language = useSelector((state) => state.language);
  const membership = useSelector((state) => state.order.membershipProduct);
  const couponMessage = useSelector((state) => state.order.couponMessage); // { text, orderId }
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const showError = (errCode) =>
    setError(t(`membership.coupon.${errCode}`, { defaultValue: t("membership.coupon.error") }));

  const onApply = async () => {
    const trimmed = code.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await redeemCoupon(trimmed);
      const { benefit_end, charge_on } = result.data.data; // inclusive YYYY-MM-DD days from server
      if (charge_on) await registerScheduled(); // priced on the charge day: no re-fetch, which could fail and hide "Save card"
      else {
        dispatch(setCouponMessage({ text: t("membership.coupon.applied", { date: formatChargeDay(benefit_end) }), orderId: couponMessage?.orderId }));
        dispatch(setMembershipProduct(undefined)); // triggers pricing re-fetch
      }
    } catch (e) {
      const { code: errCode, charge_on } = e?.response?.data || {};
      // Redeemed before but the registration failed: retry it (idempotent).
      if (errCode === "coupon_already_redeemed" && charge_on) {
        await registerScheduled();
      } else showError(errCode);
    }
    setSubmitting(false);
  };

  // Creates (or, being idempotent, returns the open) scheduled order; "Save card" then opens its card screen.
  const registerScheduled = async () => {
    try {
      const profileData = await getProfile(user.keycloak.subject);
      const plan = membership?.plans?.find((x) => x.name === "automatic");
      const result = await createScheduledOrder({
        FirstName: user.profile.firstName,
        LastName: user.profile.lastName,
        Email: user.profile.email,
        Phone: profileData?.mobile_number || "",
        Country: profileData?.country || "",
        UserKey: user.keycloak.subject,
        Currency: currency.id?.toUpperCase(),
        Organization: plan?.product?.organization,
        OrderLanguage: language.id.toUpperCase(),
        Amount: plan?.price?.[currency.id]?.amount,
      });
      const { ID, StartingDate } = result.data.data;
      dispatch(setCouponMessage({ text: t("membership.coupon.scheduled", { date: formatChargeDay(StartingDate) }), orderId: ID }));
    } catch (e) {
      const errCode = e?.response?.data?.code;
      if (errCode === "coupon_active_member") {
        dispatch(setCouponMessage({ text: t("membership.coupon.coupon_active_member") }));
        dispatch(setMembershipProduct(undefined)); // shows the lowered price; there is no "Save card" to hide
      } else showError(errCode);
    }
  };

  return (
    <Box style={{ maxWidth: 400, width: "100%", margin: "auto" }}>
      <Typography variant="subtitle2" style={{ marginBottom: 8 }}>
        {t("membership.coupon.title")}
      </Typography>
      <Box display="flex" style={{ gap: 8 }}>
        <TextField
          fullWidth
          size="small"
          variant="outlined"
          placeholder={t("membership.coupon.placeholder")}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === "Enter") onApply();
          }}
          disabled={submitting}
        />
        <Button variant="contained" color="primary" onClick={onApply} disabled={submitting || !code.trim()}>
          {t("membership.coupon.apply")}
        </Button>
      </Box>
      {couponMessage && !error && (
        <Typography variant="body2" style={{ color: "green", marginTop: 8 }}>
          {couponMessage.text}
        </Typography>
      )}
      {couponMessage?.orderId && (
        <Button variant="contained" color="primary" style={{ marginTop: 8 }} onClick={() => history.push(`/pay/membership/payment/update/${couponMessage.orderId}`)}>
          {t("membership.coupon.save_card")}
        </Button>
      )}
      {error && (
        <Typography variant="body2" style={{ color: "red", marginTop: 8 }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}
