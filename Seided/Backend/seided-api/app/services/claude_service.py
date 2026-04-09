"""
AI analysis service for Seided.

In demo mode, responses are generated with local deterministic logic so the app
works without paid API usage.
"""

import json
import logging
import re

import anthropic
from flask import current_app

logger = logging.getLogger(__name__)


def analyze_property(property_data, tier="free"):
    if current_app.config.get("DEMO_MODE", True):
        return _local_analysis(property_data, tier)

    api_key = current_app.config.get("ANTHROPIC_API_KEY")
    if not api_key:
        return {"error": "ANTHROPIC_API_KEY is missing. Enable DEMO_MODE or add a valid key."}

    model = current_app.config.get("CLAUDE_MODEL", "claude-opus-4-6")
    try:
        client = anthropic.Anthropic(api_key=api_key)
    except Exception as exc:
        logger.error("Failed to init Anthropic client: %s", exc)
        return {"error": "AI service unavailable"}

    prompt = _build_prompt(property_data, tier)

    try:
        message = client.messages.create(
            model=model,
            max_tokens=2048,
            messages=[{"role": "user", "content": prompt}],
        )
        raw = message.content[0].text
        return _parse_response(raw)
    except anthropic.APIError as exc:
        logger.error("Anthropic API error: %s", exc)
        return {"error": "AI analysis failed: " + str(exc)}
    except Exception as exc:
        logger.error("Unexpected error in Claude analysis: %s", exc)
        return {"error": "AI analysis failed"}


def _local_analysis(prop, tier):
    """
    Heuristic analysis for demo mode.
    Produces stable structured JSON without external API calls.
    """
    price = _as_number(prop.get("price"))
    sqft = _as_number(prop.get("sqft"))
    zestimate = _as_number(prop.get("zestimate"))
    days_on_market = _as_number(prop.get("days_on_market"))
    year_built = _as_number(prop.get("year_built"))
    hoa_monthly = _as_number(prop.get("hoa_monthly")) or 0

    if price and sqft and sqft > 0:
        psf = price / sqft
    else:
        psf = 185

    if zestimate and zestimate > 0:
        area_avg_psf = psf * 0.96 if price and sqft else 180
    elif price and sqft:
        area_avg_psf = psf * 0.94
    else:
        area_avg_psf = 180

    area_avg_psf = max(130, min(area_avg_psf, 420))

    if price and sqft and sqft > 0:
        fair_value = area_avg_psf * sqft
        over_pct = ((price - fair_value) / fair_value) * 100 if fair_value else 0
    else:
        fair_value = None
        over_pct = 0

    if over_pct >= 10:
        verdict = "WALK AWAY"
    elif over_pct >= 2:
        verdict = "NEGOTIATE"
    elif over_pct <= -4:
        verdict = "BUY"
    else:
        verdict = "NEGOTIATE"

    if days_on_market is not None and days_on_market > 45 and verdict == "NEGOTIATE":
        verdict = "BUY"
    if days_on_market is not None and days_on_market < 7 and verdict == "BUY":
        verdict = "NEGOTIATE"

    trend = "Stable"
    if days_on_market is not None:
        if days_on_market <= 15:
            trend = "Appreciating"
        elif days_on_market >= 60:
            trend = "Depreciating"

    if price:
        low_comp = int(price * 0.91)
        high_comp = int(price * 0.98)
        rental_mid = int(max(1200, price * 0.0059))
        rental_low = int(rental_mid * 0.93)
        rental_high = int(rental_mid * 1.07)
    else:
        low_comp = 315000
        high_comp = 335000
        rental_low = 1900
        rental_high = 2100

    quick = {
        "price_per_sqft": _fmt_money(psf, with_decimals=False) if price and sqft else None,
        "area_avg_psf": _fmt_money(area_avg_psf, with_decimals=False),
        "price_vs_market": _price_vs_text(over_pct, price_available=bool(price)),
        "neighborhood_trend": trend,
        "recent_comps_range": _fmt_money(low_comp) + " - " + _fmt_money(high_comp),
    }

    base = {
        "quick_price_check": quick,
        "rental_estimate": _fmt_money(rental_low) + "-" + _fmt_money(rental_high) + "/mo",
    }

    if tier != "pro":
        return base

    full = {
        "verdict": verdict,
        "verdict_explanation": _build_verdict_explanation(verdict, over_pct, trend, price_available=bool(price)),
        "red_flags": _build_flags(
            over_pct=over_pct,
            trend=trend,
            year_built=year_built,
            hoa_monthly=hoa_monthly,
            price_available=bool(price),
        ),
        "negotiation_strategy": _build_strategy(verdict, price, fair_value, low_comp, high_comp),
        "bottom_line": _build_bottom_line(verdict, over_pct, fair_value, price),
    }
    base.update(full)
    return base


def _build_flags(over_pct, trend, year_built, hoa_monthly, price_available):
    flags = []

    if not price_available:
        flags.append(
            {"severity": "yellow", "text": "Listing price is missing, so recommendation confidence is lower."}
        )
    elif over_pct >= 10:
        flags.append(
            {"severity": "red", "text": "List price appears materially above local comparable value."}
        )
    elif over_pct >= 2:
        flags.append(
            {"severity": "yellow", "text": "Price appears somewhat above estimated fair value, leaving negotiation room."}
        )
    else:
        flags.append(
            {"severity": "green", "text": "Price appears close to or below estimated fair market value."}
        )

    if trend == "Depreciating":
        flags.append({"severity": "red", "text": "Local trend signal is soft; be careful with upside assumptions."})
    elif trend == "Appreciating":
        flags.append({"severity": "green", "text": "Trend signal is positive; resale demand may be supportive."})
    else:
        flags.append({"severity": "yellow", "text": "Trend appears flat; buy only if numbers work today."})

    if year_built and year_built < 1995:
        flags.append({"severity": "yellow", "text": "Older construction may require higher near-term maintenance reserves."})
    elif year_built and year_built >= 2015:
        flags.append({"severity": "green", "text": "Newer build year can reduce immediate major-capex risk."})

    if hoa_monthly and hoa_monthly >= 250:
        flags.append({"severity": "yellow", "text": "HOA costs are meaningful and should be included in affordability limits."})

    if len(flags) < 3:
        flags.append({"severity": "green", "text": "Use inspection contingency and financing contingency to protect downside."})

    return flags[:5]


def _build_strategy(verdict, price, fair_value, low_comp, high_comp):
    if not price:
        return [
            "Ask for full seller disclosure package and exact list price details before negotiating.",
            "Use inspection and financing contingencies to preserve optionality.",
            "Do not waive protections until hard comp and condition data are verified.",
        ]

    if fair_value:
        anchor = int(min(price, fair_value * 0.98))
    else:
        anchor = int(price * 0.95)
    walk_away = int(max(anchor * 1.03, high_comp))

    if verdict == "BUY":
        return [
            "Open near list to stay competitive, but request targeted concessions tied to inspection items.",
            "Ask for a seller credit (1-2% of purchase price) instead of stretching list price.",
            "Set a hard cap at " + _fmt_money(walk_away) + " and avoid emotional bidding above it.",
        ]
    if verdict == "WALK AWAY":
        return [
            "If pursuing, anchor low around " + _fmt_money(anchor) + " and justify with recent comp range.",
            "Request concessions to offset risk; if seller refuses, exit quickly.",
            "Walk if total price exceeds " + _fmt_money(walk_away) + ".",
        ]
    return [
        "Anchor initial offer around " + _fmt_money(anchor) + " using comparable sales evidence.",
        "Request closing-cost credit or repairs to keep effective price below comp midpoint.",
        "Hold firm with a maximum price of " + _fmt_money(walk_away) + ".",
    ]


def _build_bottom_line(verdict, over_pct, fair_value, price):
    if not price:
        return (
            "This is a usable preliminary read, but missing price data limits confidence. "
            "Get complete listing details before committing."
        )
    if verdict == "BUY":
        return (
            "Numbers look workable. Move forward with standard protections, keep negotiations disciplined, "
            "and avoid overbidding beyond justified value."
        )
    if verdict == "WALK AWAY":
        return (
            "Risk-adjusted value appears weak at current pricing. Unless the seller moves materially, "
            "capital is likely better deployed on stronger alternatives."
        )

    fair_text = _fmt_money(fair_value) if fair_value else "fair-value range"
    return (
        "Potentially workable only with negotiation. Target a price closer to "
        + fair_text
        + " and keep a hard walk-away number."
    )


def _price_vs_text(over_pct, price_available):
    if not price_available:
        return "Price unavailable"
    if over_pct >= 10:
        return "Overpriced by ~" + str(int(round(over_pct))) + "%"
    if over_pct >= 2:
        return "Slightly overpriced by ~" + str(int(round(over_pct))) + "%"
    if over_pct <= -4:
        return "Below market by ~" + str(int(round(abs(over_pct)))) + "%"
    return "Roughly in line with market"


def _build_verdict_explanation(verdict, over_pct, trend, price_available):
    if not price_available:
        return (
            "Insufficient pricing data to make a high-confidence call. "
            "Use this as a directional read only and verify list/comp details."
        )

    if verdict == "BUY":
        return (
            "Estimated value appears supportive at current pricing. "
            "Trend signals are " + trend.lower() + ", so this can work if standard protections remain in place."
        )
    if verdict == "WALK AWAY":
        return (
            "Price appears materially above inferred fair value and downside risk is elevated. "
            "Unless pricing changes significantly, expected risk-adjusted return is weak."
        )
    return (
        "This looks negotiable rather than automatic pass/fail. "
        "Price appears about " + str(int(round(over_pct))) + "% above inferred fair value, so disciplined terms matter."
    )


def _as_number(value):
    if value is None or value == "":
        return None
    try:
        if isinstance(value, str):
            value = value.replace(",", "").replace("$", "")
        return float(value)
    except (TypeError, ValueError):
        return None


def _fmt_money(value, with_decimals=False):
    if value is None:
        return "N/A"
    if with_decimals:
        return "${:,.2f}".format(float(value))
    return "${:,.0f}".format(float(value))


# ── Prompt builder for paid mode ─────────────────────────────────────────────

def _build_prompt(prop, tier):
    price = prop.get("price")
    price_str = "{:,.0f}".format(price) if price else "Unknown (not found in listing)"
    price_str = "$" + price_str if price else price_str
    sqft = prop.get("sqft")
    psf = "{:,.0f}".format(price / sqft) if price and sqft else "Unknown"
    psf = "$" + psf + "/sqft" if price and sqft else psf

    system_context = """You are Seided - an AI real estate advisor built exclusively for home buyers.
You have zero affiliation with any agent, broker, or seller. You always tell the buyer the unfiltered truth.
Your tone is direct, precise, and honest. You say the hard thing when needed.
You respond ONLY with a valid JSON object - no markdown, no prose outside the JSON."""

    zestimate = prop.get("zestimate")
    zestimate_str = ("$" + "{:,.0f}".format(zestimate)) if zestimate else "Not available"
    property_block = (
        "Property Details:\n"
        "- Address: " + str(prop.get("address", "Unknown")) + "\n"
        "- Listing Price: " + price_str + "\n"
        "- Price per Sq Ft: " + psf + "\n"
        "- Property Type: " + str(prop.get("property_type") or "Unknown") + "\n"
        "- Beds / Baths: " + str(prop.get("beds", "?")) + " bed / " + str(prop.get("baths", "?")) + " bath\n"
        "- Square Feet: " + str(prop.get("sqft") or "Unknown") + "\n"
        "- Year Built: " + str(prop.get("year_built") or "Unknown") + "\n"
        "- Days on Market: " + str(prop.get("days_on_market") or "Unknown") + "\n"
        "- HOA Monthly: $" + "{:,.0f}".format(prop.get("hoa_monthly") or 0) + "\n"
        "- Zestimate: " + zestimate_str + "\n"
        "- Description: " + str((prop.get("description") or "")[:1500])
    )

    if tier == "free":
        schema = """{
  "quick_price_check": {
    "price_per_sqft": "$XXX or null",
    "area_avg_psf": "$XXX estimated for this market",
    "price_vs_market": "e.g. Overpriced by ~6%",
    "neighborhood_trend": "Appreciating | Depreciating | Stable",
    "recent_comps_range": "$XXX,XXX - $XXX,XXX"
  },
  "rental_estimate": "$X,XXX-$X,XXX/mo"
}"""
        tier_instruction = (
            "Provide ONLY the free-tier fields: quick_price_check and rental_estimate. "
            "Use your knowledge of this market area. Be specific with numbers."
        )
    else:
        schema = """{
  "quick_price_check": {
    "price_per_sqft": "$XXX or null",
    "area_avg_psf": "$XXX estimated",
    "price_vs_market": "e.g. Overpriced by ~6% or Fairly priced",
    "neighborhood_trend": "Appreciating | Depreciating | Stable",
    "recent_comps_range": "$XXX,XXX - $XXX,XXX"
  },
  "rental_estimate": "$X,XXX-$X,XXX/mo",
  "verdict": "BUY" | "NEGOTIATE" | "WALK AWAY",
  "verdict_explanation": "2-3 sentences. Direct. Cite numbers.",
  "red_flags": [
    { "severity": "red" | "yellow" | "green", "text": "specific observation" }
  ],
  "negotiation_strategy": [
    "Step 1: ...",
    "Step 2: ..."
  ],
  "bottom_line": "One paragraph. The most important thing the buyer needs to know. Say the hard thing if needed."
}"""
        tier_instruction = (
            "Provide the full pro-tier analysis. "
            "Verdict must be exactly one of: BUY, NEGOTIATE, WALK AWAY. "
            "Red flags should include both risks (red/yellow) and genuine positives (green). "
            "Negotiation strategy should be specific and actionable, with real dollar figures. "
            "If critical data is missing, say so clearly in the relevant fields."
        )

    return (
        system_context
        + "\n\n"
        + property_block
        + "\n\n"
        + tier_instruction
        + "\n\nRespond with ONLY this JSON structure (fill all fields with real analysis):\n"
        + schema
    )


def _parse_response(raw):
    cleaned = re.sub(r"```(?:json)?\s*", "", raw).strip().rstrip("`").strip()
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not match:
        logger.error("No JSON found in Claude response: %s", raw[:300])
        return {"error": "Could not parse AI response", "_raw": raw[:500]}

    try:
        return json.loads(match.group())
    except json.JSONDecodeError as exc:
        logger.error("JSON decode error: %s | raw: %s", exc, raw[:300])
        return {"error": "AI response was not valid JSON", "_raw": raw[:500]}
