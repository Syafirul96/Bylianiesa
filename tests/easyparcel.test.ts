import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { roleHasPermission } from "../src/lib/adminRbac.ts";
import {
  buildDefaultEasyParcelSettings,
  buildEasyParcelRateCacheKey,
  BYLIANIESA_DEFAULT_ORIGIN_CITY,
  BYLIANIESA_DEFAULT_ORIGIN_POSTCODE,
  BYLIANIESA_DEFAULT_ORIGIN_STATE,
  calculateCartParcelProfile,
  checkEasyParcelCreditBalance,
  checkEasyParcelRates,
  classifyEasyParcelConnectionState,
  computeParcelMetrics,
  EASYPARCEL_BASE_URLS,
  encodeEasyParcelFormBody,
  filterRatesByFulfilmentMode,
  getEasyParcelOrderStatus,
  getEasyParcelParcelStatus,
  getEasyParcelTracking,
  normalizeEasyParcelShipmentStatus,
  payEasyParcelOrder,
  resolveEffectiveOriginForSettings,
  sanitizeEasyParcelError,
  submitEasyParcelOrder,
  toEasyParcelStateCode,
  type EasyParcelSenderSettings,
  type EasyParcelServerConfig,
} from "../src/lib/easyparcel.ts";
import {
  executeEasyParcelBookingWorkflow,
  isQuotationExpired,
  resolveAuthoritativeEasyParcelRate,
  toCustomerSafeShipmentTracking,
  validateEasyParcelSenderSettings,
  type BookableOrderSnapshot,
  type BookingRepositoryAdapter,
  type EasyParcelShipmentRecord,
} from "../src/lib/easyparcelBookingCore.ts";

const DEMO_CONFIG: EasyParcelServerConfig = {
  configured: true,
  env: "demo",
  baseUrl: EASYPARCEL_BASE_URLS.demo,
  apiKey: "EP-SECRET-TEST-KEY-9999",
};

const READY_SETTINGS: EasyParcelSenderSettings = {
  ...buildDefaultEasyParcelSettings(),
  enabled: true,
  autoBookOnPaid: true,
  fulfilmentMode: "dropoff",
  originPostcode: "40200",
  originCity: "Shah Alam",
  originState: "SGR",
  senderName: "Bylianiesa Studio",
  senderCompany: "Bylianiesa",
  senderPhone: "0123456789",
  senderMobile: "0123456789",
  senderAddressLine1: "No 12 Jalan Studio",
  senderAddressLine2: "Seksyen 20",
  senderCity: "Shah Alam",
  senderState: "SGR",
  senderPostcode: "40200",
};

function makePaidOrder(overrides: Partial<BookableOrderSnapshot> = {}): BookableOrderSnapshot {
  return {
    orderNumber: "BYL-20261201-AA11BB",
    paymentStatus: "paid",
    status: "paid",
    subtotalSen: 5900,
    shippingSen: 750,
    totalSen: 6650,
    shippingProvider: "easyparcel",
    easyparcelServiceId: "EP-CS0W",
    easyparcelCourierId: "EP-CR0A",
    courierName: "J&T Express",
    estimatedDelivery: "1-3 working days",
    shippingMethodName: "J&T Express (Standard)",
    parcelWeightKg: 0.5,
    parcelDimensionsCm: { width: 15, length: 20, height: 5 },
    customerName: "Aisyah Rahman",
    customerEmail: "aisyah@example.com",
    customerPhone: "0198765432",
    shippingAddressLine1: "No 8 Jalan Bukit Bintang",
    shippingAddressLine2: "",
    shippingCity: "Kuala Lumpur",
    shippingState: "KUL",
    shippingPostcode: "50200",
    totalItemQuantity: 2,
    contentSummary: "Pastel Charm Set",
    ...overrides,
  };
}

function createMemoryBookingRepo(): {
  repo: BookingRepositoryAdapter;
  store: Map<string, EasyParcelShipmentRecord>;
} {
  const store = new Map<string, EasyParcelShipmentRecord>();
  let seq = 1;

  const repo: BookingRepositoryAdapter = {
    async claimBookingSlot(params) {
      const nowIso = new Date().toISOString();
      const existing = store.get(params.orderNumber);
      if (existing) {
        if (
          existing.awbNumber !== "" ||
          existing.shipmentStatus === "booked" ||
          existing.shipmentStatus === "collected" ||
          existing.shipmentStatus === "in_transit" ||
          existing.shipmentStatus === "delivered"
        ) {
          return { outcome: "already_booked", shipment: existing };
        }
        if (existing.shipmentStatus === "booking_in_progress") {
          return { outcome: "in_progress", shipment: existing };
        }
        const updated: EasyParcelShipmentRecord = {
          ...existing,
          shipmentStatus: "booking_in_progress",
          retryCount: existing.retryCount + 1,
          lastAttemptAt: nowIso,
          updatedAt: nowIso,
        };
        store.set(params.orderNumber, updated);
        return { outcome: "claimed", shipment: updated };
      }

      const created: EasyParcelShipmentRecord = {
        id: seq++,
        orderNumber: params.orderNumber,
        idempotencyKey: params.idempotencyKey,
        easyparcelEnv: params.env,
        fulfilmentMode: params.fulfilmentMode,
        quotationRef: params.quotationRef,
        dropoffPointId: params.dropoffPointId,
        dropoffPointName: params.dropoffPointName,
        easyparcelOrderNo: null,
        parcelNumber: null,
        awbNumber: "",
        awbLabelUrl: "",
        trackingUrl: "",
        courierId: params.courierId,
        courierName: params.courierName,
        serviceId: params.serviceId,
        serviceName: params.serviceName,
        serviceDetail: params.serviceDetail,
        deliveryEta: params.deliveryEta,
        pickupDate: params.pickupDate,
        pickupInfo: params.pickupInfo,
        weightKg: params.weightKg,
        volumetricWeightKg: params.volumetricWeightKg,
        chargeableWeightKg: params.chargeableWeightKg,
        widthCm: params.widthCm,
        lengthCm: params.lengthCm,
        heightCm: params.heightCm,
        shipmentPriceSen: params.shipmentPriceSen,
        shipmentStatus: "booking_in_progress",
        easyparcelOrderStatus: "",
        easyparcelParcelStatus: "",
        trackingEvents: [],
        history: [
          {
            at: nowIso,
            actor: params.actor,
            event: "booking_started",
            detail: "Started booking",
          },
        ],
        bookedAt: null,
        lastSyncedAt: null,
        retryCount: 1,
        lastErrorCode: null,
        lastErrorMessage: "",
        lastAttemptAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.set(params.orderNumber, created);
      return { outcome: "claimed", shipment: created };
    },

    async markSubmitted(params) {
      const existing = store.get(params.orderNumber)!;
      const nowIso = new Date().toISOString();
      const updated: EasyParcelShipmentRecord = {
        ...existing,
        easyparcelOrderNo: params.easyparcelOrderNo,
        parcelNumber: params.parcelNumber ?? existing.parcelNumber,
        shipmentPriceSen: params.shipmentPriceSen ?? existing.shipmentPriceSen,
        shipmentStatus: "submitted",
        easyparcelOrderStatus: "Submitted",
        history: [
          ...existing.history,
          { at: nowIso, actor: params.actor, event: "order_submitted", detail: params.detail },
        ],
        updatedAt: nowIso,
      };
      store.set(params.orderNumber, updated);
      return updated;
    },

    async markBookedPaid(params) {
      const existing = store.get(params.orderNumber)!;
      const nowIso = new Date().toISOString();
      const updated: EasyParcelShipmentRecord = {
        ...existing,
        easyparcelOrderNo: params.easyparcelOrderNo,
        parcelNumber: params.parcelNumber ?? existing.parcelNumber,
        awbNumber: params.awbNumber,
        awbLabelUrl: params.awbLabelUrl,
        trackingUrl: params.trackingUrl,
        shipmentStatus: "booked",
        easyparcelOrderStatus: "Paid",
        bookedAt: nowIso,
        lastSyncedAt: nowIso,
        lastErrorCode: null,
        lastErrorMessage: "",
        history: [
          ...existing.history,
          { at: nowIso, actor: params.actor, event: "booked_paid", detail: params.detail },
        ],
        updatedAt: nowIso,
      };
      store.set(params.orderNumber, updated);
      return updated;
    },

    async markFailed(params) {
      const existing = store.get(params.orderNumber)!;
      const nowIso = new Date().toISOString();
      const updated: EasyParcelShipmentRecord = {
        ...existing,
        shipmentStatus: "failed",
        lastErrorCode: params.errorCode,
        lastErrorMessage: params.errorMessage,
        history: [
          ...existing.history,
          {
            at: nowIso,
            actor: params.actor,
            event: "booking_failed",
            detail: `${params.errorCode}: ${params.errorMessage}`,
          },
        ],
        updatedAt: nowIso,
      };
      store.set(params.orderNumber, updated);
      return updated;
    },
  };

  return { repo, store };
}

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("EasyParcel MY Individual API v1.4.0.0: Protocol, Encoding & State Codes", () => {
  it("encodes form-urlencoded payloads with bulk[0][field] syntax and maps Sarawak SWK -> srw", () => {
    assert.equal(toEasyParcelStateCode("SWK"), "srw");
    assert.equal(toEasyParcelStateCode("SGR"), "sgr");
    assert.equal(toEasyParcelStateCode("KUL"), "kul");
    assert.equal(toEasyParcelStateCode("SBH"), "sbh");
    assert.equal(toEasyParcelStateCode("UNKNOWN"), null);

    const encoded = encodeEasyParcelFormBody({
      api: "TESTKEY",
      bulk: [{ pick_code: "43000", send_code: "93000", send_state: "srw" }],
    });
    const parsed = new URLSearchParams(encoded);
    assert.equal(parsed.get("api"), "TESTKEY");
    assert.equal(parsed.get("bulk[0][pick_code]"), "43000");
    assert.equal(parsed.get("bulk[0][send_code]"), "93000");
    assert.equal(parsed.get("bulk[0][send_state]"), "srw");
  });

  it("scrubs API credentials from sanitized errors and validates sender settings", () => {
    const scrubbed = sanitizeEasyParcelError(
      new Error("POST failed with api=EP-SECRET-TEST-KEY-9999 on demo host"),
      DEMO_CONFIG.apiKey
    );
    assert.equal(scrubbed.includes("EP-SECRET-TEST-KEY-9999"), false);
    assert.ok(scrubbed.includes("[redacted]"));

    const invalidSender = validateEasyParcelSenderSettings({
      ...READY_SETTINGS,
      senderPostcode: "99999",
    });
    assert.equal(invalidSender.ok, false);

    const validSender = validateEasyParcelSenderSettings(READY_SETTINGS);
    assert.equal(validSender.ok, true);
  });
});

describe("EasyParcel Quotation, Invalid Postcode & Unavailable Courier", () => {
  it("fetches and sorts live courier quotations and rejects client price manipulation", async () => {
    const seenUrls: string[] = [];
    const seenContentTypes: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      seenUrls.push(String(input));
      seenContentTypes.push(
        new Headers(init?.headers).get("content-type") || ""
      );
      return mockJsonResponse({
        api_status: "Success",
        error_code: "0",
        error_remark: "",
        result: [
          {
            status: "Success",
            remarks: "",
            rates: [
              {
                rate_id: "R2",
                service_id: "EP-POSL-01",
                service_name: "Pos Laju Next Day",
                service_type: "parcel",
                service_detail: "pickup",
                courier_id: "EP-CR0B",
                courier_name: "Pos Laju",
                courier_logo: "https://connect.easyparcel.my/images/poslaju.png",
                delivery: "1-2 working days",
                pickup_date: "2026-12-02",
                price: "8.90",
                shipment_price: "8.90",
                addon_price: "0.00",
              },
              {
                rate_id: "R1",
                service_id: "EP-CS0W",
                service_name: "J&T Standard",
                service_type: "parcel",
                service_detail: "pickup/dropoff",
                courier_id: "EP-CR0A",
                courier_name: "J&T Express",
                courier_logo: "https://connect.easyparcel.my/images/jnt.png",
                delivery: "1-3 working days",
                pickup_date: "2026-12-02",
                price: "7.50",
                shipment_price: "7.50",
                addon_price: "0.00",
              },
            ],
          },
        ],
      });
    };

    const parcel = computeParcelMetrics(3, READY_SETTINGS);
    assert.equal(parcel.weightKg, 0.75);

    const quoteRes = await checkEasyParcelRates(
      DEMO_CONFIG,
      {
        pickPostcode: "43000",
        pickState: "SGR",
        sendPostcode: "50200",
        sendState: "KUL",
        weightKg: parcel.weightKg,
        widthCm: parcel.widthCm,
        lengthCm: parcel.lengthCm,
        heightCm: parcel.heightCm,
      },
      { fetchImpl: mockFetch }
    );

    assert.equal(quoteRes.ok, true);
    if (!quoteRes.ok) return;
    assert.equal(seenUrls[0], "http://demo.connect.easyparcel.my/?ac=EPRateCheckingBulk");
    assert.equal(seenContentTypes[0], "application/x-www-form-urlencoded");
    assert.equal(quoteRes.data.rates.length, 2);
    // Cheapest courier sorted first
    assert.equal(quoteRes.data.rates[0].serviceId, "EP-CS0W");
    assert.equal(quoteRes.data.rates[0].priceSen, 750);
    assert.equal(quoteRes.data.rates[1].priceSen, 890);

    // Server-side checkout re-validation catches tampered expectedShippingSen (e.g. client claims RM 0.01)
    const tampered = await resolveAuthoritativeEasyParcelRate({
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      destinationPostcode: "50200",
      destinationState: "KUL",
      totalQuantity: 3,
      requestedServiceId: "EP-CS0W",
      expectedShippingSen: 1,
      fetchOptions: { fetchImpl: mockFetch },
    });
    assert.equal(tampered.ok, false);
    if (!tampered.ok) {
      assert.equal(tampered.code, "SHIPPING_PRICE_CHANGED");
      assert.equal(tampered.status, 409);
    }

    // Matching authoritative rate succeeds
    const authoritative = await resolveAuthoritativeEasyParcelRate({
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      destinationPostcode: "50200",
      destinationState: "KUL",
      totalQuantity: 3,
      requestedServiceId: "EP-CS0W",
      expectedShippingSen: 750,
      fetchOptions: { fetchImpl: mockFetch },
    });
    assert.equal(authoritative.ok, true);
    if (authoritative.ok) {
      assert.equal(authoritative.rate.priceSen, 750);
    }
  });

  it("rejects invalid Malaysian postcodes before calling EasyParcel API", async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return mockJsonResponse({});
    };

    const res = await checkEasyParcelRates(
      DEMO_CONFIG,
      {
        pickPostcode: "43000",
        pickState: "SGR",
        sendPostcode: "99999",
        sendState: "KUL",
        weightKg: 0.5,
      },
      { fetchImpl: mockFetch }
    );

    assert.equal(called, false);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, "INVALID_POSTCODE");
      assert.equal(res.status, 422);
    }
  });

  it("rejects an unavailable courier service and returns refreshed live options", async () => {
    const mockFetch: typeof fetch = async () =>
      mockJsonResponse({
        api_status: "Success",
        error_code: "0",
        error_remark: "",
        result: [
          {
            status: "Success",
            rates: [
              {
                rate_id: "R1",
                service_id: "EP-POSL-01",
                service_name: "Pos Laju",
                service_detail: "dropoff",
                courier_id: "EP-CR0B",
                courier_name: "Pos Laju",
                delivery: "1-2 working days",
                price: "8.90",
              },
            ],
          },
        ],
      });

    const res = await resolveAuthoritativeEasyParcelRate({
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      destinationPostcode: "50200",
      destinationState: "KUL",
      totalQuantity: 1,
      requestedServiceId: "EP-DISCONTINUED-99",
      fetchOptions: { fetchImpl: mockFetch },
    });

    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, "COURIER_UNAVAILABLE");
      assert.equal(res.status, 422);
      assert.equal(res.refreshedRates?.length, 1);
      assert.equal(res.refreshedRates?.[0].serviceId, "EP-POSL-01");
    }
  });
});

describe("EasyParcel Booking, Bayarcash Guard, Duplicate Prevention & Retry Recovery", () => {
  it("refuses booking when Bayarcash payment has not been verified as PAID", async () => {
    const { repo } = createMemoryBookingRepo();
    let apiCalled = false;
    const mockFetch: typeof fetch = async () => {
      apiCalled = true;
      return mockJsonResponse({});
    };

    const unpaidRes = await executeEasyParcelBookingWorkflow({
      order: makePaidOrder({ paymentStatus: "pending", status: "pending_payment" }),
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      repo,
      actor: "test",
      fetchOptions: { fetchImpl: mockFetch },
    });

    assert.equal(apiCalled, false);
    assert.equal(unpaidRes.ok, false);
    if (!unpaidRes.ok) {
      assert.equal(unpaidRes.code, "PAYMENT_NOT_VERIFIED");
      assert.equal(unpaidRes.status, 422);
    }
  });

  it("handles Step B EasyParcel credit payment failure and recovers via Manual Retry without duplicate EPSubmitOrderBulk", async () => {
    const { repo } = createMemoryBookingRepo();
    const order = makePaidOrder();
    let submitCalls = 0;
    let payCalls = 0;
    let failNextPay = true;

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("ac=EPSubmitOrderBulk")) {
        submitCalls += 1;
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          error_remark: "",
          result: [
            {
              status: "Success",
              order_number: "EI-88421",
              parcel_number: "EP-55110",
              price: "7.50",
              remarks: "Order Submitted",
            },
          ],
        });
      }
      if (url.includes("ac=EPPayOrderBulk")) {
        payCalls += 1;
        if (failNextPay) {
          return mockJsonResponse({
            api_status: "Success",
            error_code: "0",
            error_remark: "",
            result: [
              {
                orderno: "EI-88421",
                messagenow: "Insufficient Credit",
                parcel: [],
              },
            ],
          });
        }
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          error_remark: "",
          result: [
            {
              orderno: "EI-88421",
              messagenow: "Payment Done",
              parcel: [
                {
                  parcelno: "EP-55110",
                  awb: "JT600123456789",
                  awb_id_link: "https://connect.easyparcel.my/awb/JT600123456789.pdf",
                  tracking_url: "https://easyparcel.com/my/en/track/details/?awb=JT600123456789",
                },
              ],
            },
          ],
        });
      }
      return mockJsonResponse({});
    };

    // Attempt 1: Step A succeeds (EI-88421 saved), Step B fails (Insufficient Credit)
    const firstAttempt = await executeEasyParcelBookingWorkflow({
      order,
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      repo,
      actor: "bayarcash-auto-book",
      fetchOptions: { fetchImpl: mockFetch },
    });

    assert.equal(firstAttempt.ok, false);
    assert.equal(submitCalls, 1);
    assert.equal(payCalls, 1);
    if (!firstAttempt.ok) {
      assert.equal(firstAttempt.code, "INSUFFICIENT_CREDIT");
      assert.equal(firstAttempt.shipment?.easyparcelOrderNo, "EI-88421");
      assert.equal(firstAttempt.shipment?.shipmentStatus, "failed");
    }

    // Attempt 2 (Manual Retry after merchant tops up credit): MUST skip EPSubmitOrderBulk and reuse EI-88421
    failNextPay = false;
    const retryAttempt = await executeEasyParcelBookingWorkflow({
      order,
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      repo,
      actor: "admin",
      fetchOptions: { fetchImpl: mockFetch },
    });

    assert.equal(retryAttempt.ok, true);
    assert.equal(submitCalls, 1); // Zero duplicate EasyParcel order submission!
    assert.equal(payCalls, 2);
    if (retryAttempt.ok) {
      assert.equal(retryAttempt.reused, false);
      assert.equal(retryAttempt.shipment.awbNumber, "JT600123456789");
      assert.equal(retryAttempt.shipment.shipmentStatus, "booked");
    }

    // Attempt 3 (Duplicate booking attempt): returns reused=true with ZERO extra EasyParcel API calls
    const duplicateAttempt = await executeEasyParcelBookingWorkflow({
      order,
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      repo,
      actor: "admin",
      fetchOptions: { fetchImpl: mockFetch },
    });

    assert.equal(duplicateAttempt.ok, true);
    assert.equal(submitCalls, 1);
    assert.equal(payCalls, 2);
    if (duplicateAttempt.ok) {
      assert.equal(duplicateAttempt.reused, true);
      assert.equal(duplicateAttempt.shipment.awbNumber, "JT600123456789");
    }
  });

  it("handles API timeouts cleanly as retryable failures", async () => {
    const timeoutFetch: typeof fetch = async () => {
      const err = new Error("The operation was aborted due to timeout");
      err.name = "TimeoutError";
      throw err;
    };

    const res = await checkEasyParcelCreditBalance(DEMO_CONFIG, {
      fetchImpl: timeoutFetch,
      timeoutMs: 50,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, "EASYPARCEL_TIMEOUT");
      assert.equal(res.status, 504);
      assert.equal(res.retryable, true);
    }

    const submitTimeout = await submitEasyParcelOrder(
      DEMO_CONFIG,
      {
        serviceId: "EP-CS0W",
        weightKg: 0.5,
        widthCm: 15,
        lengthCm: 20,
        heightCm: 5,
        content: "Charms",
        valueSen: 5000,
        reference: "BYL-TIMEOUT-1",
        collectDate: "2026-12-02",
        pickName: "Studio",
        pickCompany: "Bylianiesa",
        pickContact: "0123456789",
        pickMobile: "0123456789",
        pickAddr1: "No 12 Jalan Studio",
        pickAddr2: "",
        pickCity: "Kajang",
        pickState: "SGR",
        pickCode: "43000",
        sendName: "Aisyah",
        sendContact: "0198765432",
        sendMobile: "0198765432",
        sendAddr1: "No 8 Jalan BB",
        sendAddr2: "",
        sendCity: "Kuala Lumpur",
        sendState: "KUL",
        sendCode: "50200",
      },
      { fetchImpl: timeoutFetch, timeoutMs: 50 }
    );
    assert.equal(submitTimeout.ok, false);
    if (!submitTimeout.ok) {
      assert.equal(submitTimeout.code, "EASYPARCEL_TIMEOUT");
      assert.equal(submitTimeout.retryable, true);
    }
  });
});

describe("EasyParcel Tracking, Credit Balance, Status Sync & Admin RBAC", () => {
  it("parses EPCheckCreditBalance, EPOrderStatusBulk, EPParcelStatusBulk, EPTrackingBulk and strips admin internals for customers", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("ac=EPCheckCreditBalance")) {
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          error_remark: "",
          result: "245.50",
        });
      }
      if (url.includes("ac=EPOrderStatusBulk")) {
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          error_remark: "",
          result: [
            {
              status: "Success",
              order_no: "EI-88421",
              order_status: "Paid",
              order_payable: "False",
              remarks: "Correct Order_no",
            },
          ],
        });
      }
      if (url.includes("ac=EPParcelStatusBulk")) {
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          error_remark: "",
          result: [
            {
              order_no: "EI-88421",
              parcel: [
                {
                  parcel_number: "EP-55110",
                  ship_status: "Delivering (in transit)",
                  awb: "JT600123456789",
                  awb_id_link: "https://connect.easyparcel.my/awb/JT600123456789.pdf",
                  tracking_url: "https://easyparcel.com/my/en/track/details/?awb=JT600123456789",
                },
              ],
            },
          ],
        });
      }
      if (url.includes("ac=EPTrackingBulk")) {
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          error_remark: "",
          result: [
            {
              awb: "JT600123456789",
              latest_status: "Parcel delivered",
              latest_update: "2026-12-03 14:22:00",
              status_list: [
                {
                  event_date: "2026-12-03",
                  event_time: "14:22",
                  location: "Kuala Lumpur Hub",
                  status: "Parcel delivered",
                },
                {
                  event_date: "2026-12-02",
                  event_time: "18:05",
                  location: "Kajang Drop Point",
                  status: "Parcel collected by courier",
                },
              ],
            },
          ],
        });
      }
      return mockJsonResponse({});
    };

    const bal = await checkEasyParcelCreditBalance(DEMO_CONFIG, { fetchImpl: mockFetch });
    assert.equal(bal.ok, true);
    if (bal.ok) {
      assert.equal(bal.data.balanceSen, 24550);
      assert.equal(bal.data.balanceMyr, "245.50");
    }

    const ordStatus = await getEasyParcelOrderStatus(DEMO_CONFIG, ["EI-88421"], {
      fetchImpl: mockFetch,
    });
    assert.equal(ordStatus.ok, true);
    if (ordStatus.ok) {
      assert.equal(ordStatus.data.items[0].orderStatus, "Paid");
      assert.equal(ordStatus.data.items[0].orderPayable, false);
    }

    const parcelStatus = await getEasyParcelParcelStatus(DEMO_CONFIG, ["EI-88421"], {
      fetchImpl: mockFetch,
    });
    assert.equal(parcelStatus.ok, true);
    if (parcelStatus.ok) {
      assert.equal(parcelStatus.data.items[0].awb, "JT600123456789");
      assert.equal(
        normalizeEasyParcelShipmentStatus({
          parcelStatus: parcelStatus.data.items[0].shipStatus,
          hasAwb: true,
        }),
        "in_transit"
      );
    }

    const tracking = await getEasyParcelTracking(DEMO_CONFIG, ["JT600123456789"], {
      fetchImpl: mockFetch,
    });
    assert.equal(tracking.ok, true);
    if (!tracking.ok) return;
    assert.equal(tracking.data.items[0].events.length, 2);
    assert.equal(
      normalizeEasyParcelShipmentStatus({
        latestTrackingStatus: tracking.data.items[0].latestStatus,
        hasAwb: true,
      }),
      "delivered"
    );

    // Ensure customer-safe projection NEVER leaks admin/internal metadata
    const fullShipment: EasyParcelShipmentRecord = {
      id: 1,
      orderNumber: "BYL-20261201-AA11BB",
      idempotencyKey: "ep_ship_BYL-20261201-AA11BB",
      easyparcelEnv: "demo",
      fulfilmentMode: "dropoff",
      quotationRef: "epq_abcdef1234567890",
      dropoffPointId: "P-SHAHALAM-01",
      dropoffPointName: "J&T Drop-off Seksyen 20",
      easyparcelOrderNo: "EI-88421",
      parcelNumber: "EP-55110",
      awbNumber: "JT600123456789",
      awbLabelUrl: "https://connect.easyparcel.my/awb/JT600123456789.pdf",
      trackingUrl: "https://easyparcel.com/my/en/track/details/?awb=JT600123456789",
      courierId: "EP-CR0A",
      courierName: "J&T Express",
      serviceId: "EP-CS0W",
      serviceName: "J&T Standard",
      serviceDetail: "dropoff",
      deliveryEta: "1-3 working days",
      pickupDate: "2026-12-02",
      pickupInfo: {
        fulfilmentMode: "dropoff",
        senderCity: "Shah Alam",
        senderState: "SGR",
        senderPostcode: "40200",
        collectDate: "2026-12-02",
        serviceDetail: "dropoff",
        dropoffPointId: "P-SHAHALAM-01",
        dropoffPointName: "J&T Drop-off Seksyen 20",
      },
      weightKg: 0.5,
      volumetricWeightKg: 0.3,
      chargeableWeightKg: 0.5,
      widthCm: 15,
      lengthCm: 20,
      heightCm: 5,
      shipmentPriceSen: 750,
      shipmentStatus: "delivered",
      easyparcelOrderStatus: "Paid",
      easyparcelParcelStatus: "Successfully Delivered",
      trackingEvents: tracking.data.items[0].events,
      history: [{ at: "2026-12-02T00:00:00Z", actor: "admin", event: "booked_paid", detail: "internal" }],
      bookedAt: "2026-12-02T01:00:00Z",
      lastSyncedAt: "2026-12-03T06:22:00Z",
      retryCount: 2,
      lastErrorCode: "INSUFFICIENT_CREDIT",
      lastErrorMessage: "Internal balance error",
      lastAttemptAt: "2026-12-02T01:00:00Z",
      createdAt: "2026-12-02T00:00:00Z",
      updatedAt: "2026-12-03T06:22:00Z",
    };

    const safe = toCustomerSafeShipmentTracking(fullShipment) as unknown as Record<
      string,
      unknown
    >;
    assert.equal(safe.courierName, "J&T Express");
    assert.equal(safe.trackingNumber, "JT600123456789");
    assert.equal(safe.shipmentStatus, "delivered");
    assert.equal("awbLabelUrl" in safe, false);
    assert.equal("lastErrorMessage" in safe, false);
    assert.equal("lastErrorCode" in safe, false);
    assert.equal("retryCount" in safe, false);
    assert.equal("history" in safe, false);
    assert.equal("easyparcelOrderNo" in safe, false);
    assert.equal("pickupInfo" in safe, false);
    assert.equal("fulfilmentMode" in safe, false);
    assert.equal("dropoffPointId" in safe, false);
    assert.equal("quotationRef" in safe, false);
  });

  it("enforces admin RBAC permissions for EasyParcel shipping operations", () => {
    assert.equal(roleHasPermission("super_admin", "shipping:write"), true);
    assert.equal(roleHasPermission("operations", "shipping:write"), true);
    assert.equal(roleHasPermission("finance", "shipping:write"), false);
    assert.equal(roleHasPermission("content_editor", "shipping:write"), false);
  });

  it("handles EPPayOrderBulk error code rejection safely", async () => {
    const mockFetch: typeof fetch = async () =>
      mockJsonResponse({
        api_status: "Error",
        error_code: "3",
        error_remark: "Invalid API key",
        result: [],
      });

    const payRes = await payEasyParcelOrder(DEMO_CONFIG, "EI-99999", {
      fetchImpl: mockFetch,
    });
    assert.equal(payRes.ok, false);
    if (!payRes.ok) {
      assert.equal(payRes.code, "EP_3");
      assert.equal(payRes.status, 401);
    }
  });
});

describe("Phase 8 Live Shipping: 40200 Origin, Drop-off vs Pickup, Volumetric Weight & Expiry", () => {
  it("defaults Bylianiesa origin to 40200 Shah Alam, Selangor in Drop-off mode", () => {
    const defaults = buildDefaultEasyParcelSettings();
    assert.equal(defaults.originPostcode, "40200");
    assert.equal(defaults.originCity, "Shah Alam");
    assert.equal(defaults.originState, "SGR");
    assert.equal(defaults.fulfilmentMode, "dropoff");
    assert.equal(BYLIANIESA_DEFAULT_ORIGIN_POSTCODE, "40200");
    assert.equal(BYLIANIESA_DEFAULT_ORIGIN_CITY, "Shah Alam");
    assert.equal(BYLIANIESA_DEFAULT_ORIGIN_STATE, "SGR");
  });

  it("quotes from 40200 Shah Alam to Kuala Lumpur, Selangor, Johor, Sabah, and Sarawak (srw)", async () => {
    const routes = [
      { label: "Kuala Lumpur", postcode: "50200", state: "KUL" as const, expectedEpState: "kul", price: "7.50", expectedSen: 750 },
      { label: "Selangor", postcode: "43000", state: "SGR" as const, expectedEpState: "sgr", price: "6.80", expectedSen: 680 },
      { label: "Johor", postcode: "80000", state: "JHR" as const, expectedEpState: "jhr", price: "8.20", expectedSen: 820 },
      { label: "Sabah", postcode: "88000", state: "SBH" as const, expectedEpState: "sbh", price: "16.50", expectedSen: 1650 },
      { label: "Sarawak", postcode: "93000", state: "SWK" as const, expectedEpState: "srw", price: "17.90", expectedSen: 1790 },
    ];

    for (const route of routes) {
      let capturedBody = "";
      const mockFetch: typeof fetch = async (_input, init) => {
        capturedBody = String(init?.body || "");
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          error_remark: "",
          result: [
            {
              status: "Success",
              rates: [
                {
                  rate_id: `R-${route.postcode}`,
                  service_id: "EP-JNT-DO",
                  service_name: "J&T Drop-off",
                  service_type: "parcel",
                  service_detail: "dropoff",
                  courier_id: "EP-CR0A",
                  courier_name: "J&T Express",
                  delivery: "2-4 working days",
                  price: route.price,
                  shipment_price: route.price,
                  addon_price: "0.00",
                },
              ],
            },
          ],
        });
      };

      const res = await checkEasyParcelRates(
        DEMO_CONFIG,
        {
          pickPostcode: "40200",
          pickState: "SGR",
          sendPostcode: route.postcode,
          sendState: route.state,
          weightKg: 0.5,
        },
        { fetchImpl: mockFetch }
      );

      assert.equal(res.ok, true, `Route ${route.label} should succeed`);
      const form = new URLSearchParams(capturedBody);
      assert.equal(form.get("bulk[0][pick_code]"), "40200");
      assert.equal(form.get("bulk[0][pick_state]"), "sgr");
      assert.equal(form.get("bulk[0][send_code]"), route.postcode);
      assert.equal(form.get("bulk[0][send_state]"), route.expectedEpState);
      if (res.ok) {
        assert.equal(res.data.rates[0].priceSen, route.expectedSen);
      }
    }
  });

  it("filters Drop-off vs Pickup services accurately and parses official dropoff_point[] locations", async () => {
    const mockFetch: typeof fetch = async () =>
      mockJsonResponse({
        api_status: "Success",
        error_code: "0",
        error_remark: "",
        result: [
          {
            status: "Success",
            rates: [
              {
                rate_id: "R-PU",
                service_id: "EP-PICKUP-ONLY",
                service_name: "Courier Pickup Only",
                service_detail: "pickup",
                courier_id: "C1",
                courier_name: "DHL eCommerce",
                delivery: "1-2 working days",
                price: "8.00",
              },
              {
                rate_id: "R-DO",
                service_id: "EP-DROPOFF-ONLY",
                service_name: "J&T Drop-off Counter",
                service_detail: "dropoff",
                courier_id: "C2",
                courier_name: "J&T Express",
                delivery: "1-3 working days",
                price: "7.20",
                dropoff_point: [
                  {
                    point_id: "DP-40200-A",
                    point_name: "J&T Seksyen 20 Shah Alam",
                    point_contact: "0355441122",
                    point_addr1: "No 5 Jalan Singa",
                    point_addr2: "Seksyen 20",
                    point_postcode: "40300",
                    point_city: "Shah Alam",
                    point_state: "sgr",
                    price: "7.20",
                  },
                ],
              },
              {
                rate_id: "R-BOTH",
                service_id: "EP-BOTH-01",
                service_name: "Pos Laju Flexible",
                service_detail: "dropoff/pickup",
                courier_id: "C3",
                courier_name: "Pos Laju",
                delivery: "1-3 working days",
                price: "8.50",
              },
            ],
          },
        ],
      });

    const ratesRes = await checkEasyParcelRates(
      DEMO_CONFIG,
      {
        pickPostcode: "40200",
        pickState: "SGR",
        sendPostcode: "50200",
        sendState: "KUL",
        weightKg: 0.5,
      },
      { fetchImpl: mockFetch }
    );
    assert.equal(ratesRes.ok, true);
    if (!ratesRes.ok) return;

    const dropoffRates = filterRatesByFulfilmentMode(ratesRes.data.rates, "dropoff");
    assert.deepEqual(
      dropoffRates.map((r) => r.serviceId),
      ["EP-DROPOFF-ONLY", "EP-BOTH-01"]
    );
    assert.equal(dropoffRates[0].dropoffPoints.length, 1);
    assert.equal(dropoffRates[0].dropoffPoints[0].pointId, "DP-40200-A");
    assert.equal(dropoffRates[0].dropoffPoints[0].pointPostcode, "40300");

    const pickupRates = filterRatesByFulfilmentMode(ratesRes.data.rates, "pickup");
    assert.deepEqual(
      pickupRates.map((r) => r.serviceId),
      ["EP-PICKUP-ONLY", "EP-BOTH-01"]
    );
  });

  it("uses operational origin 40200 + pick_point in Drop-off mode, and changed pickup postcode 47500 in Pickup mode", async () => {
    // Drop-off booking with preferred drop-off point passes pick_code=40200 and pick_point=DP-40200-A
    const dropoffSettings: EasyParcelSenderSettings = {
      ...READY_SETTINGS,
      fulfilmentMode: "dropoff",
      originPostcode: "40200",
      originCity: "Shah Alam",
      originState: "SGR",
      senderPostcode: "47500",
      senderCity: "Subang Jaya",
      senderState: "SGR",
      preferredDropoffPoints: {
        "EP-CS0W": {
          pointId: "DP-40200-A",
          pointName: "J&T Seksyen 20",
          pointAddress: "No 5 Jalan Singa",
          pointPostcode: "40300",
          pointCity: "Shah Alam",
          pointState: "sgr",
        },
      },
    };
    const dropoffOrigin = resolveEffectiveOriginForSettings(dropoffSettings);
    assert.equal(dropoffOrigin.postcode, "40200");
    assert.equal(dropoffOrigin.fulfilmentMode, "dropoff");

    let dropoffSubmitBody = "";
    const dropoffRepo = createMemoryBookingRepo();
    const dropoffMock: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("ac=EPSubmitOrderBulk")) {
        dropoffSubmitBody = String(init?.body || "");
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          result: [{ status: "Success", order_number: "EI-DO-1", parcel_number: "EP-DO-1", price: "7.50" }],
        });
      }
      return mockJsonResponse({
        api_status: "Success",
        error_code: "0",
        result: [{ orderno: "EI-DO-1", messagenow: "Payment Done", parcel: [{ parcelno: "EP-DO-1", awb: "JT-DO-123", awb_id_link: "https://example.com/a.pdf", tracking_url: "https://example.com/t" }] }],
      });
    };

    const dropoffBook = await executeEasyParcelBookingWorkflow({
      order: makePaidOrder({ orderNumber: "BYL-DO-01", shippingFulfilmentMode: "dropoff" }),
      config: DEMO_CONFIG,
      settings: dropoffSettings,
      repo: dropoffRepo.repo,
      actor: "admin",
      fetchOptions: { fetchImpl: dropoffMock },
    });
    assert.equal(dropoffBook.ok, true);
    const dropoffForm = new URLSearchParams(dropoffSubmitBody);
    assert.equal(dropoffForm.get("bulk[0][pick_code]"), "40200");
    assert.equal(dropoffForm.get("bulk[0][pick_point]"), "DP-40200-A");

    // Pickup booking with changed pickup address (47500 Subang Jaya instead of 40200)
    const pickupSettings: EasyParcelSenderSettings = {
      ...READY_SETTINGS,
      fulfilmentMode: "pickup",
      originPostcode: "40200",
      originCity: "Shah Alam",
      originState: "SGR",
      senderPostcode: "47500",
      senderCity: "Subang Jaya",
      senderState: "SGR",
      senderAddressLine1: "No 88 Jalan SS15/4",
    };
    const pickupOrigin = resolveEffectiveOriginForSettings(pickupSettings);
    assert.equal(pickupOrigin.postcode, "47500");
    assert.equal(pickupOrigin.city, "Subang Jaya");
    assert.equal(pickupOrigin.fulfilmentMode, "pickup");

    let pickupQuoteBody = "";
    let pickupSubmitBody = "";
    const pickupRepo = createMemoryBookingRepo();
    const pickupMock: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("ac=EPRateCheckingBulk")) {
        pickupQuoteBody = String(init?.body || "");
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          result: [{ status: "Success", rates: [{ rate_id: "RP1", service_id: "EP-PU-1", service_name: "J&T Pickup", service_detail: "pickup", courier_id: "C1", courier_name: "J&T Express", delivery: "1-2 working days", price: "8.40" }] }],
        });
      }
      if (url.includes("ac=EPSubmitOrderBulk")) {
        pickupSubmitBody = String(init?.body || "");
        return mockJsonResponse({
          api_status: "Success",
          error_code: "0",
          result: [{ status: "Success", order_number: "EI-PU-1", parcel_number: "EP-PU-1", price: "8.40" }],
        });
      }
      return mockJsonResponse({
        api_status: "Success",
        error_code: "0",
        result: [{ orderno: "EI-PU-1", messagenow: "Payment Done", parcel: [{ parcelno: "EP-PU-1", awb: "JT-PU-999", awb_id_link: "https://example.com/p.pdf", tracking_url: "https://example.com/tp" }] }],
      });
    };

    const pickupQuote = await resolveAuthoritativeEasyParcelRate({
      config: DEMO_CONFIG,
      settings: pickupSettings,
      destinationPostcode: "50200",
      destinationState: "KUL",
      totalQuantity: 1,
      requestedServiceId: "EP-PU-1",
      expectedShippingSen: 840,
      fetchOptions: { fetchImpl: pickupMock },
    });
    assert.equal(pickupQuote.ok, true);
    assert.equal(new URLSearchParams(pickupQuoteBody).get("bulk[0][pick_code]"), "47500");

    const pickupBook = await executeEasyParcelBookingWorkflow({
      order: makePaidOrder({
        orderNumber: "BYL-PU-01",
        shippingFulfilmentMode: "pickup",
        easyparcelServiceId: "EP-PU-1",
        shippingSen: 840,
      }),
      config: DEMO_CONFIG,
      settings: pickupSettings,
      repo: pickupRepo.repo,
      actor: "admin",
      fetchOptions: { fetchImpl: pickupMock },
    });
    assert.equal(pickupBook.ok, true);
    const pickupForm = new URLSearchParams(pickupSubmitBody);
    assert.equal(pickupForm.get("bulk[0][pick_code]"), "47500");
    assert.equal(pickupForm.get("bulk[0][pick_city]"), "Subang Jaya");
    assert.equal(pickupForm.get("bulk[0][pick_point]"), null);
  });

  it("computes actual weight, volumetric weight, chargeable weight, and flags missing product specs", async () => {
    // Scenario A: Real product weights and quantities
    const heavyProfile = calculateCartParcelProfile(
      [
        { productId: "p1", quantity: 3, weightKg: 0.4, lengthCm: 15, widthCm: 10, heightCm: 4 },
        { productId: "p2", quantity: 2, weightKg: 0.3, lengthCm: 12, widthCm: 10, heightCm: 3 },
      ],
      READY_SETTINGS
    );
    // Actual = 3*0.4 + 2*0.3 = 1.80 kg, height stacked = 3*4 + 2*3 = 18 cm, L=15, W=10 -> vol = 15*10*18/5000 = 0.54 kg
    assert.equal(heavyProfile.actualWeightKg, 1.8);
    assert.equal(heavyProfile.volumetricWeightKg, 0.54);
    assert.equal(heavyProfile.chargeableWeightKg, 1.8);
    assert.equal(heavyProfile.usedFallbackWeight, false);
    assert.equal(heavyProfile.usedFallbackDimensions, false);
    assert.equal(heavyProfile.missingWeightProductIds.length, 0);
    assert.equal(heavyProfile.missingDimensionProductIds.length, 0);

    // Scenario B: Bulky lightweight box -> Volumetric weight exceeds actual weight!
    // 40 x 30 x 25 / 5000 = 6.00 kg vs actual 0.50 kg -> chargeable = 6.00 kg
    const bulkyProfile = calculateCartParcelProfile(
      [{ productId: "bulky-box", quantity: 1, weightKg: 0.5, lengthCm: 40, widthCm: 30, heightCm: 25 }],
      READY_SETTINGS
    );
    assert.equal(bulkyProfile.actualWeightKg, 0.5);
    assert.equal(bulkyProfile.volumetricWeightKg, 6);
    assert.equal(bulkyProfile.chargeableWeightKg, 6);

    // Verify chargeable weight (6.00 kg) is sent to EasyParcel rate check
    let sentWeight = "";
    const volMock: typeof fetch = async (_input, init) => {
      sentWeight = new URLSearchParams(String(init?.body || "")).get("bulk[0][weight]") || "";
      return mockJsonResponse({
        api_status: "Success",
        error_code: "0",
        result: [{ status: "Success", rates: [{ rate_id: "RV1", service_id: "EP-CS0W", service_name: "J&T", service_detail: "dropoff", courier_id: "C1", courier_name: "J&T Express", delivery: "1-3 working days", price: "18.50" }] }],
      });
    };
    const volRes = await resolveAuthoritativeEasyParcelRate({
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      destinationPostcode: "50200",
      destinationState: "KUL",
      totalQuantity: 1,
      items: [{ productId: "bulky-box", quantity: 1, weightKg: 0.5, lengthCm: 40, widthCm: 30, heightCm: 25 }],
      requestedServiceId: "EP-CS0W",
      expectedShippingSen: 1850,
      fetchOptions: { fetchImpl: volMock },
    });
    assert.equal(volRes.ok, true);
    assert.equal(sentWeight, "6.00");

    // Scenario C: Missing product weight & dimensions -> uses Admin fallback and records missing product IDs
    const missingProfile = calculateCartParcelProfile(
      [{ productId: "charm-no-spec", quantity: 2, weightKg: null, lengthCm: null, widthCm: null, heightCm: null }],
      READY_SETTINGS
    );
    assert.equal(missingProfile.usedFallbackWeight, true);
    assert.equal(missingProfile.usedFallbackDimensions, true);
    assert.deepEqual(missingProfile.missingWeightProductIds, ["charm-no-spec"]);
    assert.deepEqual(missingProfile.missingDimensionProductIds, ["charm-no-spec"]);
    assert.equal(missingProfile.chargeableWeightKg, 0.5);
  });

  it("rejects expired quotations, no-courier routes, classifies 4-state API status, and builds deterministic cache keys", async () => {
    const expiredIso = new Date(Date.now() - 60_000).toISOString();
    assert.equal(isQuotationExpired(expiredIso), true);
    assert.equal(isQuotationExpired(new Date(Date.now() + 60_000).toISOString()), false);

    let apiCalledOnExpired = false;
    const expiredRes = await resolveAuthoritativeEasyParcelRate({
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      destinationPostcode: "50200",
      destinationState: "KUL",
      totalQuantity: 1,
      requestedServiceId: "EP-CS0W",
      quotationExpiresAt: expiredIso,
      fetchOptions: {
        fetchImpl: async () => {
          apiCalledOnExpired = true;
          return mockJsonResponse({});
        },
      },
    });
    assert.equal(apiCalledOnExpired, false);
    assert.equal(expiredRes.ok, false);
    if (!expiredRes.ok) {
      assert.equal(expiredRes.code, "QUOTATION_EXPIRED");
      assert.equal(expiredRes.status, 409);
    }

    // No courier available for active Drop-off mode (API only returns pickup-only)
    const noCourierRes = await resolveAuthoritativeEasyParcelRate({
      config: DEMO_CONFIG,
      settings: READY_SETTINGS,
      destinationPostcode: "88000",
      destinationState: "SBH",
      totalQuantity: 1,
      requestedServiceId: "EP-CS0W",
      fetchOptions: {
        fetchImpl: async () =>
          mockJsonResponse({
            api_status: "Success",
            error_code: "0",
            result: [{ status: "Success", rates: [{ rate_id: "RP", service_id: "EP-PU-ONLY", service_name: "Pickup Only", service_detail: "pickup", courier_id: "C1", courier_name: "DHL", delivery: "2 days", price: "15.00" }] }],
          }),
      },
    });
    assert.equal(noCourierRes.ok, false);
    if (!noCourierRes.ok) {
      assert.equal(noCourierRes.code, "NO_COURIER_AVAILABLE");
      assert.equal(noCourierRes.status, 422);
    }

    // 4-state API credentials classification
    assert.equal(
      classifyEasyParcelConnectionState({ ...DEMO_CONFIG, configured: false }),
      "not_configured"
    );
    assert.equal(
      classifyEasyParcelConnectionState(DEMO_CONFIG, { ok: true, data: { balanceMyr: "100.00", balanceSen: 10000, currency: "MYR" } }),
      "connected"
    );
    assert.equal(
      classifyEasyParcelConnectionState(DEMO_CONFIG, { ok: false, code: "EP_3", status: 401, error: "Invalid API key", retryable: false }),
      "auth_failed"
    );
    assert.equal(
      classifyEasyParcelConnectionState(DEMO_CONFIG, { ok: false, code: "EASYPARCEL_TIMEOUT", status: 504, error: "Timeout", retryable: true }),
      "api_unavailable"
    );

    // Controlled Redis cache key varies by fulfilment mode, origin, destination, and parcel weight
    const baseKey = buildEasyParcelRateCacheKey({
      env: "demo",
      fulfilmentMode: "dropoff",
      originPostcode: "40200",
      destinationPostcode: "50200",
      chargeableWeightKg: 0.5,
      lengthCm: 20,
      widthCm: 15,
      heightCm: 5,
      collectDate: "2026-12-02",
    });
    const pickupKey = buildEasyParcelRateCacheKey({
      env: "demo",
      fulfilmentMode: "pickup",
      originPostcode: "47500",
      destinationPostcode: "50200",
      chargeableWeightKg: 0.5,
      lengthCm: 20,
      widthCm: 15,
      heightCm: 5,
      collectDate: "2026-12-02",
    });
    const heavierKey = buildEasyParcelRateCacheKey({
      env: "demo",
      fulfilmentMode: "dropoff",
      originPostcode: "40200",
      destinationPostcode: "50200",
      chargeableWeightKg: 1.5,
      lengthCm: 20,
      widthCm: 15,
      heightCm: 5,
      collectDate: "2026-12-02",
    });
    assert.notEqual(baseKey, pickupKey);
    assert.notEqual(baseKey, heavierKey);
  });
});
