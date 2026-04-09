import logging
from collections import Counter
from uuid import uuid4

from flask import current_app

from app.services.storage import append_jsonl, read_recent_jsonl, supabase_insert, utc_now_iso

logger = logging.getLogger(__name__)

LOCAL_ANALYTICS_FILE = "analytics_events.jsonl"


def track_event(event_name, properties=None, request_context=None):
    if not current_app.config.get("ANALYTICS_ENABLED", True):
        return {"success": False, "reason": "analytics_disabled"}

    payload = {
        "event_id": str(uuid4()),
        "event_name": event_name,
        "properties": properties or {},
        "created_at": utc_now_iso(),
    }

    if request_context is not None:
        payload["path"] = request_context.path
        payload["method"] = request_context.method
        payload["ip"] = request_context.headers.get("X-Forwarded-For", request_context.remote_addr)
        payload["user_agent"] = request_context.headers.get("User-Agent")

    stored_to = []
    table = current_app.config.get("SUPABASE_ANALYTICS_TABLE")
    supabase_result = supabase_insert(table, payload)
    if supabase_result.get("success"):
        stored_to.append("supabase:" + table)

    try:
        path = append_jsonl(LOCAL_ANALYTICS_FILE, payload)
        stored_to.append("local:" + path)
    except Exception as exc:
        logger.warning("Failed to write local analytics event: %s", exc)

    return {
        "success": bool(stored_to),
        "event_id": payload["event_id"],
        "stored_to": stored_to,
    }


def local_event_counts(limit=2000):
    rows = read_recent_jsonl(LOCAL_ANALYTICS_FILE, limit=limit)
    counts = Counter()
    for row in rows:
        name = row.get("event_name")
        if name:
            counts[name] += 1
    return dict(counts)
