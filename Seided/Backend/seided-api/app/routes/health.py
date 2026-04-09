from flask import current_app, jsonify
from app.routes import bp


@bp.route("/health", methods=["GET"])
def health():
    return jsonify(
        {
            "status": "ok",
            "service": "seided-api",
            "version": "1.1.0",
            "features": {
                "anthropic_configured": bool(current_app.config.get("ANTHROPIC_API_KEY")),
                "demo_mode": bool(current_app.config.get("DEMO_MODE", True)),
                "rentcast_configured": bool(current_app.config.get("RENTCAST_API_KEY")),
                "supabase_configured": bool(
                    current_app.config.get("SUPABASE_URL")
                    and current_app.config.get("SUPABASE_SERVICE_KEY")
                ),
                "stripe_configured": bool(
                    current_app.config.get("STRIPE_SECRET_KEY")
                    and current_app.config.get("STRIPE_PRICE_ID_PRO")
                ),
                "analytics_enabled": bool(current_app.config.get("ANALYTICS_ENABLED", True)),
            },
        }
    )
