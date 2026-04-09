from flask import jsonify, request

from app.routes import bp
from app.services.analytics import track_event
from app.services.payments import create_checkout_session


@bp.route("/payments/create-checkout-session", methods=["POST"])
def create_checkout():
    body = request.get_json(silent=True) or {}
    property_input = (body.get("property_input") or "").strip()
    tier = (body.get("tier") or "pro").strip().lower()
    success_url = body.get("success_url")
    cancel_url = body.get("cancel_url")

    if tier not in ("pro", "full", "full_report"):
        return jsonify({"error": "Field 'tier' must be 'pro'"}), 400
    if not property_input:
        property_input = "unknown_property"

    checkout = create_checkout_session(
        property_input=property_input,
        tier="pro",
        success_url=success_url,
        cancel_url=cancel_url,
    )
    if not checkout.get("success"):
        return jsonify(checkout), 422

    track_event(
        "checkout_session_created",
        properties={
            "tier": "pro",
            "session_id": checkout.get("session_id"),
        },
        request_context=request,
    )
    return jsonify(checkout), 200
