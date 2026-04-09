"""
Monthly cost calculator for a home purchase.

Formulas:
  P&I  — standard amortization formula
  Taxes — estimated at 1.1% annually (US average) unless overridden
  Insurance — estimated at 0.5% annually
  PMI   — estimated at 0.6% of loan amount annually when down < 20%
"""


def calculate_monthly_costs(
    price: float,
    down_payment_pct: float = 0.05,
    interest_rate: float = 0.068,
    loan_term_years: int = 30,
    tax_rate=None,
    hoa_monthly: float = 0,
) -> dict:
    down_payment = price * down_payment_pct
    loan_amount = price - down_payment

    # Principal & Interest
    monthly_rate = interest_rate / 12
    n = loan_term_years * 12
    if monthly_rate > 0:
        monthly_pi = loan_amount * (monthly_rate * (1 + monthly_rate) ** n) / (
            (1 + monthly_rate) ** n - 1
        )
    else:
        monthly_pi = loan_amount / n

    # Property taxes (default 1.1% annually — US average)
    effective_tax_rate = tax_rate if tax_rate is not None else 0.011
    monthly_taxes = (price * effective_tax_rate) / 12

    # Homeowner's insurance (~0.5% annually)
    monthly_insurance = (price * 0.005) / 12

    # PMI (~0.6% of loan annually when down < 20%)
    monthly_pmi = 0.0
    if down_payment_pct < 0.20:
        monthly_pmi = (loan_amount * 0.006) / 12

    hoa = hoa_monthly or 0.0
    total = monthly_pi + monthly_taxes + monthly_insurance + monthly_pmi + hoa

    breakdown = [
        {
            "label": f"Principal & Interest ({interest_rate * 100:.1f}%, {loan_term_years}yr)",
            "amount": round(monthly_pi),
            "amount_formatted": f"${monthly_pi:,.0f}",
        },
        {
            "label": "Property Taxes (est.)",
            "amount": round(monthly_taxes),
            "amount_formatted": f"${monthly_taxes:,.0f}",
        },
        {
            "label": "Homeowner's Insurance (est.)",
            "amount": round(monthly_insurance),
            "amount_formatted": f"${monthly_insurance:,.0f}",
        },
        {
            "label": "HOA Fees",
            "amount": round(hoa),
            "amount_formatted": f"${hoa:,.0f}",
        },
    ]
    if down_payment_pct < 0.20:
        breakdown.append(
            {
                "label": f"PMI ({down_payment_pct * 100:.0f}% down)",
                "amount": round(monthly_pmi),
                "amount_formatted": f"${monthly_pmi:,.0f}",
            }
        )

    return {
        "inputs": {
            "price": price,
            "down_payment_pct": down_payment_pct,
            "down_payment_dollars": round(down_payment),
            "loan_amount": round(loan_amount),
            "interest_rate": interest_rate,
            "loan_term_years": loan_term_years,
            "tax_rate_used": effective_tax_rate,
        },
        "breakdown": breakdown,
        "total_monthly": round(total),
        "total_monthly_formatted": f"${total:,.0f}/mo",
        "note": f"Estimated with {down_payment_pct * 100:.0f}% down at {interest_rate * 100:.1f}% interest",
    }
