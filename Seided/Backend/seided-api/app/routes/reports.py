from flask import jsonify

from app.routes import bp
from app.services.reports import get_sample_report


@bp.route("/reports/sample", methods=["GET"])
def sample_report():
    return jsonify(get_sample_report()), 200
