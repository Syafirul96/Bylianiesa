import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { filterRatesByFulfilmentMode } from "../src/lib/easyparcel.ts";
import {
  buildEasyParcelAuthorizeUrl,
  createSignedOAuthState,
  decryptEasyParcelToken,
  EasyParcelEncryptionConfigError,
  EASYPARCEL_OAUTH_LOGIN_URL,
  EASYPARCEL_OAUTH_TOKEN_URL,
  encryptEasyParcelToken,
  exchangeEasyParcelAuthorizationCode,
  formatMalaysiaOpenApiPhone,
  formatOpenApiDeliveryDuration,
  getEasyParcelOAuthConfig,
  mapOpenApiShipmentStatusCode,
  openApiCancelShipment,
  openApiGetAccountInfo,
  openApiGetDropoffPoints,
  openApiGetQuotations,
  openApiGetShipmentDetails,
  openApiGetTrackingStatus,
  openApiGetWalletBalance,
  openApiSubmitOrder,
  refreshEasyParcelAccessToken,
  resolveEasyParcelAppOrigin,
  timingSafeStringEqual,
  toMalaysiaIso3166Subdivision,
  validateEasyParcelTokenEncryptionConfig,
  verifySignedOAuthState,
} from "../src/lib/easyparcelOpenApi.ts";

const TEST_ENV = {
  EASYPARCEL_CLIENT_ID: "00000000-0000-4000-8000-000000000001",
  EASYPARCEL_CLIENT_SECRET: "test-secret-do-not-leak-9999",
  EASYPARCEL_REDIRECT_URI: "https://bylianiesa.my/api/admin/easyparcel/oauth/callback",
  EASYPARCEL_OPEN_API_VERSION: "2026-09",
  ADMIN_SESSION_SECRET: "super-strong-test-session-secret-32-chars",
};

function mockJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("EasyParcel Open API OAuth 2.0: Encryption, State CSRF & Token Exchange", () => {
  it("encrypts and decrypts OAuth tokens with AES-256-GCM random IVs and rejects tampering", () => {
    const plain = "ep_access_token_sample_99112233";
    const enc1 = encryptEasyParcelToken(plain, TEST_ENV);
    const enc2 = encryptEasyParcelToken(plain, TEST_ENV);

    assert.ok(enc1.startsWith("v1:"));
    assert.notEqual(enc1, enc2); // Fresh random IV every call
    assert.equal(enc1.includes(plain), false);
    assert.equal(decryptEasyParcelToken(enc1, TEST_ENV), plain);
    assert.equal(decryptEasyParcelToken(enc2, TEST_ENV), plain);

    // Tampered ciphertext MUST fail GCM authentication
    const tampered = `${enc1.slice(0, -4)}AAAA`;
    assert.equal(decryptEasyParcelToken(tampered, TEST_ENV), null);

    // Dedicated 64-hex EASYPARCEL_TOKEN_ENCRYPTION_KEY decouples decryption from CLIENT_SECRET rotation
    const envWithDedicatedKey = {
      ...TEST_ENV,
      EASYPARCEL_TOKEN_ENCRYPTION_KEY:
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    const encDedicated = encryptEasyParcelToken(plain, envWithDedicatedKey);
    const rotatedSecretEnv = {
      ...envWithDedicatedKey,
      EASYPARCEL_CLIENT_SECRET: "rotated-brand-new-secret-value",
    };
    assert.equal(decryptEasyParcelToken(encDedicated, rotatedSecretEnv), plain);
  });

  it("signs, verifies, and expires OAuth CSRF state tokens safely", () => {
    const now = 1_760_000_000_000;
    const { state } = createSignedOAuthState(
      {
        env: "sandbox",
        actor: "admin",
        redirectUri: TEST_ENV.EASYPARCEL_REDIRECT_URI,
        nowMs: now,
      },
      TEST_ENV
    );

    const valid = verifySignedOAuthState(state, TEST_ENV, now + 60_000);
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.payload.env, "sandbox");
      assert.equal(valid.payload.actor, "admin");
    }

    // Tampered signature rejected
    const badSig = verifySignedOAuthState(`${state}x`, TEST_ENV, now + 60_000);
    assert.equal(badSig.ok, false);

    // Expired state rejected (> 10 minutes)
    const expired = verifySignedOAuthState(state, TEST_ENV, now + 11 * 60_000);
    assert.equal(expired.ok, false);
  });

  it("builds official OAuth login URL and exchanges authorization_code & refresh_token with Basic Auth", async () => {
    const config = getEasyParcelOAuthConfig(undefined, TEST_ENV);
    assert.equal(config.configured, true);
    assert.equal(config.apiBaseUrl, "https://api.easyparcel.com/open_api/2026-09");

    const authUrl = buildEasyParcelAuthorizeUrl({
      clientId: config.clientId,
      redirectUri: config.redirectUri,
      state: "csrf-state-123",
    });
    const parsedUrl = new URL(authUrl);
    assert.equal(`${parsedUrl.origin}${parsedUrl.pathname}`, EASYPARCEL_OAUTH_LOGIN_URL);
    assert.equal(parsedUrl.searchParams.get("client_id"), config.clientId);
    assert.equal(parsedUrl.searchParams.get("redirect_uri"), config.redirectUri);
    assert.equal(parsedUrl.searchParams.get("state"), "csrf-state-123");

    const seenCalls: Array<{ url: string; authHeader: string; body: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      seenCalls.push({
        url: String(input),
        authHeader: headers.get("authorization") || "",
        body: String(init?.body || ""),
      });
      return mockJson({
        token_type: "Bearer",
        expires_in: 36000,
        expires_at: "2026-12-03T12:00:00.000Z",
        access_token: "live_access_tok_abc",
        refresh_token: "live_refresh_tok_xyz",
        refresh_token_expires_in: 31557600,
        refresh_token_expires_at: "2027-12-02T12:00:00.000Z",
        app: {
          client_id: config.clientId,
          callbackUrls: [],
          redirectUris: [config.redirectUri],
        },
      });
    };

    const exchanged = await exchangeEasyParcelAuthorizationCode(
      {
        config,
        code: "auth_code_777",
        redirectUri: config.redirectUri,
        state: "csrf-state-123",
      },
      { fetchImpl: mockFetch }
    );
    assert.equal(exchanged.ok, true);
    if (!exchanged.ok) return;
    assert.equal(exchanged.data.accessToken, "live_access_tok_abc");
    assert.equal(exchanged.data.refreshToken, "live_refresh_tok_xyz");
    assert.equal(exchanged.data.expiresInSec, 36000);
    assert.equal(seenCalls[0].url, EASYPARCEL_OAUTH_TOKEN_URL);
    const expectedBasic = `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`;
    assert.equal(seenCalls[0].authHeader, expectedBasic);
    const form1 = new URLSearchParams(seenCalls[0].body);
    assert.equal(form1.get("grant_type"), "authorization_code");
    assert.equal(form1.get("code"), "auth_code_777");

    // Token refresh
    const refreshed = await refreshEasyParcelAccessToken(
      {
        config,
        refreshToken: "live_refresh_tok_xyz",
        redirectUri: config.redirectUri,
      },
      { fetchImpl: mockFetch }
    );
    assert.equal(refreshed.ok, true);
    const form2 = new URLSearchParams(seenCalls[1].body);
    assert.equal(form2.get("grant_type"), "refresh_token");
    assert.equal(form2.get("refresh_token"), "live_refresh_tok_xyz");
  });
});

describe("EasyParcel Open API 2026-09: Wallet, Quotations, Drop-off, Submit, Details, Tracking & Cancel", () => {
  it("maps Malaysian states to ISO 3166-2 and normalizes MY phone numbers", () => {
    assert.equal(toMalaysiaIso3166Subdivision("SGR"), "MY-10");
    assert.equal(toMalaysiaIso3166Subdivision("KUL"), "MY-14");
    assert.equal(toMalaysiaIso3166Subdivision("JHR"), "MY-01");
    assert.equal(toMalaysiaIso3166Subdivision("SBH"), "MY-12");
    assert.equal(toMalaysiaIso3166Subdivision("SWK"), "MY-13");
    assert.equal(toMalaysiaIso3166Subdivision("INVALID"), null);

    assert.equal(formatMalaysiaOpenApiPhone("012-345 6789"), "123456789");
    assert.equal(formatMalaysiaOpenApiPhone("+60 19-876 5432"), "198765432");
  });

  it("queries GET /wallet, GET /account/get_account_information, POST /shipment/quotations, and POST /courier/get_courier_dropoff_points", async () => {
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get("authorization");
      assert.equal(authHeader, "Bearer test_bearer_token");

      if (url.endsWith("/wallet")) {
        return mockJson({
          status_code: 200,
          message: "Success",
          data: {
            wallet: [{ balance: 128.5, currency: "MYR" }],
            free_credit_wallet: [{ balance: 10.0, currency: "MYR" }],
          },
        });
      }
      if (url.endsWith("/account/get_account_information")) {
        return mockJson({
          status_code: 200,
          message: "Success",
          data: {
            account: { name: "Bylianiesa Studio", account_type: "Business" },
            address: {
              pickup_address: {
                postcode: "40200",
                city: "Shah Alam",
                province_code: "MY-10",
              },
            },
          },
        });
      }
      if (url.endsWith("/shipment/quotations")) {
        const payload = JSON.parse(String(init?.body || "{}"));
        assert.equal(payload.shipment[0].sender.postcode, "40200");
        assert.equal(payload.shipment[0].sender.subdivision_code, "MY-10");
        assert.equal(payload.shipment[0].receiver.postcode, "93000");
        assert.equal(payload.shipment[0].receiver.subdivision_code, "MY-13");
        return mockJson({
          status_code: 200,
          message: "Success",
          data: [
            {
              status: "success",
              quotations: [
                {
                  service_id: "EP-PU-1",
                  service_name: "DHL Pickup Only",
                  courier_id: "EP-CR-DHL",
                  courier_name: "DHL eCommerce",
                  courier_logo: "https://easyparcel.com/dhl.png",
                  delivery_duration: "2-3 working days",
                  is_pickup: true,
                  is_dropoff: false,
                  is_deliver_to_point: false,
                  currency: "MYR",
                  total_amount: "16.90",
                  shipment_price: "16.90",
                },
                {
                  service_id: "EP-DO-1",
                  service_name: "J&T Drop-off",
                  courier_id: "EP-CR-JNT",
                  courier_name: "J&T Express",
                  courier_logo: "https://easyparcel.com/jnt.png",
                  delivery_duration: "3-5 working days",
                  is_pickup: false,
                  is_dropoff: true,
                  is_deliver_to_point: false,
                  currency: "MYR",
                  total_amount: "14.50",
                  shipment_price: "14.50",
                },
              ],
            },
          ],
        });
      }
      if (url.endsWith("/courier/get_courier_dropoff_points")) {
        const payload = JSON.parse(String(init?.body || "{}"));
        assert.equal(payload.courier_id, "EP-CR-JNT");
        assert.equal(payload.state_code, "MY-10");
        return mockJson({
          status_code: 200,
          message: "Success",
          data: [
            {
              point_id: "EP-CB0FF",
              name: "J&T Seksyen 20 Shah Alam",
              address_1: "No 5 Jalan Singa",
              address_2: "Seksyen 20",
              postcode: "40300",
              city: "Shah Alam",
              state: "sgr",
              phone_number: "03-55441122",
            },
          ],
        });
      }
      return mockJson({ status_code: 404, message: "Not found" }, 404);
    };

    const wallet = await openApiGetWalletBalance("test_bearer_token", { fetchImpl: mockFetch });
    assert.equal(wallet.ok, true);
    if (wallet.ok) {
      assert.equal(wallet.data.balanceSen, 12850);
      assert.equal(wallet.data.freeCreditSen, 1000);
    }

    const acct = await openApiGetAccountInfo("test_bearer_token", { fetchImpl: mockFetch });
    assert.equal(acct.ok, true);
    if (acct.ok) {
      assert.equal(acct.data.accountName, "Bylianiesa Studio");
    }

    const quotes = await openApiGetQuotations(
      "test_bearer_token",
      {
        pickPostcode: "40200",
        pickState: "SGR",
        sendPostcode: "93000",
        sendState: "SWK",
        weightKg: 1.0,
        lengthCm: 20,
        widthCm: 15,
        heightCm: 5,
      },
      { fetchImpl: mockFetch }
    );
    assert.equal(quotes.ok, true);
    if (!quotes.ok) return;
    assert.equal(quotes.data.rates.length, 2);
    assert.equal(filterRatesByFulfilmentMode(quotes.data.rates, "dropoff").length, 1);
    assert.equal(filterRatesByFulfilmentMode(quotes.data.rates, "dropoff")[0].serviceId, "EP-DO-1");
    assert.equal(filterRatesByFulfilmentMode(quotes.data.rates, "pickup")[0].serviceId, "EP-PU-1");

    const pts = await openApiGetDropoffPoints(
      "test_bearer_token",
      { courierId: "EP-CR-JNT", postcode: "40200", city: "Shah Alam", state: "SGR" },
      { fetchImpl: mockFetch }
    );
    assert.equal(pts.ok, true);
    if (pts.ok) {
      assert.equal(pts.data.points[0].pointId, "EP-CB0FF");
    }
  });

  it("submits orders with Idempotency-Key & sender.point_code, handles 409 duplicate, fetches AWB details, tracks numeric codes, and cancels shipments", async () => {
    let seenIdemKey = "";
    let seenPointCode = "";
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/shipment/submit_orders")) {
        seenIdemKey = new Headers(init?.headers).get("idempotency-key") || "";
        const body = JSON.parse(String(init?.body || "{}"));
        seenPointCode = body.shipment[0].sender.point_code || "";
        return mockJson({
          status_code: 200,
          message: "1 requests success, 0 request error.",
          data: [
            {
              order_details: { order_number: "EI-2612-AA11" },
              pricing_breakdown: { currency_code: "MYR", total_paid_amount: "7.50" },
              shipments: [
                {
                  status: "success",
                  shipment_number: "ES-2612-BB22",
                  courier: "J&T Express",
                  awb_number: null,
                  awb_url: "",
                  tracking_url: null,
                  pricing_breakdown: { total_paid_amount: "7.50" },
                },
              ],
            },
          ],
        });
      }
      if (url.endsWith("/shipment/details")) {
        return mockJson({
          status_code: 200,
          message: "success",
          data: [
            {
              shipment_number: "ES-2612-BB22",
              order_number: "EI-2612-AA11",
              shipment_details: {
                shipment_status_code: 7,
                shipment_status: "Schedule In Arrangement",
                awb_number: "JT999888777",
                awb_url: "https://api.easyparcel.com/labels/JT999888777.pdf",
                tracking_url: "https://easyparcel.com/my/en/track/details/?awb=JT999888777",
                coll_date: "2026-12-03 00:00:00",
              },
              courier: { courier_name: "J&T Express", service_id: "EP-DO-1" },
            },
          ],
        });
      }
      if (url.endsWith("/shipment/tracking_status")) {
        return mockJson({
          status_code: 200,
          message: "1 requests success, 0 request error.",
          data: {
            results: [
              {
                status: "success",
                awb_number: "JT999888777",
                shipment_number: "ES-2612-BB22",
                order_number: "EI-2612-AA11",
                latest_shipment_status_code: 5,
                latest_tracking_status: "Delivered",
                latest_event_date: "2026-12-04 15:20:00",
                status_log: [
                  {
                    event_date: "2026-12-04 15:20:00",
                    shipment_status_code: 5,
                    tracking_status: "Delivered",
                    location: "Kuala Lumpur Hub",
                  },
                ],
              },
            ],
          },
        });
      }
      if (url.endsWith("/shipment/cancel")) {
        return mockJson({
          status_code: 200,
          message: "1 requests success, 0 request error.",
          data: [
            {
              status: "success",
              message: "Shipment Cancelled",
              shipment_number: "ES-2612-BB22",
            },
          ],
        });
      }
      return mockJson({});
    };

    const submit = await openApiSubmitOrder(
      "test_bearer_token",
      {
        reference: "BYL-20261202-001",
        serviceId: "EP-DO-1",
        collectionDate: "2026-12-03",
        weightKg: 0.5,
        widthCm: 15,
        lengthCm: 20,
        heightCm: 5,
        content: "Pastel Keychain Set",
        valueSen: 5500,
        quantity: 2,
        senderName: "Bylianiesa Studio",
        senderCompany: "Bylianiesa",
        senderPhone: "0123456789",
        senderAddr1: "No 12 Jalan Studio",
        senderAddr2: "",
        senderPostcode: "40200",
        senderCity: "Shah Alam",
        senderState: "SGR",
        senderPointCode: "EP-CB0FF",
        receiverName: "Aisyah",
        receiverPhone: "0198765432",
        receiverEmail: "aisyah@example.com",
        receiverAddr1: "No 8 Jalan BB",
        receiverAddr2: "",
        receiverPostcode: "50200",
        receiverCity: "Kuala Lumpur",
        receiverState: "KUL",
      },
      "ep_ship_BYL-20261202-001",
      { fetchImpl: mockFetch }
    );
    assert.equal(submit.ok, true);
    assert.equal(seenIdemKey, "ep_ship_BYL-20261202-001");
    assert.equal(seenPointCode, "EP-CB0FF");
    if (!submit.ok) return;
    assert.equal(submit.data.shipmentNumber, "ES-2612-BB22");
    assert.equal(submit.data.paidAmountSen, 750);

    // Follow-up details resolves async AWB
    const details = await openApiGetShipmentDetails("test_bearer_token", "ES-2612-BB22", {
      fetchImpl: mockFetch,
    });
    assert.equal(details.ok, true);
    if (details.ok) {
      assert.equal(details.data.awbNumber, "JT999888777");
      assert.equal(details.data.normalizedStatus, "booked");
    }

    // Tracking status maps code 5 -> delivered
    const track = await openApiGetTrackingStatus("test_bearer_token", ["JT999888777"], {
      fetchImpl: mockFetch,
    });
    assert.equal(track.ok, true);
    if (track.ok) {
      assert.equal(track.data.results[0].normalizedStatus, "delivered");
      assert.equal(track.data.results[0].events.length, 1);
    }

    assert.equal(mapOpenApiShipmentStatusCode(0), "cancelled");
    assert.equal(mapOpenApiShipmentStatusCode(3), "collected");
    assert.equal(mapOpenApiShipmentStatusCode(4), "in_transit");
    assert.equal(mapOpenApiShipmentStatusCode(5), "delivered");
    assert.equal(mapOpenApiShipmentStatusCode(6), "returned");

    // Cancel shipment returns success
    const cancel = await openApiCancelShipment(
      "test_bearer_token",
      "ES-2612-BB22",
      "Customer requested change",
      { fetchImpl: mockFetch }
    );
    assert.equal(cancel.ok, true);
    if (cancel.ok) {
      assert.equal(cancel.data.cancelled, true);
    }

    // 409 duplicate in-flight on HTTP 200 handled cleanly
    const dupRes = await openApiSubmitOrder(
      "test_bearer_token",
      {
        reference: "BYL-DUP",
        serviceId: "EP-DO-1",
        collectionDate: "2026-12-03",
        weightKg: 0.5,
        widthCm: 15,
        lengthCm: 20,
        heightCm: 5,
        content: "Charms",
        valueSen: 2000,
        quantity: 1,
        senderName: "Studio",
        senderCompany: "Bylianiesa",
        senderPhone: "0123456789",
        senderAddr1: "No 12 Jalan Studio",
        senderAddr2: "",
        senderPostcode: "40200",
        senderCity: "Shah Alam",
        senderState: "SGR",
        receiverName: "Aisyah",
        receiverPhone: "0198765432",
        receiverAddr1: "No 8 Jalan BB",
        receiverAddr2: "",
        receiverPostcode: "50200",
        receiverCity: "Kuala Lumpur",
        receiverState: "KUL",
      },
      "ep_ship_BYL-DUP",
      {
        fetchImpl: async () =>
          mockJson({
            status_code: 409,
            message: "Duplicate Request",
            data: "A request with this idempotency key is still being processed.",
          }),
      }
    );
    assert.equal(dupRes.ok, false);
    if (!dupRes.ok) {
      assert.equal(dupRes.code, "EASYPARCEL_DUPLICATE_IN_PROGRESS");
      assert.equal(dupRes.status, 409);
      assert.equal(dupRes.retryable, true);
    }
  });

  it("never falls back to localhost or untrusted origins in production and compares states in constant time", () => {
    // Production with no redirect env vars falls back to official canonical domain
    const prodFallback = getEasyParcelOAuthConfig("http://evil.example.com", {
      NODE_ENV: "production",
      EASYPARCEL_CLIENT_ID: "cid",
      EASYPARCEL_CLIENT_SECRET: "csec",
    });
    assert.equal(
      prodFallback.redirectUri,
      "https://bylianiesa.vercel.app/api/admin/easyparcel/oauth/callback"
    );

    // Production rejects localhost in NEXT_PUBLIC_SITE_URL and falls back safely
    const prodLocalNextUrl = resolveEasyParcelAppOrigin("http://localhost:3000", {
      NODE_ENV: "production",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
    });
    assert.equal(prodLocalNextUrl, "https://bylianiesa.vercel.app");

    // Production honors VERCEL_PROJECT_PRODUCTION_URL when NEXT_PUBLIC_SITE_URL is unset
    const prodVercelUrl = resolveEasyParcelAppOrigin(undefined, {
      NODE_ENV: "production",
      VERCEL_PROJECT_PRODUCTION_URL: "bylianiesa.vercel.app",
    });
    assert.equal(prodVercelUrl, "https://bylianiesa.vercel.app");

    // Explicit EASYPARCEL_REDIRECT_URI origin takes top priority
    const explicitOrigin = resolveEasyParcelAppOrigin("http://evil.example.com", {
      NODE_ENV: "production",
      EASYPARCEL_REDIRECT_URI:
        "https://bylianiesa.vercel.app/api/admin/easyparcel/oauth/callback",
      NEXT_PUBLIC_SITE_URL: "https://other.example.com",
    });
    assert.equal(explicitOrigin, "https://bylianiesa.vercel.app");

    // Development still allows local fallback origin
    const devFallback = getEasyParcelOAuthConfig("http://localhost:3000", {
      NODE_ENV: "development",
      EASYPARCEL_CLIENT_ID: "cid",
      EASYPARCEL_CLIENT_SECRET: "csec",
    });
    assert.equal(
      devFallback.redirectUri,
      "http://localhost:3000/api/admin/easyparcel/oauth/callback"
    );

    // Constant-time string comparison for CSRF state & actor checks
    assert.equal(timingSafeStringEqual("state-abc-123", "state-abc-123"), true);
    assert.equal(timingSafeStringEqual("state-abc-123", "state-abc-124"), false);
    assert.equal(timingSafeStringEqual("short", "longer-string"), false);
    assert.equal(timingSafeStringEqual("", ""), false);
  });

  it("enforces dedicated >= 32-char EASYPARCEL_TOKEN_ENCRYPTION_KEY in production without secret fallback", () => {
    const validKey =
      "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
    const prodValidEnv = {
      NODE_ENV: "production",
      EASYPARCEL_CLIENT_ID: "00000000-0000-4000-8000-000000000001",
      EASYPARCEL_CLIENT_SECRET: "prod-client-secret-should-never-be-used",
      ADMIN_SESSION_SECRET: "prod-admin-session-secret-should-never-be-used",
      EASYPARCEL_TOKEN_ENCRYPTION_KEY: validKey,
    };

    // 1. Production with valid dedicated key succeeds for encrypt & decrypt
    const checkOk = validateEasyParcelTokenEncryptionConfig(prodValidEnv);
    assert.equal(checkOk.ok, true);
    const token = "ep_prod_access_token_xyz";
    const encrypted = encryptEasyParcelToken(token, prodValidEnv);
    assert.ok(encrypted.startsWith("v1:"));
    assert.equal(decryptEasyParcelToken(encrypted, prodValidEnv), token);

    // Rotating CLIENT_SECRET and ADMIN_SESSION_SECRET in production keeps dedicated key decryption working
    const prodRotatedSecretsEnv = {
      ...prodValidEnv,
      EASYPARCEL_CLIENT_SECRET: "completely-different-client-secret",
      ADMIN_SESSION_SECRET: "completely-different-admin-secret",
    };
    assert.equal(decryptEasyParcelToken(encrypted, prodRotatedSecretsEnv), token);

    // Different valid-length key cleanly fails GCM decryption (returns null)
    const prodWrongKeyEnv = {
      ...prodValidEnv,
      EASYPARCEL_TOKEN_ENCRYPTION_KEY: "z".repeat(64),
    };
    assert.equal(decryptEasyParcelToken(encrypted, prodWrongKeyEnv), null);

    // 2. Production with missing or whitespace-only key is rejected (no fallback to CLIENT_SECRET / ADMIN_SESSION_SECRET)
    for (const missingVal of [undefined, "", "                                "]) {
      const prodMissingEnv = {
        NODE_ENV: "production",
        EASYPARCEL_CLIENT_SECRET: "prod-client-secret-must-not-leak",
        ADMIN_SESSION_SECRET: "prod-admin-secret-must-not-leak",
        EASYPARCEL_TOKEN_ENCRYPTION_KEY: missingVal,
      };
      const checkMissing = validateEasyParcelTokenEncryptionConfig(prodMissingEnv);
      assert.equal(checkMissing.ok, false);
      if (!checkMissing.ok) {
        assert.match(checkMissing.error, /EASYPARCEL_TOKEN_ENCRYPTION_KEY/);
        assert.equal(checkMissing.error.includes("must-not-leak"), false);
      }
      assert.throws(
        () => encryptEasyParcelToken(token, prodMissingEnv),
        (err: unknown) =>
          err instanceof EasyParcelEncryptionConfigError &&
          /EASYPARCEL_TOKEN_ENCRYPTION_KEY/.test(err.message) &&
          !err.message.includes("must-not-leak")
      );
      assert.throws(
        () => decryptEasyParcelToken(encrypted, prodMissingEnv),
        (err: unknown) => err instanceof EasyParcelEncryptionConfigError
      );
    }

    // 3. Production with short (< 32 chars) key is rejected without fallback or leaking the key
    const shortKey = "too-short-secret-key-31-chars!!";
    assert.equal(shortKey.length, 31);
    const prodShortEnv = {
      NODE_ENV: "production",
      EASYPARCEL_CLIENT_SECRET: "prod-client-secret-must-not-leak",
      ADMIN_SESSION_SECRET: "prod-admin-secret-must-not-leak",
      EASYPARCEL_TOKEN_ENCRYPTION_KEY: shortKey,
    };
    assert.equal(validateEasyParcelTokenEncryptionConfig(prodShortEnv).ok, false);
    assert.throws(
      () => encryptEasyParcelToken(token, prodShortEnv),
      (err: unknown) =>
        err instanceof EasyParcelEncryptionConfigError &&
        !err.message.includes(shortKey) &&
        !err.message.includes("must-not-leak")
    );
    assert.throws(
      () => decryptEasyParcelToken(encrypted, prodShortEnv),
      (err: unknown) => err instanceof EasyParcelEncryptionConfigError
    );

    // 4. Development & test environments preserve fallback compatibility
    for (const nonProdEnv of ["development", "test", undefined]) {
      const devFallbackEnv = {
        NODE_ENV: nonProdEnv,
        EASYPARCEL_CLIENT_SECRET: "dev-client-secret-12345",
        ADMIN_SESSION_SECRET: "dev-admin-session-secret-12345",
      };
      assert.equal(validateEasyParcelTokenEncryptionConfig(devFallbackEnv).ok, true);
      const devEnc = encryptEasyParcelToken(token, devFallbackEnv);
      assert.equal(decryptEasyParcelToken(devEnc, devFallbackEnv), token);
    }
  });

  it("parses official nested EasyParcel Open API 2026-09 courier + pricing quotations and formats JSON ETA", async () => {
    const res = await openApiGetQuotations(
      "test_bearer_token",
      {
        pickPostcode: "40200",
        pickState: "SGR",
        sendPostcode: "40200",
        sendState: "SGR",
        weightKg: 0.5,
        widthCm: 15,
        lengthCm: 20,
        heightCm: 5,
        parcelValueSen: 1000,
      },
      {
        fetchImpl: async () =>
          mockJson({
            status_code: 200,
            message: "1 request success, 0 request error.",
            data: [
              {
                status: "success",
                quotations: [
                  {
                    courier: {
                      service_id: "EP-CS050",
                      service_name: "J&T Express (Drop-Off) (From Point to Door)",
                      courier_id: "EP-CR0JT",
                      courier_name: "J&T Express (Malaysia) Sdn. Bhd.",
                      courier_logo: "https://static.easyparcel.com/jt.jpg",
                      delivery_duration: '{"type":"days","value":"3"}',
                      is_pickup: false,
                      is_dropoff: true,
                      is_deliver_to_point: false,
                    },
                    pricing: {
                      currency: "MYR",
                      total_amount: 8.45,
                      shipment_price: 7.41,
                      seller_payable_amount: 8.45,
                      total_features_price: 0.43,
                    },
                  },
                  {
                    courier: {
                      service_id: "EP-CS094",
                      service_name: "Pos MELPlus (Drop Off) (From Point to Door)",
                      courier_id: "EP-CR0PM",
                      courier_name: "Pos Malaysia Berhad (Melplus)",
                      courier_logo: "https://static.easyparcel.com/pos.jpg",
                      delivery_duration: null,
                      is_pickup: false,
                      is_dropoff: true,
                      is_deliver_to_point: false,
                    },
                    pricing: {
                      currency: "MYR",
                      total_amount: 7.63,
                      shipment_price: 6.63,
                      seller_payable_amount: 7.63,
                    },
                  },
                  {
                    courier: {
                      service_id: "EP-CS096",
                      service_name: "Aramex (Pick Up) (From Door to Door)",
                      courier_id: "EP-CR0AP",
                      courier_name: "Aramex",
                      courier_logo: "https://static.easyparcel.com/aramex.jpg",
                      delivery_duration: '{"type":"days","value":"1"}',
                      is_pickup: true,
                      is_dropoff: false,
                      is_deliver_to_point: false,
                    },
                    pricing: {
                      currency: "MYR",
                      total_amount: 13.43,
                      shipment_price: 12.25,
                    },
                  },
                ],
              },
            ],
          }),
      }
    );

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.rates.length, 3);
      assert.equal(res.data.rates[0].serviceId, "EP-CS094");
      assert.equal(res.data.rates[0].priceSen, 763);
      assert.equal(res.data.rates[0].supportsDropoff, true);
      assert.equal(res.data.rates[0].deliveryEta, "");
      assert.equal(res.data.rates[1].serviceId, "EP-CS050");
      assert.equal(res.data.rates[1].priceSen, 845);
      assert.equal(res.data.rates[1].deliveryEta, "3 working days");
      assert.equal(res.data.rates[2].serviceId, "EP-CS096");
      assert.equal(res.data.rates[2].supportsPickup, true);
      assert.equal(res.data.rates[2].deliveryEta, "1 working day");
    }

    // Distinguishes unparsable quotation items from an empty route response
    const badSchemaRes = await openApiGetQuotations(
      "test_bearer_token",
      {
        pickPostcode: "40200",
        pickState: "SGR",
        sendPostcode: "40200",
        sendState: "SGR",
        weightKg: 0.5,
      },
      {
        fetchImpl: async () =>
          mockJson({
            status_code: 200,
            data: [{ status: "success", quotations: [{ unexpected: true }] }],
          }),
      }
    );
    assert.equal(badSchemaRes.ok, false);
    if (!badSchemaRes.ok) {
      assert.equal(badSchemaRes.code, "EASYPARCEL_UNPARSABLE_RATES");
      assert.equal(badSchemaRes.status, 502);
      assert.equal(badSchemaRes.retryable, true);
    }

    assert.equal(formatOpenApiDeliveryDuration('{"type":"days","value":"3"}'), "3 working days");
    assert.equal(formatOpenApiDeliveryDuration("1-3 working days"), "1-3 working days");
    assert.equal(formatOpenApiDeliveryDuration(null), "");
  });
});
