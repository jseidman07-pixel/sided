import os
from dotenv import load_dotenv

load_dotenv()


def _as_bool(value, default=False):
    if value is None:
        return default
    return str(value).strip().lower() in ("1", "true", "yes", "on")


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-key")
    ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY")
    DEMO_MODE = _as_bool(os.environ.get("DEMO_MODE"), True)
    CLAUDE_MODEL = os.environ.get("CLAUDE_MODEL", "claude-opus-4-6")
    APP_BASE_URL = os.environ.get("APP_BASE_URL", "http://127.0.0.1:5500")

    # Optional property-data provider
    PROPERTY_DATA_PROVIDER = os.environ.get("PROPERTY_DATA_PROVIDER", "auto")
    RENTCAST_API_KEY = os.environ.get("RENTCAST_API_KEY")
    RENTCAST_BASE_URL = os.environ.get("RENTCAST_BASE_URL", "https://api.rentcast.io/v1")

    # Optional Supabase persistence
    SUPABASE_URL = os.environ.get("SUPABASE_URL")
    SUPABASE_SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_KEY")
    SUPABASE_WAITLIST_TABLE = os.environ.get("SUPABASE_WAITLIST_TABLE", "waitlist_leads")
    SUPABASE_ANALYTICS_TABLE = os.environ.get("SUPABASE_ANALYTICS_TABLE", "analytics_events")

    # Optional Stripe checkout
    STRIPE_SECRET_KEY = os.environ.get("STRIPE_SECRET_KEY")
    STRIPE_PRICE_ID_PRO = os.environ.get("STRIPE_PRICE_ID_PRO")
    STRIPE_SUCCESS_URL = os.environ.get("STRIPE_SUCCESS_URL")
    STRIPE_CANCEL_URL = os.environ.get("STRIPE_CANCEL_URL")

    # Local persistence fallback
    DATA_DIR = os.environ.get("SEIDED_DATA_DIR", "data")
    ANALYTICS_ENABLED = _as_bool(os.environ.get("ANALYTICS_ENABLED"), True)

    DEBUG = False
    TESTING = False


class DevelopmentConfig(Config):
    DEBUG = True


class ProductionConfig(Config):
    DEBUG = False


config = {
    "development": DevelopmentConfig,
    "production": ProductionConfig,
    "default": DevelopmentConfig,
}
