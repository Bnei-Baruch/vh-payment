import {
  Button,
  FormControl,
  FormLabel,
  Grid,
  Typography,
  Paper,
  InputAdornment,
  OutlinedInput,
  FormHelperText,
  Box,
  Tooltip,
} from "@material-ui/core";
import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import { useHistory, useParams } from "react-router-dom";
import styled from "styled-components";
import ContentLayout from "../../../layouts/ContentLayout";
import {
  getOrderByID,
  updateOrderById,
  updateCard,
  cardSuccessfullyUpdated,
  getCardDetails,
  cancelScheduledOrder,
} from "../../../services/orderservice";
import { formatChargeDay } from "../../../services/couponservice";
import { useMembershipProduct } from "../../../hooks/useMembershipProduct";
import Loader from "../../../components/Loader";
import SomethingWentWrong from "../SomethingWentWrong";
import InfoIcon from "@material-ui/icons/Info";
import { currencies } from "../../../shared/currencies";
import { setCurrency } from "../../../redux/actions/currencyActions";
import EditIcon from "@material-ui/icons/Edit";
import ErrorOutlineIcon from "@material-ui/icons/ErrorOutline";
import CheckCircleOutlineIcon from "@material-ui/icons/CheckCircleOutline";
import { getProfile } from "../../../services/userservice";

const FormContainer = styled(Grid)`
  & .MuiFormLabel-root {
    margin-bottom: 10px;
  }

  #standard-adornment-amount {
    width: 100%;
  }
`;
const PaymentTile = styled.div`
  padding: 0px;
  display: flex;
  align-items: baseline;
  span {
    padding: 5px 10px;
    border-radius: 50%;
    margin-right: 10px;
    margin-left: 10px;
    cursor: pointer;
  }
  span {
    -webkit-touch-callout: none; /* iOS Safari */
    -webkit-user-select: none; /* Safari */
    -khtml-user-select: none; /* Konqueror HTML */
    -moz-user-select: none; /* Old versions of Firefox */
    -ms-user-select: none; /* Internet Explorer/Edge */
    user-select: none; /* Non-prefixed version, currently supported by Chrome, Edge, Opera and Firefox */
  }
  span.grey {
    background-color: #9b9b9b;
    color: #fff;
    cursor: not-allowed;
  }
  span.regular {
    background-color: rgba(21, 101, 192, 1);
    color: #fff;
  }

  input {
    width: 50px;
  }
`;
const ElevatedContainer = styled(Paper)`
  padding: 15px;
  box-shadow: 0px 1px 4px rgba(0, 0, 0, 0.1);
  display: flex;
  align-items: center;
`;

const NotificationContainer = styled(Paper)`
  padding: 8px 15px;
  margin-left: 12px;
  color: #fff;
  background: ${(props) => props.color};
  font-size: 15px;
  font-weight: 600;
  display: flex;
  align-items: center;
`;

export default function UpdatePayment() {
  const { t } = useTranslation();
  const history = useHistory();
  const { orderId } = useParams();
  const dispatch = useDispatch();

  const user = useSelector((state) => state.user);
  const language = useSelector((state) => state.language);
  const currency = useSelector((state) => state.currency);
  const order = useSelector((state) => state.order);
  const [orderDetails, setOrderDetails] = useState(null);
  const [payClicked, setOnPayClicked] = useState(false);
  const [minAmount, setMinAmount] = useState(0);
  const [amount, setAmount] = useState(0);
  const { membershipProduct: membership, error: pricingError } = useMembershipProduct();
  const [updateStatus, setUpdateStatus] = useState(
    new URLSearchParams(window.location.search).get("card_update_is_failed")
      ? "failed"
      : undefined
  );
  const [cardDetails, setCardDetails] = useState({
    number: "****************",
    expDate: "****",
  });
  const [cardDetailsPosted, setCardDetailsPosted] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  // A pay-at-course-end order: no amount to edit, the card is saved with a 0.01 hold.
  const scheduled = orderDetails?.Status?.startsWith("scheduled"); // scheduled_cancelled too
  const chargeDay = scheduled && formatChargeDay(orderDetails.StartingDate);
  const future = scheduled && new Date(orderDetails.StartingDate) > new Date(); // cancellable, not charged yet
  const cancelled = updateStatus === "cancelled";
  const ok = updateStatus === "success" || cancelled;

  // new_token returns paramX/CreditCard*; the hold (token/authorize) returns PaymentResponse's snake_case names.
  const paramX = useMemo(
    () => { const q = new URLSearchParams(window.location.search); return q.get("paramX") ?? q.get("additional_details_param_x"); },
    []
  );

  const isDefaultAmount = useMemo(() => {
    if (orderDetails && amount === orderDetails?.Amount) return true;

    if (
      membership &&
      amount ===
        membership?.plans?.find((x) => x.name === "automatic")?.price[
          currency.id
        ]?.amount
    )
      return true;

    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, orderDetails, membership]);

  const isUpdateBtnEnabled =
    !payClicked &&
    amount >= minAmount &&
    (!isDefaultAmount ||
      updateStatus === "success" ||
      currency?.id !== orderDetails?.Currency?.toLowerCase());


  const UpdatePaymentDetails = () => {
    setOnPayClicked(true);
    //Update the Amount and currency
    updateOrderById(orderId, {
      Amount: amount,
      Currency: currency.id.toUpperCase(),
    })
      .then(() => {
        setOnPayClicked(false);
        history.push(`/pay/membership/payment/update/${orderId}/success`);
      })
      .catch((err) => {
        setOnPayClicked(false);
        console.error("update payment details", err);
      });
  };
  const cancelRegistration = () => {
    setOnPayClicked(true);
    cancelScheduledOrder(orderId)
      .then(() => setUpdateStatus("cancelled"))
      .catch((e) => {
        setUpdateStatus("cancel_failed");
        console.error(e);
      })
      .finally(() => {
        setOnPayClicked(false);
        setConfirmCancel(false);
      });
  };
  const backToMembership = () => {
    window.location.href = window.location.origin + "/dash/membership";
  };

  const getOrderDetailsById = () => {
    getOrderByID(orderId)
      .then((res) => {
        setOrderDetails(res.data);
        if (res.data.Status === "scheduled_cancelled") setUpdateStatus("cancelled");

        if (res.data.card_details_id && res.data.card_details_id !== 0) {
          getCardDetails(res.data.card_details_id)
            .then((r) => {
              if (r.data.cc_number && r.data.cc_expdate) {
                setCardDetails({
                  number: r.data.cc_number,
                  expDate: r.data.cc_expdate,
                });
              }
            })
            .catch((e) => console.error(e));
        }
      })
      .catch((err) => {
        setOrderDetails(false);
        console.error(err);
      });
  };

  useEffect(() => {
    getOrderDetailsById();
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    if (paramX && user?.keycloak?.subject && !cardDetailsPosted) {
      setCardDetailsPosted(true);

      const searchParams = new URLSearchParams(window.location.search);
      const cc_number = searchParams.get("CreditCardNumber") ?? searchParams.get("credit_card_number");
      const cc_expdate = searchParams.get("CreditCardExpDate") ?? searchParams.get("credit_card_exp_date");
      const token = searchParams.get("token");

      cardSuccessfullyUpdated({
        order_id: parseInt(orderId, 10),
        card_number: cc_number,
        card_exp: cc_expdate,
        param_x: paramX,
        token,
      })
        .then(() => {
          setUpdateStatus("success");
          setCardDetails({
            number: cc_number,
            expDate: cc_expdate,
          });
        })
        .catch((e) => {
          const code = e?.response?.data?.code;
          setUpdateStatus(code === "card_expires_before_charge" ? code : "fail");
          console.error(e);
        });
    }
  }, [user]);

  useEffect(() => {
    if (orderDetails) {
      setAmount(orderDetails.Amount);

      const cr = currencies.find(
        (l) => l.id === orderDetails.Currency.toLowerCase()
      );
      if (cr.id !== currency.id) {
        dispatch(setCurrency(cr));
      }
    }
    // eslint-disable-next-line
  }, [orderDetails]);

  useEffect(() => {
    if (membership) {
      const automatic = membership.plans.find((x) => x.name === "automatic");
      setAmount(automatic.price[currency.id].amount);
      setMinAmount(automatic.price[currency.id].amount);
    }
  }, [membership, currency]);

  const handleUpdateCard = async () => {
    const profileData = await getProfile(user.keycloak.subject);
    const data = {
      OrderLanguage: language.id.toUpperCase(),
      UserKey: user.keycloak.subject,
      Currency: currency.id.toUpperCase(),
      Reference: "new_token_" + orderId,
      Organization: orderDetails?.Organization,
      SKU: order.product.SKU,
      FirstName: user.profile.firstName,
      LastName: user.profile.lastName,
      Email: user.profile.email,
      Phone: profileData?.mobile_number || "",
      Country: profileData?.country || "",
      SuccessURL: `${window.APP_CONFIG.VH_BASE_URL}${window.location.pathname}`,
      CancelURL: `${window.APP_CONFIG.VH_BASE_URL}${window.location.pathname}?card_update_is_failed=true`,
      ErrorURL: `${window.APP_CONFIG.VH_BASE_URL}${window.location.pathname}?card_update_is_failed=true`,
    };
    updateCard(data, scheduled)
      .then((resp) => {
        window.location.href = resp.data.url;
      })
      .catch((e) => {
        console.error(e);
      });
  };

  // membership==null means the pricing fetch is still in flight (the hook
  // guarantees product-or-error eventually) — only a real error is an error.
  // A failed order load (false) still shows the card form, as before this PR.
  if (orderDetails === null || (!membership && !pricingError && !scheduled)) return <Loader />;
  if (!membership && !scheduled)
    return (
      <>
        <SomethingWentWrong isMembership={true} details={pricingError} />
      </>
    );

  return (
    <>
      <ContentLayout>
        <FormContainer container spacing={6}>
          <Grid item xs={12}>
            <Typography variant="h6">
              {!cancelled && t(scheduled ? "membership.coupon.save_card" : "membership.update_automatic_subscription")}
            </Typography>
          </Grid>
          {updateStatus ? (
            <NotificationContainer
              color={ok ? "#4caf50" : "#f44336"}
            >
              {ok ? (
                <CheckCircleOutlineIcon />
              ) : (
                <ErrorOutlineIcon />
              )}
              &nbsp;{" "}
              <span>
                {t(
                  {
                    success: scheduled
                      ? "membership.scheduled_card_saved"
                      : "membership.succesfully_updated_card",
                    cancelled: "membership.scheduled_cancelled",
                    cancel_failed: "membership.scheduled_cancel_failed",
                    card_expires_before_charge: "membership.scheduled_card_expires_before_charge",
                  }[updateStatus] || "membership.failed_to_update_card",
                  { date: chargeDay }
                )}
              </span>
            </NotificationContainer>
          ) : null}
          {!cancelled && (!scheduled || future) && (
          <Grid item xs={12}>
            <ElevatedContainer elevation={3}>
              <InfoIcon style={{ color: "#1976d2" }} /> &nbsp;{" "}
              <span>
                {scheduled
                  ? t("membership.scheduled_charge_on", { date: chargeDay })
                  : t("membership.auto_subscription_description")}
              </span>
            </ElevatedContainer>
          </Grid>
          )}
          {!scheduled && (
          <Grid container item xs={12} spacing={6}>
            <Grid item xs={12}>
              <FormControl>
                <FormLabel id="demo-radio-buttons-group-label">
                  {t("common.amount")}
                </FormLabel>
                <PaymentTile>
                  <span
                    className={amount <= minAmount ? "grey" : "regular"}
                    onClick={() => {
                      if (amount > minAmount) {
                        setAmount(amount - 1);
                      }
                    }}
                  >
                    -
                  </span>
                  <FormControl fullWidth variant="outlined">
                    <OutlinedInput
                      id="standard-adornment-amount"
                      value={amount}
                      fullWidth
                      inputProps={{
                        fullWidth: true,
                      }}
                      type="number"
                      error={amount < minAmount}
                      onChange={(event) => {
                        if (!isNaN(parseInt(event.target.value))) {
                          setAmount(parseInt(event.target.value));
                        } else {
                          setAmount("");
                        }
                      }}
                      startAdornment={
                        <InputAdornment position="start">
                          {currency?.sign || "$"}
                        </InputAdornment>
                      }
                    />
                    <FormHelperText id="filled-weight-helper-text">
                      {t("membership.pay_more_than")} {currency.sign}
                      {minAmount}
                    </FormHelperText>
                  </FormControl>
                  <span
                    className="regular"
                    onClick={() => setAmount(amount + 1)}
                  >
                    +
                  </span>
                </PaymentTile>
                <div></div>
              </FormControl>
            </Grid>
          </Grid>
          )}
          {!cancelled && (
          <Tooltip
            arrow
            title={t("membership.update_card")}
            placement="right"
            style={{ cursor: "pointer" }}
            onClick={handleUpdateCard}
          >
            <Box
              m={3}
              p={3}
              mr={5}
              border={2}
              borderRadius={8}
              borderColor="#1976d2"
              display="flex"
              flexDirection="column"
              alignItems="end"
            >
              <EditIcon style={{ color: "#1976d2", paddingBottom: 8 }} />
              {/* A new course registration has no card yet: say what the tile does instead of showing a masked one. */}
              {scheduled && !ok && !orderDetails.card_details_id ? (
                <Typography variant="h5">{t("membership.coupon.save_card")}</Typography>
              ) : (
                <>
                  <Typography variant="h5">
                    {cardDetails.number.match(/.{1,4}/g).join(" ")}
                  </Typography>
                  <Typography style={{ marginTop: 7 }} variant="button">
                    {cardDetails.expDate.match(/.{1,2}/g).join("/")}
                  </Typography>
                </>
              )}
            </Box>
          </Tooltip>
          )}
          {future && !cancelled && (
            <Grid item xs={12}>
              {confirmCancel ? (
                <>
                  <Typography style={{ fontSize: 18 }}>
                    {t("membership.scheduled_cancel_text")}
                  </Typography>
                  <Button
                    variant="outlined"
                    color="primary"
                    style={{ marginTop: 20 }}
                    onClick={() => setConfirmCancel(false)}
                  >
                    {t("common.back")}
                  </Button>
                  &nbsp;
                  <Button
                    variant="contained"
                    color="primary"
                    style={{ marginTop: 20 }}
                    disabled={payClicked}
                    onClick={cancelRegistration}
                  >
                    {t("membership.scheduled_cancel_confirm")}
                  </Button>
                </>
              ) : (
                <Button variant="outlined" onClick={() => setConfirmCancel(true)}>
                  {t("membership.scheduled_cancel")}
                </Button>
              )}
            </Grid>
          )}
          <Grid
            item
            xs={12}
            style={{
              display: "flex",
              marginTop: "25px",
              justifyContent: "space-between",
            }}
          >
            <Button
              variant="contained"
              onClick={backToMembership}
              disabled={payClicked}
            >
              {t("common.back")}
            </Button>
            {!scheduled && (
            <Button
              variant="contained"
              color="primary"
              disabled={!isUpdateBtnEnabled}
              onClick={UpdatePaymentDetails}
            >
              {t("common.confirm")}
            </Button>
            )}
          </Grid>
        </FormContainer>
      </ContentLayout>
    </>
  );
}
