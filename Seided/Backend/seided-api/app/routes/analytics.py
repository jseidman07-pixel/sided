from flask import jsonify, request

from app.routes import bp
from app.services.analytics import local_event_counts, track_event


@bp.route("/track", methods=["POST"])
def track():
    body = request.get_json(silent=True) or {}
    event_name = (body.get("event") or "").strip()
    if not event_name:
        return jsonify({"error": "Missing required field: event"}), 400

    properties = body.get("properties")
    if properties is None:
        properties = {}
    if not isinstance(properties, dict):
        return jsonify({"error": "Field 'properties' must be an object"}), 400

    result = track_event(event_name, properties=properties, request_context=request)
    return jsonify(result), 200


@bp.route("/analytics/summary", methods=["GET"])
def analytics_summary():
    counts = local_event_counts(limit=3000)
    return jsonify({"event_counts": counts}), 200
