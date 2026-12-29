#!/usr/bin/env python3
"""Records real API responses as test fixtures for ApseCore.

Local development server with fixture accounts ONLY. It places a few test orders,
one RFQ, one booking and one ticket. Session tokens are never written to disk.

    python3 ios/scripts/capture_fixtures.py [http://localhost:4000/api/v1]
"""
import datetime, json, os, sys, urllib.error, urllib.parse, urllib.request, uuid

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4000/api/v1").rstrip("/")
if urllib.parse.urlparse(BASE).hostname not in ("localhost", "127.0.0.1"):
    sys.exit("Refusing to record from anything but a local server.")
OUT = os.path.join(os.path.dirname(__file__), "../ApseCore/Tests/ApseCoreTests/Fixtures")
PASSWORD = "fixture password 1"
ADDRESS = {"name": "Fixture Buyer", "phone": "9000000000", "line1": "1 Test Street", "city": "Hubli",
           "region": "Karnataka", "postal_code": "580020", "country": "IN"}


def call(method, path, body=None, token=None, headers=None, save=None):
    req = urllib.request.Request(BASE + path, method=method, data=None if body is None else json.dumps(body).encode())
    req.add_header("content-type", "application/json")
    if token:
        req.add_header("authorization", "Bearer " + token)
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req) as r:
            status, raw = r.status, r.read()
    except urllib.error.HTTPError as e:
        status, raw = e.code, e.read()
    data = json.loads(raw) if raw else None
    if save:
        shown = {**data, "token": "REDACTED"} if isinstance(data, dict) and "token" in data else data
        with open(os.path.join(OUT, save + ".json"), "w") as f:
            json.dump(shown, f, indent=1, ensure_ascii=False)
    print(f"{status} {method} {path}" + (f" -> {save}" if save else "") + ("" if status < 400 else f"  {data}"))
    return data


def login(who, save=None):
    return call("POST", "/auth/login", {"email": who + "@fixtures.test", "password": PASSWORD, "client": "ios"}, save=save)["token"]


buyer, seller = login("buyer", "login"), login("seller")
get = lambda path, save=None, token=buyer: call("GET", path, token=token, save=save)

# Public catalogue
get("/config", "config", None)
products = get("/products?limit=6", "products", None)["items"]
get("/categories", "categories", None)
get("/content?type=banner,announcement", "content_empty", None)
get("/search/suggestions?q=ca", "suggestions", None)
get("/services", "services", None)
get("/services/fixture-camera-cleaning", "service_detail", None)
day = (datetime.date.today() + datetime.timedelta(days=5)).isoformat()
slots = get("/services/fixture-camera-cleaning/slots?date=" + day, "slots", None)["items"]
get("/products/" + products[0]["slug"], "product_detail", None)
get("/products/" + products[0]["slug"], "product_detail_wholesale")
get("/products?channel=wholesale&limit=2", "products_wholesale")

# Account
get("/me", "me_buyer")
get("/me", "me_seller", seller)
get("/me", "me_guest", None)
if not get("/me/addresses")["items"]:
    call("POST", "/me/addresses", {**ADDRESS, "label": "Home", "is_default": True}, buyer)
get("/me/addresses", "addresses")
get("/me/sessions", "sessions")
get("/me/notification-preferences", "notification_preferences")
get("/business-account", "business_account")

# Errors
call("POST", "/auth/login", {"email": "nobody@fixtures.test", "password": "wrong", "client": "ios"}, save="error_bad_credentials")
call("GET", "/orders", save="error_unauthenticated")
call("POST", "/me/addresses", {"name": ""}, buyer, save="error_validation")

# Cart and quote
variant, other = products[0]["default_variant"]["id"], products[1]["default_variant"]["id"]
call("POST", "/cart/quote", {"items": [{"variant_id": variant, "qty": 1000}, {"variant_id": str(uuid.uuid4()), "qty": 1}]}, save="quote_problems")
fill = lambda items: [call("PUT", "/cart/items/" + v, {"qty": n}, buyer) for v, n in items]
checkout = lambda method, save: call("POST", "/checkout", {"address": ADDRESS, "payment_method": method, "client": "ios"}, buyer,
                                     {"Idempotency-Key": str(uuid.uuid4())}, save)
fill([(variant, 2), (other, 1)])
get("/cart", "cart")

# Cash on delivery: order, fulfil, deliver, return
cod = checkout("cod", "checkout_cod")["order"]
parcel = cod["vendor_orders"][0]["id"]
get("/vendor/r/fulfilment", "fulfilment_list", seller)
act = lambda name, body={}: call("POST", f"/vendor/r/fulfilment/{parcel}/actions/{name}", body, seller, save="fulfilment_action" if name == "pack" else None)
act("pack")
get("/vendor/r/fulfilment/" + parcel, "fulfilment_detail", seller)
act("ship", {"carrier": "Fixture Couriers", "tracking_number": "FX123", "tracking_url": "https://example.test/track/FX123"})
act("tracking", {"status": "in_transit", "location": "Hubli", "note": "Left the depot"})
act("deliver")
call("POST", f"/orders/items/{cod['vendor_orders'][0]['items'][0]['id']}/return", {"qty": 1, "reason": "damaged", "detail": "Fixture return", "resolution": "refund"}, buyer, save="return_request")
get("/orders/" + cod["id"], "order_delivered")

# Online payment: failed attempt, retry, success
fill([(variant, 1)])
online = checkout("sandbox", "checkout_sandbox")
first = online["payment"]["id"]
get("/payments/" + first, "payment_pending")
call("POST", "/dev/sandbox-payments/" + first, {"outcome": "failed"}, buyer)
get("/payments/" + first, "payment_failed")
get("/orders/" + online["order"]["id"], "order_payment_failed")
again = call("POST", f"/orders/{online['order']['id']}/pay", {"provider": "sandbox", "client": "ios"}, buyer, save="pay_retry")
call("POST", "/dev/sandbox-payments/" + again["id"], {"outcome": "succeeded"}, buyer)
get("/payments/" + again["id"], "payment_succeeded")
call("POST", f"/orders/{online['order']['id']}/cancel", {"reason": "Fixture cancellation"}, buyer, save="order_cancelled")
get("/orders?limit=5", "orders")

# Trade, services, support
rfq = call("POST", "/rfqs", {"title": "Fixture cotton shirts", "description": "Plain white shirts for testing.", "qty": 500, "target_unit_minor": 25000,
                             "needed_by": day, "contact": {"name": "Fixture Buyer", "phone": "9000000000"}}, buyer, save="rfq_created")
get("/rfqs", "rfqs")
get("/rfqs/" + rfq["id"], "rfq_detail_open")
booking = call("POST", "/services/fixture-camera-cleaning/book", {"starts_at": slots[0]["starts_at"], "notes": "Fixture booking"}, buyer, save="booking_created")
get("/bookings", "bookings")
call("POST", f"/bookings/{booking['id']}/messages", {"body": "Is parking available?"}, buyer)
get("/bookings/" + booking["id"], "booking_detail")
call("POST", f"/bookings/{booking['id']}/cancel", {}, buyer)
ticket = call("POST", "/tickets", {"subject": "Fixture question", "body": "Where is my parcel?", "category": "order"}, buyer, save="ticket_created")
get("/tickets", "tickets")
get("/tickets/" + ticket["id"], "ticket_detail")
get("/me/notifications", "notifications")
get("/me/invoices", "invoices")
for t in (buyer, seller):
    call("POST", "/auth/logout", {}, t)
