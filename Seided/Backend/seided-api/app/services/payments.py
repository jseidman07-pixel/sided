import requests
from flask import current_app


def _truncate(value, max_len=450):
    text = "" if value is None else str(value)
    return text[:max_len]


def create_checkout_session(property_input, tier="pro", success_url=None, cancel_url=None):
    app_base = current_app.config.get("APP_BASE_URL", "http://127.0.0.1:5500").rstrip("/")
    if current_app.config.get("DEMO_MODE", True):
        demo_success = (
            success_url
            or current_app.config.get("STRIPE_SUCCESS_URL")
            or (app_base + "/Seided%20Sample%20Report.html?checkout=success&mode=demo")
        )
        return {
            "success": True,
            "checkout_url": demo_success,
            "session_id": "demo_checkout_session",
            "mode": "demo",
        }

    secret_key = current_app.config.get("STRIPE_SECRET_KEY")
    if not secret_key:
        return {
            "success": False,
            "error": "Stripe is not configured. Set STRIPE_SECRET_KEY first.",
            "code": "stripe_not_configured",
        }

    success = (
        success_url
        or current_app.config.get("STRIPE_SUCCESS_URL")
        or (app_base + "/Seided%20Sample%20Report.html?checkout=success")
    )
    cancel = (
        cancel_url
        or current_app.config.get("STRIPE_CANCEL_URL")
        or (app_base + "/Seided%20Landing%20Page.html#pricing")
    )

    payload = {
        "mode": "payment",
        "success_url": success,
        "cancel_url": cancel,
        "allow_promotion_codes": "true",
        "metadata[property_input]": _truncate(property_input),
        "metadata[tier]": _truncate(tier),
    }

    price_id = current_app.config.get("STRIPE_PRICE_ID_PRO")
    if price_id:
        payload["line_items[0][price]"] = price_id
    else:
        payload["line_items[0][price_data][currency]"] = "usd"
        payload["line_items[0][price_data][unit_amount]"] = "2900"
        payload["line_items[0][price_data][product_data][name]"] = "Seided Pro Property Report"
    payload["line_items[0][quantity]"] = "1"

    headers = {
        "Authorization": "Bearer " + secret_key,
        "Content-Type": "application/x-www-form-urlencoded",
    }
    try:
        resp = requests.post(
            "https://api.stripe.com/v1/checkout/sessions",
            data=payload,
            headers=headers,
            timeout=20,
        )
    except requests.RequestException as exc:
        return {"success": False, "error": "Stripe request failed: " + str(exc), "code": "stripe_network_error"}

    data = resp.json()
    if 200 <= resp.status_code < 300:
        return {
            "success": True,
            "checkout_url": data.get("url"),
            "session_id": data.get("id"),
        }

    message = data.get("error", {}).get("message") if isinstance(data, dict) else None
    return {
        "success": False,
        "error": message or ("Stripe returned HTTP " + str(resp.status_code)),
        "code": "stripe_http_error",
        "status_code": resp.status_code,
    }
