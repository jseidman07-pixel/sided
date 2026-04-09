def validate_analyze_input(body: dict):
    """Returns an error string or None if valid."""
    if not body.get("input"):
        return "Missing required field: 'input' (property address or Zillow URL)"

    tier = body.get("tier", "free")
    if tier not in ("free", "pro"):
        return "Field 'tier' must be 'free' or 'pro'"

    down_pct = body.get("down_payment_pct")
    if down_pct is not None:
        try:
            v = float(down_pct)
            if not (0.0 < v < 1.0):
                return "Field 'down_payment_pct' must be between 0 and 1 (e.g. 0.05 for 5%)"
        except (TypeError, ValueError):
            return "Field 'down_payment_pct' must be a number"

    interest_rate = body.get("interest_rate")
    if interest_rate is not None:
        try:
            v = float(interest_rate)
            if not (0.0 < v < 1.0):
                return "Field 'interest_rate' must be between 0 and 1 (e.g. 0.068 for 6.8%)"
        except (TypeError, ValueError):
            return "Field 'interest_rate' must be a number"

    return None
