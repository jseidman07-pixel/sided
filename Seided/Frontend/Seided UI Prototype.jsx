import { useEffect, useMemo, useState } from "react";

const API_BASE =
  (typeof window !== "undefined" && window.SEIDED_API_BASE) ||
  (typeof window !== "undefined" &&
  (window.location.protocol === "file:" ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1")
    ? "http://127.0.0.1:63932"
    : typeof window !== "undefined"
      ? window.location.origin
      : "");

const verdictStyles = {
  BUY: "bg-emerald-50 border-emerald-400 text-emerald-900",
  NEGOTIATE: "bg-amber-50 border-amber-400 text-amber-900",
  WALK: "bg-rose-50 border-rose-400 text-rose-900",
  INSUFFICIENT_DATA: "bg-slate-100 border-slate-300 text-slate-800",
};

const SAMPLE_ANALYSIS = {
  address: "412 Magnolia Drive, Auburn, AL 36830",
  listingPrice: "$349,000",
  propertyType: "Single Family",
  bedBath: "3 bed / 2 bath · 1,820 sq ft",
  yearBuilt: "2007",
  daysOnMarket: "14 days",
  verdict: "NEGOTIATE",
  verdictExplanation:
    "This home is potentially workable only with disciplined terms. Comparable sales suggest the seller has room to move, but the price still needs support from stronger concessions.",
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
    {
      title: "Price above comps",
      text: "Listed 6% above the highest recent comp in this micro-market.",
      severity: "red",
      icon: "alert",
    },
    {
      title: "Roof replacement window",
      text: "Original roof from 2007 suggests near-term capex pressure in the next 3–5 years.",
      severity: "yellow",
      icon: "wrench",
    },
    {
      title: "Flood insurance check",
      text: "Flood zone AE means insurance cost should be verified before you underwrite monthly payment confidence.",
      severity: "yellow",
      icon: "flood",
    },
    {
      title: "HVAC updated",
      text: "HVAC installed in 2023 lowers near-term system replacement risk.",
      severity: "green",
      icon: "check",
    },
  ],
  negotiationStrategy: [
    "Anchor the opening offer below ask using comp-supported pricing, not emotion.",
    "Request closing-cost credits tied directly to the capex and flood-risk items.",
    "Use timing leverage if the seller has already stretched beyond local comp support.",
    "Keep inspection and financing contingencies intact through final pricing.",
    "If seller terms move beyond your cap, walk quickly and preserve optionality.",
  ],
  bottomLine:
    "This home could work, but only if the price and concessions tighten around the risk profile. If the seller stays stubborn, your downside grows faster than your upside.",
};

function MotionStyles() {
  return (
    <style>{`
      @keyframes seided-fade-up {
        from { opacity: 0; transform: translateY(18px); }
        to { opacity: 1; transform: translateY(0); }
      }
      @keyframes seided-pulse-glow {
        0%, 100% { box-shadow: 0 0 0 rgba(200,168,75,0); }
        50% { box-shadow: 0 0 0 10px rgba(200,168,75,0.12); }
      }
      @keyframes seided-shimmer {
        0% { transform: translateX(-100%); }
        100% { transform: translateX(100%); }
      }
      @keyframes seided-check-in {
        0% { opacity: 0; transform: scale(.85); }
        100% { opacity: 1; transform: scale(1); }
      }
      .animate-seided-fade-up {
        animation: seided-fade-up .45s cubic-bezier(.22,1,.36,1);
      }
      .animate-seided-glow {
        animation: seided-pulse-glow 1.8s ease-in-out infinite;
      }
      .animate-seided-check {
        animation: seided-check-in .25s ease-out;
      }
      .seided-shimmer {
        position: relative;
        overflow: hidden;
      }
      .seided-shimmer::after {
        content: "";
        position: absolute;
        inset: 0;
        transform: translateX(-100%);
        background: linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent);
        animation: seided-shimmer 1.35s infinite;
      }
    `}</style>
  );
}

function trackEvent(event, properties = {}) {
  fetch(`${API_BASE}/api/track`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, properties }),
  }).catch(() => undefined);
}

function normalizeVerdict(rawVerdict) {
  const normalized = String(rawVerdict || "").toUpperCase().replace(/\s+/g, "_");
  if (normalized.includes("BUY")) return "BUY";
  if (normalized.includes("WALK")) return "WALK";
  if (normalized.includes("INSUFFICIENT")) return "INSUFFICIENT_DATA";
  return "NEGOTIATE";
}

function severityToIcon(severity) {
  const normalized = String(severity || "").toLowerCase();
  if (normalized === "red") return "alert";
  if (normalized === "green") return "check";
  return "shield";
}

function toText(value, fallback = "N/A") {
  return value === undefined || value === null || value === "" ? fallback : String(value);
}

function extractMonthlyRows(response) {
  const canonical = response?.monthly_cost || {};
  const legacy = response?.monthly_costs || {};
  const rows = [];
  const canonicalRows = canonical.base_breakdown || legacy.breakdown || [];
  canonicalRows.forEach((row) => {
    rows.push({
      label: row.label,
      amount: row.amount_formatted || row.amount || "N/A",
    });
  });
  return rows;
}

function extractFlags(response) {
  const canonicalFlags = response?.risk_flags || [];
  const legacyFlags = response?.full_analysis?.red_flags || [];
  const flags = legacyFlags.length ? legacyFlags : canonicalFlags;
  return flags.map((flag, idx) => ({
    title:
      flag.title ||
      flag.category?.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()) ||
      `Risk Item ${idx + 1}`,
    text: flag.text || flag.description || "Flag unavailable",
    severity: String(flag.severity || "yellow").toLowerCase(),
    icon: flag.icon || severityToIcon(flag.severity),
  }));
}

function buildStrategySections(lines) {
  const items = Array.isArray(lines) ? lines.filter(Boolean) : [];
  if (!items.length) {
    return [
      {
        title: "Quick Wins",
        items: ["Run Pro to unlock a full negotiation plan and walk-away threshold."],
      },
      {
        title: "Timeline Strategy",
        items: ["Use listing age, price cuts, and seller urgency to pace your counters."],
      },
      {
        title: "Contingencies",
        items: ["Keep inspection and financing protections in place until pricing is justified."],
      },
    ];
  }

  return [
    {
      title: "Quick Wins",
      items: items.slice(0, 2),
    },
    {
      title: "Timeline Strategy",
      items: items.slice(2, 4).length ? items.slice(2, 4) : ["Time counters around leverage, not emotion."],
    },
    {
      title: "Contingencies",
      items: items.slice(4).length ? items.slice(4) : ["Keep inspection and financing contingencies until the numbers are truly supportable."],
    },
  ];
}

function mapApiAnalysisToUi(response) {
  const property = response?.property || {};
  const quick = response?.quick_price_check || {};
  const monthly = response?.monthly_cost || {};
  const recommendation = response?.recommendation || {};
  const legacy = response?.full_analysis || {};
  const verdict = normalizeVerdict(legacy.verdict || recommendation.verdict);
  const beds = property.beds ?? response?.listing_facts?.beds ?? "?";
  const baths = property.baths ?? response?.listing_facts?.baths ?? "?";
  const sqftValue = property.sqft ?? response?.listing_facts?.sqft;
  const sqft = sqftValue ? Number(sqftValue).toLocaleString() : "N/A";
  const domValue = property.days_on_market ?? response?.listing_facts?.days_on_market;
  const strategy = legacy.negotiation_strategy || response?.negotiation_strategy || [];

  return {
    address: property.address || response?.property_identity?.address || "Address unavailable",
    listingPrice:
      property.listing_price_formatted ||
      response?.listing_facts?.listing_price_formatted ||
      "Price unavailable",
    propertyType: property.property_type || response?.property_identity?.property_type || "Residential",
    bedBath: `${beds} bed / ${baths} bath · ${sqft} sq ft`,
    yearBuilt: property.year_built || response?.listing_facts?.year_built || "N/A",
    daysOnMarket: domValue != null ? `${domValue} days` : "N/A",
    verdict,
    verdictExplanation:
      legacy.verdict_explanation ||
      recommendation.verdict_explanation ||
      response?.message ||
      "Run analysis to generate a Seided verdict.",
    monthlyCosts: extractMonthlyRows(response),
    totalMonthly:
      monthly.total_monthly_formatted ||
      response?.monthly_costs?.total_monthly_formatted ||
      "N/A",
    rentalComp: response?.rental_estimate || "N/A",
    pricePerSqFt: quick.price_per_sqft || "N/A",
    areaAvgPsf: quick.area_avg_psf || "N/A",
    priceVsMarket: quick.price_vs_market || toText(response?.price_vs_market_pct, "N/A"),
    neighborhoodTrend: quick.neighborhood_trend || "N/A",
    recentComps: quick.recent_comps_range || response?.fair_value_range?.mid_formatted || "N/A",
    flags: extractFlags(response),
    strategySections: buildStrategySections(strategy),
    bottomLine:
      legacy.bottom_line ||
      legacy.verdict_explanation ||
      recommendation.verdict_explanation ||
      response?.message ||
      "No bottom-line summary available yet.",
    isInsufficient: response?.analysis_status === "INSUFFICIENT_DATA",
    proUnlocked: Boolean(response?.full_analysis),
  };
}

function StatusIcon({ verdict }) {
  if (verdict === "BUY") {
    return (
      <svg viewBox="0 0 24 24" className="h-10 w-10 md:h-14 md:w-14" fill="none" stroke="currentColor" strokeWidth="2.25">
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12.5l2.5 2.5L16 9.5" />
      </svg>
    );
  }
  if (verdict === "WALK") {
    return (
      <svg viewBox="0 0 24 24" className="h-10 w-10 md:h-14 md:w-14" fill="none" stroke="currentColor" strokeWidth="2.25">
        <circle cx="12" cy="12" r="9" />
        <path d="M9 9l6 6M15 9l-6 6" />
      </svg>
    );
  }
  if (verdict === "INSUFFICIENT_DATA") {
    return (
      <svg viewBox="0 0 24 24" className="h-10 w-10 md:h-14 md:w-14" fill="none" stroke="currentColor" strokeWidth="2.25">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5" />
        <circle cx="12" cy="16.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-10 w-10 md:h-14 md:w-14" fill="none" stroke="currentColor" strokeWidth="2.25">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6" />
      <circle cx="12" cy="16.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FlagIcon({ icon }) {
  if (icon === "check") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12.5l2.5 2.5L16 9.5" />
      </svg>
    );
  }
  if (icon === "wrench") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M15 6a4 4 0 0 0-5 5L4 17l3 3 6-6a4 4 0 0 0 5-5l-3 2-3-3 2-3z" />
      </svg>
    );
  }
  if (icon === "flood") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 3s4 4.5 4 8a4 4 0 1 1-8 0c0-3.5 4-8 4-8z" />
        <path d="M4 20c1.5-1 2.5-1 4 0s2.5 1 4 0 2.5-1 4 0 2.5 1 4 0" />
      </svg>
    );
  }
  if (icon === "shield") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3z" />
        <path d="M12 8v4" />
        <circle cx="12" cy="15.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3l9 16H3l9-16z" />
      <path d="M12 9v4" />
      <circle cx="12" cy="16.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function CheckBadge() {
  return (
    <span className="animate-seided-check inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
      ✓
    </span>
  );
}

function VerdictBadge({ verdict, explanation }) {
  const badgeClass = verdictStyles[verdict] || verdictStyles.NEGOTIATE;
  const label = verdict === "WALK" ? "WALK AWAY" : verdict.replace(/_/g, " ");

  return (
    <section className="animate-seided-fade-up overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm transition-all duration-300 dark:border-slate-700 dark:bg-slate-900">
      <div className={`border-b px-6 py-8 md:px-10 md:py-10 ${badgeClass}`}>
        <div className="text-[11px] font-semibold uppercase tracking-[0.22em] opacity-70">Seided Verdict</div>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-current">
            <StatusIcon verdict={verdict} />
          </div>
          <div className="text-4xl font-extrabold tracking-tight md:text-7xl">{label}</div>
        </div>
      </div>
      <div className="px-6 py-5 text-base leading-8 text-slate-700 md:px-10 md:py-6 md:text-lg dark:text-slate-300">
        {explanation}
      </div>
    </section>
  );
}

function SummaryMetrics({ data }) {
  const cards = [
    { label: "Price vs Market", value: data.priceVsMarket, emphasis: "text-amber-700" },
    { label: "Neighborhood Trend", value: data.neighborhoodTrend, emphasis: "text-emerald-700" },
    { label: "Recent Comp Range", value: data.recentComps, emphasis: "text-slate-900" },
    { label: "Rental Comp", value: data.rentalComp, emphasis: "text-slate-900" },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <div key={card.label} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700 dark:bg-slate-800/70">
          <div className="text-[11px] uppercase tracking-[0.16em] text-slate-500">{card.label}</div>
          <div className={`mt-2 text-lg font-bold md:text-xl ${card.emphasis}`}>{card.value}</div>
        </div>
      ))}
    </div>
  );
}

function CostBreakdownTable({ data }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-700 dark:bg-slate-800/80">
        <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-600">
          Monthly Cost Breakdown
        </h3>
        <p className="mt-2 text-sm text-slate-500">
          Estimated using current payment assumptions, taxes, insurance, HOA, and PMI where applicable.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm md:text-base">
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {(data.monthlyCosts || []).map((row) => (
              <tr key={row.label}>
                <td className="px-5 py-4 text-slate-600 dark:text-slate-300">{row.label}</td>
                <td className="px-5 py-4 text-right font-semibold text-slate-900 dark:text-white">{row.amount}</td>
              </tr>
            ))}
            <tr className="bg-slate-900">
              <td className="px-5 py-4 font-semibold text-white">Total Estimated Monthly</td>
              <td className="px-5 py-4 text-right text-base font-bold text-[#E2C67A]">{data.totalMonthly}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RedFlagsGrid({ flags }) {
  const severityMap = {
    red: "border-rose-200 bg-rose-50 text-rose-900",
    yellow: "border-amber-200 bg-amber-50 text-amber-900",
    green: "border-emerald-200 bg-emerald-50 text-emerald-900",
  };

  return (
    <section>
      <div className="mb-4">
        <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-600">Red Flags & Watch Items</h3>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(flags || []).map((flag, index) => (
          <article
            key={`${flag.title}-${index}`}
            className={`group relative rounded-2xl border p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${severityMap[flag.severity] || severityMap.yellow}`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                <FlagIcon icon={flag.icon} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold">{flag.title}</h4>
                  <button
                    type="button"
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-current/20 text-[11px] font-bold opacity-70 transition hover:opacity-100"
                    aria-label={`More detail about ${flag.title}`}
                  >
                    i
                  </button>
                </div>
                <p className="mt-1 text-sm leading-6 text-slate-700">{flag.text}</p>
              </div>
            </div>
            <div className="pointer-events-none absolute left-4 right-4 top-3 z-10 hidden rounded-xl border border-slate-200 bg-white/98 p-3 text-xs leading-5 text-slate-600 shadow-lg group-hover:block group-focus-within:block dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
              Why it matters: {flag.text}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function NegotiationAccordion({ sections }) {
  return (
    <section className="space-y-3">
      <div className="mb-4">
        <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-600">Negotiation Strategy</h3>
      </div>
      {(sections || []).map((section, index) => (
        <details
          key={section.title}
          className="group rounded-2xl border border-slate-200 bg-white shadow-sm"
          open={index === 0}
        >
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-semibold text-slate-900">
            <span>{section.title}</span>
            <span className="text-slate-400 transition group-open:rotate-180">⌄</span>
          </summary>
          <div className="border-t border-slate-200 px-5 py-4">
            <ul className="space-y-3">
              {(section.items || []).map((item, itemIndex) => (
                <li key={`${section.title}-${itemIndex}`} className="flex gap-3 text-sm leading-6 text-slate-700">
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#C8A84B]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </details>
      ))}
    </section>
  );
}

function ProUpgradeCard({ onUpgrade, isCheckingOut }) {
  return (
    <div className="rounded-2xl border border-[#E2C67A] bg-gradient-to-br from-[#FFF8E7] to-white p-6 text-center shadow-sm dark:border-[#8C6D1F] dark:from-slate-900 dark:to-slate-800">
      <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8C6D1F]">Seided Pro</div>
      <div className="mt-2 text-xl font-bold text-slate-900">Unlock negotiation strategy and risk detail</div>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        See the full verdict rationale, detailed red flags, and a clean walk-away threshold.
      </p>
      <button
        onClick={onUpgrade}
        disabled={isCheckingOut}
        className={`mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-sm transition duration-200 ${
          isCheckingOut ? "cursor-wait bg-slate-400" : "bg-[#C8A84B] hover:-translate-y-0.5 hover:bg-[#B89434] hover:shadow-md active:scale-[0.99]"
        }`}
      >
        {isCheckingOut && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white" />}
        {isCheckingOut ? "Opening Checkout..." : "Unlock Full Report — $29"}
      </button>
    </div>
  );
}

function LoadingAnimation() {
  const steps = [
    "Pulling listing details",
    "Fetching comparable sales",
    "Calculating fair value",
    "Scanning risk flags",
    "Building buyer recommendation",
  ];

  return (
    <div className="animate-seided-fade-up rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-col items-center text-center">
        <div className="animate-seided-glow h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-[#C8A84B]" />
        <h3 className="mt-5 text-xl font-bold text-slate-900">Analyzing property</h3>
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
          Pulling listing details, comps, monthly costs, and underwriting signals.
        </p>
        <div className="mt-6 h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-200">
          <div className="h-full w-2/3 animate-pulse rounded-full bg-[#C8A84B]" />
        </div>
      </div>
      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        {[1, 2, 3].map((card) => (
          <div key={card} className="seided-shimmer rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/70">
            <div className="h-3 w-20 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="mt-4 h-8 w-2/3 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="mt-3 h-3 w-full rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="mt-2 h-3 w-4/5 rounded-full bg-slate-200 dark:bg-slate-700" />
          </div>
        ))}
      </div>
      <ul className="mx-auto mt-8 max-w-md space-y-3">
        {steps.map((step, index) => (
          <li key={step} className="flex items-center gap-3 text-sm text-slate-700">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                index < 2 ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500"
              }`}
            >
              {index < 2 ? "✓" : index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function UpgradeSuccessBanner() {
  return (
    <div className="animate-seided-fade-up flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
      <CheckBadge />
      <span>Pro report unlocked. Full strategy and risk detail are now visible.</span>
    </div>
  );
}

function ResultsView({ data, isPro, onUpgrade, isCheckingOut, upgradeSuccess }) {
  return (
    <div className="space-y-6 md:space-y-8">
      {upgradeSuccess && <UpgradeSuccessBanner />}
      <div className="animate-seided-fade-up rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800/70">
        <div className="text-xl font-bold text-slate-900">{data.address}</div>
        <div className="mt-2 text-sm leading-6 text-slate-600">
          {data.listingPrice} · {data.bedBath} · {data.propertyType} · Built {data.yearBuilt} · {data.daysOnMarket}
        </div>
      </div>

      <div key={data.verdict} className="transition-all duration-300">
        <VerdictBadge verdict={data.verdict} explanation={data.verdictExplanation} />
      </div>
      <SummaryMetrics data={data} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <CostBreakdownTable data={data} />
          <RedFlagsGrid flags={data.flags} />
        </div>

        <div className="space-y-6">
          {isPro ? (
            <NegotiationAccordion sections={data.strategySections} />
          ) : (
            <ProUpgradeCard onUpgrade={onUpgrade} isCheckingOut={isCheckingOut} />
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-600">Bottom Line</div>
            <p className="mt-4 text-sm leading-7 text-slate-700 md:text-base">{data.bottomLine}</p>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function SeidedApp() {
  const [inputValue, setInputValue] = useState("");
  const [phase, setPhase] = useState("input");
  const [selectedTier, setSelectedTier] = useState("free");
  const [isPro, setIsPro] = useState(false);
  const [analysisData, setAnalysisData] = useState(SAMPLE_ANALYSIS);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [inputError, setInputError] = useState("");
  const [upgradeSuccess, setUpgradeSuccess] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    if (!upgradeSuccess) return undefined;
    const timer = window.setTimeout(() => setUpgradeSuccess(false), 3200);
    return () => window.clearTimeout(timer);
  }, [upgradeSuccess]);

  const statusTone = useMemo(() => {
    const message = statusMessage.toLowerCase();
    if (!message) return "text-slate-500";
    if (message.includes("error") || message.includes("invalid") || message.includes("failed")) {
      return "text-rose-700";
    }
    return "text-slate-600";
  }, [statusMessage]);

  const validateInput = (value) => {
    const cleaned = value.trim();
    if (!cleaned) return "Please paste a Zillow URL or Auburn address.";
    if (cleaned.includes("zillow.com") && !cleaned.includes("/homedetails/")) {
      return "Please paste a direct Zillow listing URL that includes /homedetails/.";
    }
    return "";
  };

  const handleAnalyze = async () => {
    const cleanedInput = inputValue.trim();
    const validationError = validateInput(cleanedInput);
    if (validationError || isSubmitting) {
      setInputError(validationError);
      return;
    }

    setInputError("");
    setStatusMessage("");
    setIsSubmitting(true);
    setPhase("loading");
    setIsPro(false);

    trackEvent("react_analysis_clicked", {
      tier: selectedTier,
      input_type: cleanedInput.includes("zillow.com") ? "zillow_url" : "address",
    });

    const minimumDelay = new Promise((resolve) => setTimeout(resolve, 900));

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

      const [data] = await Promise.all([responsePromise, minimumDelay]);
      const uiData = mapApiAnalysisToUi(data);
      setAnalysisData(uiData);
      setIsPro(selectedTier === "pro" && Boolean(data.full_analysis));
      setPhase("results");
      setStatusMessage(
        uiData.isInsufficient
          ? "Analysis completed with insufficient evidence. Seided is withholding a confident verdict."
          : "Live analysis completed."
      );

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
        verdict: data?.recommendation?.verdict,
      });
    } catch (error) {
      setPhase("input");
      setStatusMessage(String(error?.message || "Analysis failed."));
      setInputError(String(error?.message || "Analysis failed."));
      trackEvent("react_analysis_failed", {
        tier: selectedTier,
        reason: String(error?.message || "unknown_error"),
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

    trackEvent("react_checkout_clicked", { source: "prototype_upgrade" });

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
          setUpgradeSuccess(true);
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
      setStatusMessage(String(error?.message || "Checkout failed."));
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleReset = () => {
    setInputValue("");
    setPhase("input");
    setIsPro(false);
    setStatusMessage("");
    setInputError("");
    setUpgradeSuccess(false);
    setSelectedTier("free");
    setAnalysisData(SAMPLE_ANALYSIS);
  };

  return (
    <div className={isDarkMode ? "dark" : ""}>
      <MotionStyles />
      <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950 transition-colors duration-300 dark:border-slate-700">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#C8A84B] text-xl">🏠</div>
            <div>
              <div className="text-lg font-extrabold tracking-tight text-white">Seided</div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400">Buyer-side intelligence</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {phase !== "input" && (
              <button
                onClick={handleReset}
                className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-300 transition duration-200 hover:-translate-y-0.5 hover:border-slate-400 hover:text-white"
              >
                New Analysis
              </button>
            )}
            <button
              onClick={() => setIsDarkMode((value) => !value)}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition duration-200 hover:-translate-y-0.5 hover:border-slate-500 hover:text-white"
            >
              {isDarkMode ? "Light Mode" : "Dark Mode"}
            </button>
            <button className="rounded-lg bg-[#C8A84B] px-4 py-2 text-xs font-semibold text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#B89434] hover:shadow-md active:scale-[0.99]">
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-10 lg:px-8">
        {phase === "input" && (
          <div className="animate-seided-fade-up space-y-8">
            <section className="text-center">
              <div className="inline-flex rounded-full bg-slate-100 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-600">
                No agent. No conflict. Just the truth.
              </div>
              <h1 className="mt-5 text-4xl font-black tracking-tight text-slate-950 md:text-6xl lg:text-7xl dark:text-white">
                Should you buy this home?
              </h1>
              <p className="mx-auto mt-4 max-w-2xl text-base leading-8 text-slate-600 md:text-lg lg:text-xl dark:text-slate-300">
                Paste a Zillow listing or Auburn address. Seided tells you what the home really costs, where the risk sits,
                and whether to buy, negotiate, or walk.
              </p>
            </section>

            <section className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm transition-colors duration-300 md:p-6 dark:border-slate-700 dark:bg-slate-900">
              <label className="mb-3 block text-sm font-semibold uppercase tracking-[0.18em] text-slate-600">
                Zillow URL or Property Address
              </label>
              <div className="flex flex-col gap-3 md:flex-row">
                <input
                  value={inputValue}
                  onChange={(event) => setInputValue(event.target.value)}
                  onKeyDown={(event) => event.key === "Enter" && handleAnalyze()}
                  placeholder="Paste a Zillow listing URL, e.g. https://www.zillow.com/homedetails/..."
                  className={`w-full rounded-2xl border px-5 py-4 text-base outline-none transition duration-200 md:text-lg ${
                    inputError
                      ? "border-rose-400 bg-rose-50 text-rose-900 placeholder:text-rose-400 focus:ring-2 focus:ring-rose-200"
                      : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                  }`}
                />
                <select
                  value={selectedTier}
                  onChange={(event) => setSelectedTier(event.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-5 py-4 text-base text-slate-900 outline-none transition duration-200 focus:border-slate-900 focus:ring-2 focus:ring-slate-200 md:w-48 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="free">Free Tier</option>
                  <option value="pro">Pro Tier ($29)</option>
                </select>
                <button
                  onClick={handleAnalyze}
                  disabled={isSubmitting}
                  className={`inline-flex rounded-2xl px-6 py-4 text-base font-semibold text-white transition duration-200 md:min-w-[180px] items-center justify-center gap-2 ${
                    isSubmitting ? "cursor-wait bg-slate-400" : "bg-slate-900 hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md active:scale-[0.99]"
                  }`}
                >
                  {isSubmitting && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white" />}
                  {isSubmitting ? "Analyzing..." : "Analyze"}
                </button>
              </div>
              {inputError && <p className="mt-3 text-sm font-medium text-rose-700">{inputError}</p>}
              {statusMessage && <p className={`mt-3 text-sm ${statusTone}`}>{statusMessage}</p>}

              <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 transition-transform duration-200 hover:-translate-y-0.5 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <div className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">Free</div>
                  <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
                    <li>Monthly cost breakdown</li>
                    <li>Quick price check vs market</li>
                    <li>Core verdict preview</li>
                  </ul>
                </div>
                <div className="rounded-2xl border border-[#E2C67A] bg-[#FFF8E7] p-4 transition-transform duration-200 hover:-translate-y-0.5 dark:border-[#8C6D1F] dark:bg-[#2B2410]">
                  <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8C6D1F]">Seided Pro</div>
                  <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
                    <li>Large verdict hero + rationale</li>
                    <li>Red flags, strategy, and walk-away threshold</li>
                    <li>Full buyer-side recommendation</li>
                  </ul>
                </div>
              </div>
            </section>

            <div className="flex flex-wrap justify-center gap-6 text-sm text-slate-500">
              <div>🤝 Zero agent relationships</div>
              <div>📊 Deterministic underwriting</div>
              <div>🔒 Trust-first error handling</div>
            </div>
          </div>
        )}

        {phase === "loading" && <LoadingAnimation />}

        {phase === "results" && (
          <ResultsView
            data={analysisData}
            isPro={isPro}
            onUpgrade={handleUpgrade}
            isCheckingOut={isCheckingOut}
            upgradeSuccess={upgradeSuccess}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500">
        Seided is for informational purposes only and does not constitute financial or legal advice. · seided.ai · © 2026
      </footer>
      </div>
    </div>
  );
}
