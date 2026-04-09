from flask import request, jsonify
from app.routes import bp
from app.services.scraper import fetch_property_data
from app.services.claude_service import analyze_property
from app.services.calculator import calculate_monthly_costs
from app.services.analytics import track_event
from app.utils.validators import validate_analyze_input


@bp.route("/analyze", methods=["POST"])
def analyze():
    body = request.get_json(silent=True)
    if not body:
        return jsonify({"error": "Request body must be JSON"}), 400

    error = validate_analyze_input(body)
    if error:
        return jsonify({"error": error}), 400

    user_input = body["input"].strip()
    tier = body.get("tier", "free")  # "free" | "pro"
    down_pct = float(body.get("down_payment_pct", 0.05))
    interest_rate = float(body.get("interest_rate", 0.068))
    input_type = "zillow_url" if "zillow.com" in user_input.lower() else "address"

    track_event(
        "analyze_requested",
        properties={"tier": tier, "input_type": input_type},
        request_context=request,
    )

    # ── 1. Fetch property data ────────────────────────────────────────────────
    property_data = fetch_property_data(user_input)

    if not property_data.get("success"):
        track_event(
            "analyze_failed",
            properties={"stage": "property_fetch", "error": property_data.get("error"), "tier": tier},
            request_context=request,
        )
        return jsonify({"error": property_data.get("error", "Could not fetch property data")}), 422

    # ── 2. Monthly cost calculator ────────────────────────────────────────────
    monthly_costs = None
    if property_data.get("price"):
        monthly_costs = calculate_monthly_costs(
            price=property_data["price"],
            down_payment_pct=down_pct,
            interest_rate=interest_rate,
            hoa_monthly=property_data.get("hoa_monthly", 0),
        )

    # ── 3. Claude AI analysis ─────────────────────────────────────────────────
    analysis = analyze_property(property_data, tier=tier)
    if analysis.get("error"):
        track_event(
            "analyze_failed",
            properties={"stage": "ai_analysis", "error": analysis.get("error"), "tier": tier},
            request_context=request,
        )
        return jsonify({"error": analysis.get("error")}), 502

    # ── 4. Build response ─────────────────────────────────────────────────────
    price = property_data.get("price")
    response = {
        "property": {
            "address": property_data.get("address"),
            "listing_price": price,
            "listing_price_formatted": f"${price:,.0f}" if price else None,
            "property_type": property_data.get("property_type"),
            "beds": property_data.get("beds"),
            "baths": property_data.get("baths"),
            "sqft": property_data.get("sqft"),
            "year_built": property_data.get("year_built"),
            "days_on_market": property_data.get("days_on_market"),
            "source": property_data.get("source"),
            "source_url": property_data.get("source_url"),
        },
        "monthly_costs": monthly_costs,
        "quick_price_check": analysis.get("quick_price_check"),
        "rental_estimate": analysis.get("rental_estimate"),
    }

    if tier == "pro":
        response["full_analysis"] = {
            "verdict": analysis.get("verdict"),
            "verdict_explanation": analysis.get("verdict_explanation"),
            "red_flags": analysis.get("red_flags", []),
            "negotiation_strategy": analysis.get("negotiation_strategy", []),
            "bottom_line": analysis.get("bottom_line"),
        }

    track_event(
        "analyze_completed",
        properties={
            "tier": tier,
            "input_type": input_type,
            "source": property_data.get("source"),
            "has_price": bool(property_data.get("price")),
            "verdict": analysis.get("verdict") if tier == "pro" else None,
        },
        request_context=request,
    )

    return jsonify(response), 200
