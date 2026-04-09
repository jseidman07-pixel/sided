"""
Property data fetcher with provider fallback.

Order of operations:
  1) Zillow listing scraping for direct listing URLs
  2) Property-data API (RentCast) for address input (or Zillow fallback address hint)
  3) Zillow search-by-address fallback
  4) Structured scaffold response so downstream analysis still runs
"""

import json
import logging
import re
import hashlib
from urllib.parse import quote_plus

import requests
from flask import current_app

logger = logging.getLogger(__name__)

_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Accept-Encoding": "gzip, deflate, br",
    "Connection": "keep-alive",
    "Upgrade-Insecure-Requests": "1",
}


def fetch_property_data(user_input):
    text = (user_input or "").strip()
    if not text:
        return {"success": False, "error": "No property input provided"}

    if _is_zillow_url(text):
        primary = _scrape_zillow_url(text)
        if primary.get("success"):
            return primary

        # Reliability improvement: fallback to provider if we can infer an address.
        inferred_address = _extract_address_from_zillow_url(text)
        if inferred_address:
            provider = _fetch_from_property_provider(inferred_address)
            if provider.get("success"):
                provider["source_url"] = text
                provider["_note"] = (
                    "Primary Zillow scrape failed, so provider fallback was used."
                )
                return provider
            if current_app.config.get("DEMO_MODE", True):
                scaffold = _address_scaffold(inferred_address)
                scaffold["source"] = "zillow_url_demo_fallback"
                scaffold["source_url"] = text
                scaffold["_note"] = (
                    "Zillow blocked scraping. Demo mode returned a scaffold from URL address."
                )
                return scaffold
        return primary

    provider_result = _fetch_from_property_provider(text)
    if provider_result.get("success"):
        return provider_result

    zillow_result = _fetch_by_address_via_zillow(text)
    if zillow_result.get("success"):
        return zillow_result

    return _address_scaffold(text)


# ── Zillow URL scraper ────────────────────────────────────────────────────────

def _is_zillow_url(text):
    return "zillow.com" in text.lower()


def _scrape_zillow_url(url):
    normalized_url = url if url.startswith("http") else ("https://" + url)

    try:
        resp = requests.get(normalized_url, headers=_HEADERS, timeout=15)
    except requests.RequestException as exc:
        return {"success": False, "error": "Network error fetching Zillow: " + str(exc)}

    if resp.status_code == 403:
        return {
            "success": False,
            "error": (
                "Zillow blocked the request (403). "
                "Try address input or configure RENTCAST_API_KEY for fallback."
            ),
        }
    if resp.status_code != 200:
        return {"success": False, "error": "Zillow returned HTTP " + str(resp.status_code)}

    return _parse_zillow_html(resp.text, source_url=normalized_url)


def _parse_zillow_html(html, source_url):
    match = re.search(
        r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>',
        html,
        re.DOTALL,
    )
    if not match:
        return {"success": False, "error": "Could not locate listing data in Zillow page"}

    try:
        next_data = json.loads(match.group(1))
    except json.JSONDecodeError:
        return {"success": False, "error": "Failed to parse Zillow page data"}

    listing = _extract_listing(next_data)
    if not listing:
        return {
            "success": False,
            "error": "Property details not found in Zillow data; URL may not be a listing page.",
        }

    address_parts = [
        listing.get("streetAddress", ""),
        listing.get("city", ""),
        listing.get("state", ""),
        listing.get("zipcode", ""),
    ]
    address = ", ".join(part for part in address_parts if part)

    price = (
        listing.get("price")
        or (listing.get("listingPrice") or {}).get("price")
        or listing.get("zestimate")
    )

    return {
        "success": True,
        "source": "zillow",
        "source_url": source_url,
        "address": address or _extract_address_from_zillow_url(source_url),
        "price": _to_int(price),
        "property_type": _normalize_home_type(listing.get("homeType")),
        "beds": _to_float(listing.get("bedrooms")),
        "baths": _to_float(listing.get("bathrooms")),
        "sqft": _to_int(listing.get("livingArea")),
        "year_built": _to_int(listing.get("yearBuilt")),
        "days_on_market": _to_int(listing.get("daysOnZillow")),
        "hoa_monthly": _to_int(listing.get("monthlyHoaFee")) or 0,
        "description": (listing.get("description") or "")[:2000],
        "price_history": listing.get("priceHistory") or [],
        "tax_history": listing.get("taxHistory") or [],
        "lot_size": listing.get("lotSize"),
        "parking": listing.get("parkingCapacity"),
        "zestimate": _to_int(listing.get("zestimate")),
    }


def _extract_listing(next_data):
    try:
        cache = next_data["props"]["pageProps"]["componentProps"]["gdpClientCache"]
        key = next(iter(cache))
        listing = json.loads(cache[key]).get("property")
        if listing:
            return listing
    except (KeyError, TypeError, StopIteration, json.JSONDecodeError):
        pass

    try:
        listing = next_data["props"]["pageProps"]["initialReduxState"]["gdp"]["property"]
        if listing:
            return listing
    except (KeyError, TypeError):
        pass

    try:
        listing = next_data["props"]["pageProps"].get("listing")
        if listing:
            return listing
    except (KeyError, TypeError):
        pass

    return None


def _extract_address_from_zillow_url(url):
    match = re.search(r"/homedetails/([^/]+)/", url or "", flags=re.IGNORECASE)
    if not match:
        return None

    slug = match.group(1)
    # Remove trailing zpid segments if present.
    slug = re.sub(r"/?\d+_zpid/?$", "", slug, flags=re.IGNORECASE)
    if not slug:
        return None
    clean = slug.replace("-", " ").strip()
    return clean if any(ch.isalpha() for ch in clean) else None


# ── Property-data provider fallback (RentCast) ───────────────────────────────

def _fetch_from_property_provider(address):
    provider = (current_app.config.get("PROPERTY_DATA_PROVIDER") or "auto").lower()
    if provider in ("none", "off", "zillow"):
        return {"success": False, "error": "Property provider disabled"}

    if provider in ("auto", "rentcast"):
        return _fetch_from_rentcast(address)

    return {"success": False, "error": "Unknown property provider: " + provider}


def _fetch_from_rentcast(address):
    api_key = current_app.config.get("RENTCAST_API_KEY")
    if not api_key:
        return {"success": False, "error": "RENTCAST_API_KEY not configured"}

    base_url = current_app.config.get("RENTCAST_BASE_URL", "https://api.rentcast.io/v1").rstrip("/")
    url = base_url + "/properties"
    headers = {"X-Api-Key": api_key, "Accept": "application/json"}

    try:
        resp = requests.get(url, params={"address": address}, headers=headers, timeout=15)
    except requests.RequestException as exc:
        return {"success": False, "error": "RentCast network error: " + str(exc)}

    if resp.status_code == 404:
        return {"success": False, "error": "No provider record found for this address"}
    if resp.status_code in (401, 403):
        return {"success": False, "error": "RentCast auth failed. Check RENTCAST_API_KEY."}
    if resp.status_code == 429:
        return {"success": False, "error": "RentCast rate-limited this request"}
    if resp.status_code != 200:
        return {"success": False, "error": "RentCast returned HTTP " + str(resp.status_code)}

    try:
        body = resp.json()
    except ValueError:
        return {"success": False, "error": "RentCast response was not valid JSON"}

    item = _first_provider_item(body)
    if not item:
        return {"success": False, "error": "No provider record returned for this address"}

    normalized_address = (
        item.get("formattedAddress")
        or item.get("addressLine1")
        or address
    )
    if item.get("city") and item.get("state"):
        normalized_address = (
            item.get("addressLine1") or normalized_address
        ) + ", " + item.get("city") + ", " + item.get("state") + " " + str(item.get("zipCode") or "")

    return {
        "success": True,
        "source": "rentcast",
        "source_url": None,
        "address": normalized_address.strip(),
        "price": _to_int(
            item.get("price")
            or item.get("listingPrice")
            or item.get("lastSalePrice")
            or item.get("marketValue")
        ),
        "property_type": _normalize_home_type(item.get("propertyType")),
        "beds": _to_float(item.get("bedrooms")),
        "baths": _to_float(item.get("bathrooms")),
        "sqft": _to_int(item.get("squareFootage") or item.get("livingArea")),
        "year_built": _to_int(item.get("yearBuilt")),
        "days_on_market": _to_int(item.get("daysOnMarket")),
        "hoa_monthly": _to_int(item.get("hoaFee")) or 0,
        "description": (item.get("description") or "")[:2000],
        "price_history": item.get("priceHistory") or [],
        "tax_history": item.get("taxAssessments") or [],
        "lot_size": _to_int(item.get("lotSize") or item.get("lotSizeSqFt")),
        "parking": item.get("garageSpaces"),
        "zestimate": _to_int(item.get("zestimate") or item.get("estimatedValue")),
    }


def _first_provider_item(body):
    if isinstance(body, list):
        return body[0] if body else None

    if isinstance(body, dict):
        if isinstance(body.get("results"), list) and body.get("results"):
            return body["results"][0]
        return body

    return None


# ── Address fallback via Zillow search ───────────────────────────────────────

def _fetch_by_address_via_zillow(address):
    zillow_url = _search_zillow_for_address(address)
    if not zillow_url:
        return {"success": False, "error": "No Zillow listing found by address search"}
    return _scrape_zillow_url(zillow_url)


def _search_zillow_for_address(address):
    suggest_url = (
        "https://www.zillow.com/search/GetSearchPageState.htm"
        "?searchQueryState=%7B%22usersSearchTerm%22%3A%22"
        + quote_plus(address)
        + "%22%7D"
    )
    try:
        resp = requests.get(suggest_url, headers=_HEADERS, timeout=10)
        if resp.status_code != 200:
            return None
        data = resp.json()
        zpid = (
            data.get("cat1", {})
            .get("searchResults", {})
            .get("listResults", [{}])[0]
            .get("zpid")
        )
        if zpid:
            return "https://www.zillow.com/homedetails/" + str(zpid) + "_zpid/"
    except Exception:
        return None
    return None


def _address_scaffold(address):
    logger.warning("Falling back to scaffold record for address: %s", address)
    if current_app.config.get("DEMO_MODE", True):
        demo = _demo_profile_from_address(address)
        demo["_note"] = (
            "Demo-mode estimate generated from address pattern. "
            "Connect RENTCAST_API_KEY for live property records."
        )
        return demo

    return {
        "success": True,
        "source": "address_input",
        "source_url": None,
        "address": address,
        "price": None,
        "property_type": None,
        "beds": None,
        "baths": None,
        "sqft": None,
        "year_built": None,
        "days_on_market": None,
        "hoa_monthly": 0,
        "description": "",
        "price_history": [],
        "tax_history": [],
        "_note": (
            "No provider/listing data found for this address. "
            "For better reliability, set RENTCAST_API_KEY."
        ),
    }


def _demo_profile_from_address(address):
    normalized = (address or "").strip()
    lowered = normalized.lower()

    digest = hashlib.sha256(lowered.encode("utf-8")).hexdigest()
    seed = int(digest[:12], 16)

    city = "Auburn" if "auburn" in lowered else "Local Market"
    state = "AL" if " al " in (" " + lowered + " ") or lowered.endswith(" al") else "US"
    zip_match = re.search(r"\b(\d{5})(?:-\d{4})?\b", normalized)
    zipcode = zip_match.group(1) if zip_match else ("36830" if city == "Auburn" else "")

    if any(token in lowered for token in ("unit", "apt", "condo", "suite")):
        property_type = "Condo"
    elif any(token in lowered for token in ("town", "townhome", "townhouse")):
        property_type = "Townhouse"
    else:
        property_type = "Single Family"

    sqft = 1200 + (seed % 2200)  # 1200-3399
    bed_floor = 2 + min(3, max(0, int((sqft - 1000) / 550)))  # 2-5 based on size
    beds = min(5, bed_floor + ((seed // 11) % 2))  # add small deterministic jitter
    baths = 1.5 + max(0, beds - 2) * 0.5 + ((seed // 13) % 2) * 0.5
    baths = round(min(4.0, baths), 1)

    base_psf = 188 if city == "Auburn" else 210
    psf_delta = ((seed // 17) % 36) - 14  # -14 to +21
    psf = max(150, base_psf + psf_delta)
    price = int(round((sqft * psf) / 1000.0) * 1000)

    year_built = 1988 + (seed % 35)  # 1988-2022
    days_on_market = 6 + (seed % 57)  # 6-62

    is_hoa_likely = property_type in ("Condo", "Townhouse") or any(
        token in lowered for token in ("ct", "court", "circle", "cir")
    )
    hoa_monthly = 85 + ((seed // 13) % 120) if is_hoa_likely else 0

    zestimate = int(round(price * (0.95 + ((seed // 19) % 8) / 100.0) / 1000.0) * 1000)
    lot_size = int(sqft * (2.4 + ((seed // 23) % 8) / 10.0))
    parking = 1 + ((seed // 29) % 3)

    if city != "Local Market":
        if "," not in normalized:
            normalized = f"{normalized}, {city}, {state} {zipcode}".strip()

    return {
        "success": True,
        "source": "address_input_demo",
        "source_url": None,
        "address": normalized,
        "price": price,
        "property_type": property_type,
        "beds": beds,
        "baths": baths,
        "sqft": sqft,
        "year_built": year_built,
        "days_on_market": days_on_market,
        "hoa_monthly": hoa_monthly,
        "description": (
            "Demo-mode estimate: buyer-focused summary generated from address pattern. "
            "For production-grade property specifics, connect live property data."
        ),
        "price_history": [],
        "tax_history": [],
        "lot_size": lot_size,
        "parking": parking,
        "zestimate": zestimate,
    }


def _normalize_home_type(raw):
    mapping = {
        "SINGLE_FAMILY": "Single Family",
        "SINGLE FAMILY": "Single Family",
        "CONDO": "Condo",
        "TOWNHOUSE": "Townhouse",
        "MULTI_FAMILY": "Multi-Family",
        "MANUFACTURED": "Manufactured",
        "LOT": "Lot / Land",
        "APARTMENT": "Apartment",
    }
    if not raw:
        return "Residential"
    key = str(raw).replace("-", "_").upper()
    return mapping.get(key, str(raw).replace("_", " ").title())


def _to_int(value):
    if value is None or value == "":
        return None
    try:
        if isinstance(value, str):
            value = value.replace(",", "").replace("$", "")
        return int(float(value))
    except (TypeError, ValueError):
        return None


def _to_float(value):
    if value is None or value == "":
        return None
    try:
        if isinstance(value, str):
            value = value.replace(",", "").replace("$", "")
        return float(value)
    except (TypeError, ValueError):
        return None
