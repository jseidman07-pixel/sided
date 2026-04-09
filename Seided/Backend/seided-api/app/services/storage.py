import json
import logging
import os
from datetime import datetime, timezone

import requests
from flask import current_app

logger = logging.getLogger(__name__)


def utc_now_iso():
    return datetime.now(timezone.utc).isoformat()


def _data_dir():
    configured = current_app.config.get("DATA_DIR", "data")
    if os.path.isabs(configured):
        path = configured
    else:
        path = os.path.abspath(os.path.join(current_app.root_path, "..", configured))
    os.makedirs(path, exist_ok=True)
    return path


def append_jsonl(filename, payload):
    path = os.path.join(_data_dir(), filename)
    row = dict(payload)
    row.setdefault("created_at", utc_now_iso())
    with open(path, "a", encoding="utf-8") as f:
        f.write(json.dumps(row, ensure_ascii=True) + "\n")
    return path


def read_recent_jsonl(filename, limit=100):
    path = os.path.join(_data_dir(), filename)
    if not os.path.exists(path):
        return []

    rows = []
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return rows[-limit:]


def supabase_insert(table, payload):
    base_url = current_app.config.get("SUPABASE_URL")
    service_key = current_app.config.get("SUPABASE_SERVICE_KEY")
    if not base_url or not service_key:
        return {"success": False, "reason": "supabase_not_configured"}

    url = base_url.rstrip("/") + "/rest/v1/" + table
    headers = {
        "apikey": service_key,
        "Authorization": "Bearer " + service_key,
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }
    try:
        resp = requests.post(url, headers=headers, json=payload, timeout=12)
    except requests.RequestException as exc:
        logger.warning("Supabase insert network error (%s): %s", table, exc)
        return {"success": False, "reason": "supabase_network_error", "error": str(exc)}

    if 200 <= resp.status_code < 300:
        body = resp.json() if resp.content else []
        return {"success": True, "rows": body}

    try:
        body = resp.json()
    except ValueError:
        body = {"message": resp.text[:300]}

    logger.warning("Supabase insert failed (%s): HTTP %s %s", table, resp.status_code, body)
    return {
        "success": False,
        "reason": "supabase_http_error",
        "status_code": resp.status_code,
        "error": body,
    }
