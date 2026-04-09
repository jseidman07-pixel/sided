import re
from uuid import uuid4

from flask import current_app

from app.services.storage import append_jsonl, supabase_insert, utc_now_iso

LOCAL_WAITLIST_FILE = "waitlist_leads.jsonl"
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def is_valid_email(email):
    if not email:
        return False
    return bool(EMAIL_RE.match(email.strip()))


def add_waitlist_lead(email, name=None, source="landing_page", metadata=None):
    normalized_email = (email or "").strip().lower()
    payload = {
        "lead_id": str(uuid4()),
        "email": normalized_email,
        "name": (name or "").strip() or None,
        "source": source,
        "metadata": metadata or {},
        "created_at": utc_now_iso(),
    }

    stored_to = []
    table = current_app.config.get("SUPABASE_WAITLIST_TABLE")
    supabase_result = supabase_insert(table, payload)
    if supabase_result.get("success"):
        stored_to.append("supabase:" + table)

    local_path = append_jsonl(LOCAL_WAITLIST_FILE, payload)
    stored_to.append("local:" + local_path)

    return {
        "success": True,
        "lead_id": payload["lead_id"],
        "stored_to": stored_to,
    }
