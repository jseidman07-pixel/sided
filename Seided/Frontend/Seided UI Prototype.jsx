import { useState } from "react";

const NAVY = "#1B3A6B";
const GOLD = "#C8A84B";
const LIGHT_BLUE = "#EAF2FB";
const GREEN = "#1E7D34";
const RED = "#C0392B";
const ORANGE = "#D35400";
const API_BASE = (typeof window !== "undefined" && window.SEIDED_API_BASE) || ((typeof window !== "undefined" && (window.location.protocol === "file:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) ? "http://127.0.0.1:63932" : (typeof window !== "undefined" ? window.location.origin : ""));

// ─── Sample Analysis Data ────────────────────────────────────────────────────
const SAMPLE_ANALYSIS = {
  address: "412 Magnolia Drive, Auburn, AL 36830",
  listingPrice: "$349,000",
  propertyType: "Single Family",
  bedBath: "3 bed / 2 bath  ·  1,820 sq ft",
  yearBuilt: "2007",
  daysOnMarket: "14 days",
  verdict: "NEGOTIATE",
  verdictColor: ORANGE,
  verdictExplanation: "This home is priced 6% above comparable sales in the zip code. It's a solid property but the seller has room to move — we recommend offering $329,000 with a home warranty request.",
  monthlyCosts: [
    { label: "Principal & Interest (6.8%, 30yr)", amount: "$1,834" },
    { label: "Property Taxes (est.)", amount: "$292" },
    { label: "Homeowner's Insurance (est.)", amount: "$118" },
    { label: "HOA Fees", amount: "$0" },
    { label: "PMI (5% down)", amount: "$146" },
  ],
  totalMonthly: "$2,390 / mo",
  rentalComp: "$1,900–$2,100 / mo",
  pricePerSqFt: "$192",
  areaAvgPsf: "$181",
  priceVsMarket: "Overpriced by ~6%",
  neighborhoodTrend: "Appreciating ↑",
  recentComps: "$318,000 – $337,000",
  flags: [
    { icon: "🔴", text: "Listed 6% above the highest comp in this zip in the last 90 days.", color: RED },
    { icon: "🟡", text: "Original roof from 2007 — budget $8,000–$12,000 for replacement in next 3–5 years.", color: ORANGE },
    { icon: "🟡", text: "Located in a flood zone AE — verify flood insurance cost ($900–$1,400/yr).", color: ORANGE },
    { icon: "🟢", text: "New HVAC system installed 2023. Water heater replaced 2021.", color: GREEN },
    { icon: "🟢", text: "Strong school ratings (Auburn City Schools, 8/10). Strong resale factor.", color: GREEN },
  ],
  negotiationStrategy: [
    "Open at $329,000 (5.7% below ask) — justified by comp data.",
    "Request seller pay $5,000 in closing costs.",
    "Ask for a home warranty ($600–$800 value) given roof age.",
    "Include an inspection contingency — leverage roof and potential flood zone findings.",
    "If seller counters above $340,000, walk. The numbers stop working.",
  ],
  bottomLine: "This is a livable home in a good neighborhood, but the price doesn't reflect the market. Come in at $329,000 with a home warranty ask. If they meet you there, it's a fair deal. Don't pay ask.",
};

function trackEvent(event, properties = {}) {
  fetch(`${API_BASE}/api/track`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, properties }),
  }).catch(() => undefined);
}

function verdictToColor(verdict) {
  const normalized = String(verdict || "").toUpperCase();
  if (normalized === "BUY") return GREEN;
  if (normalized === "WALK AWAY" || normalized === "PASS") return RED;
  return ORANGE;
}

function severityToColor(severity) {
  const normalized = String(severity || "").toLowerCase();
  if (normalized === "red") return RED;
  if (normalized === "green") return GREEN;
  return ORANGE;
}

function severityToIcon(severity) {
  const normalized = String(severity || "").toLowerCase();
  if (normalized === "red") return "🔴";
  if (normalized === "green") return "🟢";
  return "🟡";
}

function toAmount(amount, fallback = "N/A") {
  if (amount === undefined || amount === null) return fallback;
  return String(amount);
}

function mapApiAnalysisToUi(response) {
  const property = response?.property || {};
  const quick = response?.quick_price_check || {};
  const monthly = response?.monthly_costs || {};
  const full = response?.full_analysis || {};

  const beds = property.beds ?? "?";
  const baths = property.baths ?? "?";
  const sqft = property.sqft ? Number(property.sqft).toLocaleString() : "N/A";
  const dom = property.days_on_market != null ? `${property.days_on_market} days` : "N/A";

  const monthlyCosts = Array.isArray(monthly.breakdown)
    ? monthly.breakdown.map((row) => ({
        label: row.label,
        amount: row.amount_formatted || `$${row.amount ?? 0}`,
      }))
    : [];

  const flags = Array.isArray(full.red_flags)
    ? full.red_flags.map((flag) => ({
        icon: severityToIcon(flag?.severity),
        text: flag?.text || "Flag unavailable",
        color: severityToColor(flag?.severity),
      }))
    : [];

  return {
    address: property.address || "Address unavailable",
    listingPrice: property.listing_price_formatted || "Price unavailable",
    propertyType: property.property_type || "Residential",
    bedBath: `${beds} bed / ${baths} bath  ·  ${sqft} sq ft`,
    yearBuilt: property.year_built || "N/A",
    daysOnMarket: dom,
    verdict: full.verdict || "NEGOTIATE",
    verdictColor: verdictToColor(full.verdict),
    verdictExplanation: full.verdict_explanation || "Upgrade to Pro to see full recommendation details.",
    monthlyCosts: monthlyCosts,
    totalMonthly: monthly.total_monthly_formatted || "N/A",
    rentalComp: response?.rental_estimate || "N/A",
    pricePerSqFt: quick.price_per_sqft || "N/A",
    areaAvgPsf: quick.area_avg_psf || "N/A",
    priceVsMarket: quick.price_vs_market || "N/A",
    neighborhoodTrend: quick.neighborhood_trend || "N/A",
    recentComps: quick.recent_comps_range || "N/A",
    flags: flags,
    negotiationStrategy: full.negotiation_strategy || [],
    bottomLine: full.bottom_line || "Run Pro to generate a full recommendation.",
  };
}

// ─── Components ──────────────────────────────────────────────────────────────

function VerdictBadge({ verdict, color, explanation }) {
  return (
    <div style={{ borderRadius: 12, overflow: "hidden", boxShadow: "0 4px 20px rgba(0,0,0,0.12)" }}>
      <div style={{ backgroundColor: color, padding: "20px 28px", textAlign: "center" }}>
        <div style={{ color: "#fff", fontSize: 28, fontWeight: 800, letterSpacing: 2, marginBottom: 4 }}>
          {verdict === "GOOD DEAL" ? "✅" : verdict === "PASS" ? "🚫" : "⚡"} VERDICT: {verdict}
        </div>
      </div>
      <div style={{ backgroundColor: "#f8f9fa", padding: "16px 28px", borderLeft: `5px solid ${color}` }}>
        <p style={{ margin: 0, color: "#333", fontSize: 15, lineHeight: 1.6, fontStyle: "italic" }}>{explanation}</p>
      </div>
    </div>
  );
}

function SectionHeader({ title }) {
  return (
    <div style={{
      borderBottom: `3px solid ${NAVY}`,
      paddingBottom: 6,
      marginBottom: 16,
      marginTop: 32,
    }}>
      <span style={{ fontSize: 13, fontWeight: 800, color: NAVY, letterSpacing: 1.5, textTransform: "uppercase" }}>
        {title}
      </span>
    </div>
  );
}

function CostRow({ label, amount, isTotal }) {
  return (
    <div style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      padding: "10px 14px",
      backgroundColor: isTotal ? NAVY : (label.includes("Total") ? "#f0f4f8" : "#fff"),
      borderBottom: "1px solid #e8ecf0",
    }}>
      <span style={{ fontSize: 14, color: isTotal ? "#fff" : "#333", fontWeight: isTotal ? 700 : 400 }}>{label}</span>
      <span style={{ fontSize: 14, color: isTotal ? GOLD : "#333", fontWeight: isTotal ? 700 : 600 }}>{amount}</span>
    </div>
  );
}

function LockOverlay({ onUpgrade, isCheckingOut }) {
  return (
    <div style={{
      position: "relative",
      borderRadius: 12,
      overflow: "hidden",
    }}>
      {/* Blurred preview content */}
      <div style={{ filter: "blur(5px)", pointerEvents: "none", userSelect: "none", opacity: 0.6 }}>
        <div style={{ padding: "16px 20px", backgroundColor: "#f8f9fa", borderRadius: 12 }}>
          <div style={{ height: 14, backgroundColor: "#ddd", borderRadius: 4, marginBottom: 10, width: "80%" }} />
          <div style={{ height: 14, backgroundColor: "#ddd", borderRadius: 4, marginBottom: 10, width: "60%" }} />
          <div style={{ height: 14, backgroundColor: "#ddd", borderRadius: 4, marginBottom: 10, width: "70%" }} />
          <div style={{ height: 14, backgroundColor: "#ddd", borderRadius: 4, marginBottom: 10, width: "50%" }} />
          <div style={{ height: 14, backgroundColor: "#ddd", borderRadius: 4, marginBottom: 10, width: "75%" }} />
        </div>
      </div>
      {/* Overlay CTA */}
      <div style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(27,58,107,0.85)",
        borderRadius: 12,
        padding: 24,
        textAlign: "center",
      }}>
        <div style={{ fontSize: 28, marginBottom: 8 }}>🔒</div>
        <div style={{ color: "#fff", fontSize: 17, fontWeight: 700, marginBottom: 6 }}>Full Analysis Unlocked with Seided Pro</div>
        <div style={{ color: "#c8d8ea", fontSize: 13, marginBottom: 20, maxWidth: 280, lineHeight: 1.5 }}>
          Red flags, negotiation strategy, price fairness, rental potential + a plain-English verdict
        </div>
        <button
          onClick={onUpgrade}
          disabled={isCheckingOut}
          style={{
            backgroundColor: GOLD,
            color: "#fff",
            border: "none",
            borderRadius: 8,
            padding: "12px 28px",
            fontSize: 15,
            fontWeight: 700,
            cursor: isCheckingOut ? "wait" : "pointer",
            opacity: isCheckingOut ? 0.85 : 1,
            letterSpacing: 0.5,
          }}>
          {isCheckingOut ? "Opening Checkout..." : "Unlock Full Report — $29"}
        </button>
        <div style={{ color: "#aab8c8", fontSize: 11, marginTop: 10 }}>One-time purchase. No subscription required.</div>
      </div>
    </div>
  );
}

function LoadingAnimation() {
  const steps = [
    { done: true,  label: "Pulling listing data from Zillow" },
    { done: true,  label: "Fetching comparable sales (last 90 days)" },
    { done: true,  label: "Calculating true monthly cost" },
    { done: false, label: "Analyzing price fairness vs. market" },
    { done: false, label: "Running red flag scan" },
    { done: false, label: "Generating buyer recommendation" },
  ];
  return (
    <div style={{ padding: "40px 32px", textAlign: "center" }}>
      <div style={{ fontSize: 40, marginBottom: 16 }}>🏠</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: NAVY, marginBottom: 6 }}>Analyzing this property...</div>
      <div style={{ fontSize: 13, color: "#777", marginBottom: 32 }}>Seided is on your side. No agent. No conflict.</div>
      <div style={{ textAlign: "left", maxWidth: 340, margin: "0 auto" }}>
        {steps.map((step, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <div style={{
              width: 22, height: 22, borderRadius: "50%", flexShrink: 0,
              backgroundColor: step.done ? GREEN : "#e8ecf0",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 12, color: "#fff", fontWeight: 700,
              border: step.done ? "none" : `2px solid ${GOLD}`,
            }}>
              {step.done ? "✓" : ""}
            </div>
            <span style={{ fontSize: 13, color: step.done ? "#333" : "#aaa", fontWeight: step.done ? 500 : 400 }}>
              {step.label}
            </span>
            {!step.done && i === 3 && (
              <span style={{ fontSize: 11, color: GOLD, fontWeight: 600 }}>analyzing...</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ResultsView({ data, isPro, onUpgrade, isCheckingOut }) {
  return (
    <div>
      {/* Property Header */}
      <div style={{
        backgroundColor: LIGHT_BLUE,
        borderRadius: 12,
        padding: "18px 22px",
        marginBottom: 24,
        borderLeft: `5px solid ${NAVY}`,
      }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: NAVY, marginBottom: 4 }}>{data.address}</div>
        <div style={{ fontSize: 13, color: "#555" }}>
          {data.listingPrice} · {data.bedBath} · {data.propertyType} · Built {data.yearBuilt} · {data.daysOnMarket}
        </div>
      </div>

      {/* FREE TIER: Monthly Cost Breakdown */}
      <SectionHeader title="What It Actually Costs Per Month" />
      <div style={{ fontSize: 12, color: "#777", marginBottom: 12, fontStyle: "italic" }}>
        Estimated: 5% down, 30-year fixed at 6.8% interest rate
      </div>
      <div style={{ borderRadius: 10, overflow: "hidden", border: "1px solid #e0e7ef" }}>
        {(data.monthlyCosts || []).map((row, i) => (
          <CostRow key={i} label={row.label} amount={row.amount} />
        ))}
        <CostRow label="TOTAL ESTIMATED MONTHLY COST" amount={data.totalMonthly} isTotal />
      </div>
      <div style={{ fontSize: 13, color: "#555", marginTop: 10, fontStyle: "italic" }}>
        For comparison: Renting a similar home in this area runs approximately {data.rentalComp}.
      </div>

      {/* FREE TIER: Quick Price Check */}
      <SectionHeader title="Quick Price Check" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 8 }}>
        {[
          { label: "Listed Price / Sq Ft", value: data.pricePerSqFt },
          { label: "Area Average / Sq Ft", value: data.areaAvgPsf },
          { label: "Price vs. Market", value: data.priceVsMarket, color: ORANGE },
          { label: "Neighborhood Trend", value: data.neighborhoodTrend, color: GREEN },
        ].map((item, i) => (
          <div key={i} style={{
            backgroundColor: "#f8f9fa", borderRadius: 8, padding: "12px 14px",
            border: "1px solid #e8ecf0"
          }}>
            <div style={{ fontSize: 11, color: "#888", marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>{item.label}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: item.color || NAVY }}>{item.value}</div>
          </div>
        ))}
      </div>

      {/* PAID TIER GATED CONTENT */}
      <div style={{ marginTop: 32 }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 10,
          backgroundColor: isPro ? GREEN : NAVY,
          color: "#fff", borderRadius: "10px 10px 0 0",
          padding: "10px 18px",
        }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>
            {isPro ? "✅ Full Analysis Unlocked" : "🔒 Full Analysis — Seided Pro"}
          </span>
          {!isPro && (
            <span style={{
              marginLeft: "auto", backgroundColor: GOLD, color: "#fff",
              borderRadius: 20, padding: "3px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer"
            }} onClick={onUpgrade}>Unlock $29</span>
          )}
        </div>
        <div style={{ border: "1px solid #e0e7ef", borderTop: "none", borderRadius: "0 0 10px 10px", padding: 16 }}>
          {isPro ? (
            <div>
              {/* Verdict */}
              <SectionHeader title="The Verdict" />
              <VerdictBadge verdict={data.verdict} color={data.verdictColor} explanation={data.verdictExplanation} />

              {/* Red Flags */}
              <SectionHeader title="Red Flags & Things to Watch" />
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(data.flags || []).map((flag, i) => (
                  <div key={i} style={{
                    display: "flex", gap: 10, alignItems: "flex-start",
                    padding: "10px 12px", backgroundColor: "#fafafa",
                    borderRadius: 8, borderLeft: `3px solid ${flag.color}`
                  }}>
                    <span style={{ fontSize: 16, flexShrink: 0 }}>{flag.icon}</span>
                    <span style={{ fontSize: 13, color: "#333", lineHeight: 1.5 }}>{flag.text}</span>
                  </div>
                ))}
              </div>

              {/* Negotiation Strategy */}
              <SectionHeader title="Negotiation Strategy" />
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(data.negotiationStrategy || []).map((tip, i) => (
                  <div key={i} style={{
                    display: "flex", gap: 10, alignItems: "flex-start",
                    padding: "10px 12px", backgroundColor: LIGHT_BLUE,
                    borderRadius: 8,
                  }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: NAVY, minWidth: 22 }}>{i + 1}.</span>
                    <span style={{ fontSize: 13, color: "#333", lineHeight: 1.5 }}>{tip}</span>
                  </div>
                ))}
              </div>

              {/* Bottom Line */}
              <SectionHeader title="Bottom Line" />
              <div style={{
                borderLeft: `5px solid ${GOLD}`, padding: "16px 20px",
                backgroundColor: "#fffbf0", borderRadius: "0 8px 8px 0"
              }}>
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: "#333", fontStyle: "italic" }}>
                  {data.bottomLine}
                </p>
              </div>
            </div>
          ) : (
            <LockOverlay onUpgrade={onUpgrade} isCheckingOut={isCheckingOut} />
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main App ────────────────────────────────────────────────────────────────
export default function SeidedApp() {
  const [inputValue, setInputValue] = useState("");
  const [phase, setPhase] = useState("input"); // input | loading | results
  const [selectedTier, setSelectedTier] = useState("free");
  const [isPro, setIsPro] = useState(false);
  const [analysisData, setAnalysisData] = useState(SAMPLE_ANALYSIS);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);

  const handleAnalyze = async () => {
    const cleanedInput = inputValue.trim();
    if (!cleanedInput || isSubmitting) return;

    setStatusMessage("");
    setIsSubmitting(true);
    setPhase("loading");
    setIsPro(false);
    trackEvent("react_analysis_clicked", {
      tier: selectedTier,
      input_type: cleanedInput.includes("zillow.com") ? "zillow_url" : "address",
    });

    const minimumLoadingDelay = new Promise((resolve) => setTimeout(resolve, 950));
    try {
      const responsePromise = fetch(`${API_BASE}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: cleanedInput, tier: selectedTier }),
      }).then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.error) {
          throw new Error(data.error || `Request failed (${response.status})`);
        }
        return data;
      });

      const [data] = await Promise.all([responsePromise, minimumLoadingDelay]);
      const uiData = mapApiAnalysisToUi(data);
      setAnalysisData(uiData);
      setIsPro(selectedTier === "pro" && Boolean(data.full_analysis));
      setPhase("results");
      setStatusMessage("Live analysis completed.");
      localStorage.setItem(
        "seided_last_analysis",
        JSON.stringify({
          input: cleanedInput,
          tier: selectedTier,
          response: data,
          saved_at: new Date().toISOString(),
        })
      );
      trackEvent("react_analysis_completed", {
        tier: selectedTier,
        verdict: data.full_analysis && data.full_analysis.verdict,
      });
    } catch (error) {
      setPhase("input");
      setStatusMessage(String(error.message || "Analysis failed."));
      trackEvent("react_analysis_failed", {
        tier: selectedTier,
        reason: String(error.message || "unknown_error"),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpgrade = async () => {
    if (isCheckingOut) return;

    const propertyInput = inputValue.trim() || analysisData.address || "unknown_property";
    setIsCheckingOut(true);
    setStatusMessage("Creating checkout session...");
    trackEvent("react_checkout_clicked", { source: "prototype_overlay" });

    try {
      const response = await fetch(`${API_BASE}/api/payments/create-checkout-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_input: propertyInput,
          tier: "pro",
          success_url: window.location.href,
          cancel_url: window.location.href,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error) {
        if (data.code === "stripe_not_configured") {
          setIsPro(true);
          setStatusMessage("Stripe is not configured yet. Showing unlocked preview for now.");
          return;
        }
        throw new Error(data.error || `Checkout failed (${response.status})`);
      }
      if (!data.checkout_url) {
        throw new Error("Stripe did not return a checkout URL.");
      }
      window.location.href = data.checkout_url;
    } catch (error) {
      setStatusMessage(String(error.message || "Checkout failed."));
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleReset = () => {
    setInputValue("");
    setPhase("input");
    setIsPro(false);
    setStatusMessage("");
    setSelectedTier("free");
    setAnalysisData(SAMPLE_ANALYSIS);
  };

  return (
    <div style={{
      fontFamily: "'Helvetica Neue', Arial, sans-serif",
      minHeight: "100vh",
      backgroundColor: "#f0f4f8",
    }}>
      {/* ── Header ── */}
      <div style={{
        backgroundColor: NAVY,
        padding: "0 24px",
        boxShadow: "0 2px 12px rgba(0,0,0,0.2)",
      }}>
        <div style={{
          maxWidth: 760, margin: "0 auto", height: 64,
          display: "flex", alignItems: "center", justifyContent: "space-between"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 34, height: 34, borderRadius: 8,
              backgroundColor: GOLD,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 18
            }}>🏠</div>
            <div>
              <div style={{ color: "#fff", fontSize: 20, fontWeight: 800, letterSpacing: 0.5 }}>Seided</div>
              <div style={{ color: "#8fa8c8", fontSize: 10, letterSpacing: 1, textTransform: "uppercase", marginTop: -2 }}>
                100% Buyer-JennaSide AI
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {phase !== "input" && (
              <button onClick={handleReset} style={{
                backgroundColor: "transparent", border: "1px solid #8fa8c8",
                color: "#8fa8c8", borderRadius: 6, padding: "6px 14px",
                fontSize: 12, cursor: "pointer"
              }}>
                ← New Analysis
              </button>
            )}
            <button style={{
              backgroundColor: GOLD, border: "none",
              color: "#fff", borderRadius: 6, padding: "6px 16px",
              fontSize: 12, fontWeight: 700, cursor: "pointer"
            }}>
              Sign In
            </button>
          </div>
        </div>
      </div>

      {/* ── Main ── */}
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px 60px" }}>

        {phase === "input" && (
          <div>
            {/* Hero */}
            <div style={{ textAlign: "center", marginBottom: 40 }}>
              <div style={{
                display: "inline-block", backgroundColor: LIGHT_BLUE,
                color: NAVY, fontSize: 12, fontWeight: 700, letterSpacing: 1,
                textTransform: "uppercase", padding: "5px 14px", borderRadius: 20, marginBottom: 16
              }}>
                No agent. No conflict. Just the truth.
              </div>
              <h1 style={{ fontSize: 36, fontWeight: 900, color: NAVY, margin: "0 0 12px", lineHeight: 1.2 }}>
                Should you buy<br />this home?
              </h1>
              <p style={{ fontSize: 16, color: "#555", maxWidth: 420, margin: "0 auto", lineHeight: 1.6 }}>
                Paste any Zillow link or address. Seided tells you if the price is fair, what it'll really cost, and whether to buy, negotiate, or walk.
              </p>
            </div>

            {/* Input Card */}
            <div style={{
              backgroundColor: "#fff", borderRadius: 16,
              padding: 28, boxShadow: "0 4px 24px rgba(27,58,107,0.10)",
              marginBottom: 32,
            }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: NAVY, display: "block", marginBottom: 8 }}>
                Zillow Link or Property Address
              </label>
              <div style={{ display: "flex", gap: 10 }}>
                <input
                  value={inputValue}
                  onChange={e => setInputValue(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleAnalyze()}
                  placeholder="e.g. zillow.com/homedetails/... or 412 Magnolia Dr, Auburn AL"
                  style={{
                    flex: 1, padding: "13px 16px", fontSize: 14,
                    border: "2px solid #dde4ee", borderRadius: 10,
                    outline: "none", color: "#333",
                    fontFamily: "inherit",
                    transition: "border-color 0.2s",
                  }}
                  onFocus={e => e.target.style.borderColor = NAVY}
                  onBlur={e => e.target.style.borderColor = "#dde4ee"}
                />
                <select
                  value={selectedTier}
                  onChange={e => setSelectedTier(e.target.value)}
                  style={{
                    minWidth: 170,
                    padding: "13px 12px",
                    fontSize: 13,
                    border: "2px solid #dde4ee",
                    borderRadius: 10,
                    outline: "none",
                    color: "#333",
                    fontFamily: "inherit",
                    backgroundColor: "#fff",
                  }}
                >
                  <option value="free">Free Tier</option>
                  <option value="pro">Pro Tier ($29)</option>
                </select>
                <button
                  onClick={handleAnalyze}
                  disabled={isSubmitting}
                  style={{
                    backgroundColor: NAVY, color: "#fff",
                    border: "none", borderRadius: 10,
                    padding: "13px 22px", fontSize: 14, fontWeight: 700,
                    cursor: isSubmitting ? "wait" : "pointer", whiteSpace: "nowrap",
                    opacity: isSubmitting ? 0.85 : 1,
                    transition: "background-color 0.2s",
                  }}
                  onMouseEnter={e => { if (!isSubmitting) e.target.style.backgroundColor = "#142d57"; }}
                  onMouseLeave={e => { e.target.style.backgroundColor = NAVY; }}
                >
                  {isSubmitting ? "Analyzing..." : "Analyze →"}
                </button>
              </div>
              {statusMessage && (
                <div style={{
                  marginTop: 12,
                  fontSize: 12,
                  color: statusMessage.toLowerCase().includes("failed") || statusMessage.toLowerCase().includes("error")
                    ? RED
                    : NAVY,
                }}>
                  {statusMessage}
                </div>
              )}

              {/* Free vs Pro */}
              <div style={{ display: "flex", gap: 16, marginTop: 20 }}>
                {[
                  { tier: "Free", color: "#e8f5ee", border: GREEN, icon: "✅", items: ["Monthly cost breakdown", "Quick price check vs. market"] },
                  { tier: "Full Report — $29", color: "#fff8ec", border: GOLD, icon: "⚡", items: ["Buy / Negotiate / Walk verdict", "Red flags & risk scan", "Negotiation strategy", "Rental potential analysis"] },
                ].map((t, i) => (
                  <div key={i} style={{
                    flex: 1, backgroundColor: t.color,
                    border: `1px solid ${t.border}`, borderRadius: 10,
                    padding: "12px 14px"
                  }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#333", marginBottom: 8 }}>
                      {t.icon} {t.tier}
                    </div>
                    {t.items.map((item, j) => (
                      <div key={j} style={{ fontSize: 12, color: "#555", marginBottom: 4, paddingLeft: 4 }}>
                        · {item}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Trust Bar */}
            <div style={{
              display: "flex", justifyContent: "center", gap: 32,
              flexWrap: "wrap"
            }}>
              {[
                { icon: "🤝", text: "Zero agent relationships" },
                { icon: "📊", text: "Real comp data" },
                { icon: "🔒", text: "Your info stays private" },
              ].map((item, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, color: "#777", fontSize: 13 }}>
                  <span>{item.icon}</span>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {phase === "loading" && (
          <div style={{
            backgroundColor: "#fff", borderRadius: 16,
            boxShadow: "0 4px 24px rgba(27,58,107,0.10)",
          }}>
            <LoadingAnimation />
          </div>
        )}

        {phase === "results" && (
          <div>
            <div style={{
              backgroundColor: "#fff", borderRadius: 16, padding: 28,
              boxShadow: "0 4px 24px rgba(27,58,107,0.10)",
            }}>
              <ResultsView data={analysisData} isPro={isPro} onUpgrade={handleUpgrade} isCheckingOut={isCheckingOut} />
            </div>

            {isPro && (
              <div style={{
                marginTop: 20, backgroundColor: LIGHT_BLUE,
                borderRadius: 12, padding: "14px 20px",
                display: "flex", alignItems: "center", gap: 12,
                border: `1px solid #c2d8f0`
              }}>
                <span style={{ fontSize: 20 }}>📩</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: NAVY }}>Want this as a PDF?</div>
                  <div style={{ fontSize: 12, color: "#555" }}>We'll email you a formatted Deal Breakdown report you can share with your lender or agent.</div>
                </div>
                <button style={{
                  marginLeft: "auto", backgroundColor: NAVY, color: "#fff",
                  border: "none", borderRadius: 8, padding: "8px 16px",
                  fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap"
                }}>
                  Send Report
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Footer ── */}
      <div style={{
        borderTop: "1px solid #dde4ee", padding: "20px 24px",
        textAlign: "center", color: "#aaa", fontSize: 12,
        backgroundColor: "#fff"
      }}>
        Seided is for informational purposes only and does not constitute financial or legal advice. · seided.ai · © 2026
      </div>
    </div>
  );
}
