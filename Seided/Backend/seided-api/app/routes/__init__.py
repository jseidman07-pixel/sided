from flask import Blueprint

bp = Blueprint("main", __name__)

from app.routes import analyze, analytics, health, payments, reports, waitlist  # noqa: E402, F401
