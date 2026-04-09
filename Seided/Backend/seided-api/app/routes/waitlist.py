from flask import jsonify, request

from app.routes import bp
from app.services.analytics import track_event
from app.services.waitlist import add_waitlist_lead, is_valid_email


@bp.route("/waitlist", methods=["POST"])
def join_waitlist():
    body = request.get_json(silent=True) or {}
    email = (body.get("email") or "").strip()
    name = (body.get("name") or "").strip()
    source = (body.get("source") or "landing_page").strip()
    metadata = body.get("metadata") or {}

    if not is_valid_email(email):
        return jsonify({"error": "Please provide a valid email address"}), 400
    if not isinstance(metadata, dict):
        return jsonify({"error": "Field 'metadata' must be an object"}), 400

    result = add_waitlist_lead(email=email, name=name, source=source, metadata=metadata)
    track_event(
        "waitlist_joined",
        properties={"source": source, "email_domain": email.split("@")[-1]},
        request_context=request,
    )
    return jsonify(result), 201
