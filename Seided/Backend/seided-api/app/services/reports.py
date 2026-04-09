from copy import deepcopy


SAMPLE_REPORT = {
    "report_id": "sample-auburn-412-magnolia",
    "generated_at": "2026-04-08T22:00:00Z",
    "property": {
        "address": "412 Magnolia Drive, Auburn, AL 36830",
        "listing_price": 349000,
        "listing_price_formatted": "$349,000",
        "property_type": "Single Family",
        "beds": 3,
        "baths": 2,
        "sqft": 1820,
        "year_built": 2007,
        "days_on_market": 14,
    },
    "monthly_costs": {
        "total_monthly_formatted": "$2,390/mo",
        "breakdown": [
            {"label": "Principal & Interest (6.8%, 30yr)", "amount_formatted": "$1,834"},
            {"label": "Property Taxes (est.)", "amount_formatted": "$292"},
            {"label": "Homeowner's Insurance (est.)", "amount_formatted": "$118"},
            {"label": "HOA Fees", "amount_formatted": "$0"},
            {"label": "PMI (5% down)", "amount_formatted": "$146"},
        ],
    },
    "quick_price_check": {
        "price_per_sqft": "$192",
        "area_avg_psf": "$181",
        "price_vs_market": "Overpriced by ~6%",
        "neighborhood_trend": "Appreciating",
        "recent_comps_range": "$318,000-$337,000",
    },
    "full_analysis": {
        "verdict": "NEGOTIATE",
        "verdict_explanation": (
            "The home is solid but listed above close comparable sales. "
            "A disciplined offer can capture upside without overpaying."
        ),
        "red_flags": [
            {"severity": "red", "text": "Listed above the top of recent comp range."},
            {"severity": "yellow", "text": "Original 2007 roof could need replacement in 3-5 years."},
            {"severity": "yellow", "text": "Flood-zone risk should be checked before final numbers."},
            {"severity": "green", "text": "HVAC updated in 2023."},
        ],
        "negotiation_strategy": [
            "Open at $329,000 and anchor to comparable sales.",
            "Ask seller for $5,000 closing-cost credit.",
            "Request a home warranty tied to roof age.",
            "If counter exceeds $340,000, walk away.",
        ],
        "bottom_line": (
            "Worth pursuing only with a negotiated price and protections. "
            "Do not pay full ask without concessions."
        ),
    },
}


def get_sample_report():
    return deepcopy(SAMPLE_REPORT)
