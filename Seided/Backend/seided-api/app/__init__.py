from flask import Flask
from flask_cors import CORS
from config import config


def create_app(config_name="default"):
    app = Flask(__name__)
    app.config.from_object(config[config_name])

    CORS(app, resources={r"/api/*": {"origins": "*"}})

    from app.routes import bp as main_bp
    app.register_blueprint(main_bp, url_prefix="/api")

    return app
