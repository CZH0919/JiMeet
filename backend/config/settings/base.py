"""公共配置。环境相关项由 dev/prod/test 覆盖。"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]


def _env(name, default=None):
    """读取环境变量，保留显式设置的空字符串。

    Args:
        name: 环境变量名称。
        default: 未设置时返回的默认值，默认 None。

    Returns:
        str | object: 环境变量字符串或原样返回的默认值。
    """
    return os.environ.get(name, default)


def _env_bool(name, default=False):
    """按约定真值解析布尔型环境变量。

    Args:
        name: 环境变量名称。
        default: 未设置时的布尔默认值，默认 False。

    Returns:
        bool: 去除空白并忽略大小写后，1、true、yes、on 为真，其他已设置值为假。
    """
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_list(name, default=""):
    """解析逗号分隔的环境变量列表。

    Args:
        name: 环境变量名称。
        default: 未设置时的字符串，默认空字符串。

    Returns:
        list[str]: 去除各项首尾空白并过滤空项后的列表。
    """
    return [item.strip() for item in _env(name, default).split(",") if item.strip()]


SECRET_KEY = _env("DJANGO_SECRET_KEY", "dev-only-insecure-secret-key")
DEBUG = False
ALLOWED_HOSTS = _env_list("DJANGO_ALLOWED_HOSTS")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.postgres",
    "rest_framework",
    "apps.core",
    "apps.accounts",
    "apps.recruitments",
    "apps.applications",
    "apps.notifications",
    "apps.announcements",
    "apps.files",
    "apps.chat",
    "apps.audit",
]

MIDDLEWARE = [
    "apps.core.middleware.RequestIdMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": _env("DB_NAME", "jimeet"),
        "USER": _env("DB_USER", "jimeet"),
        "PASSWORD": _env("DB_PASSWORD", "jimeet"),
        "HOST": _env("DB_HOST", "127.0.0.1"),
        "PORT": _env("DB_PORT", "5432"),
        "CONN_MAX_AGE": 60,
    }
}

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
        "OPTIONS": {"user_attributes": ("email", "name")},
    },
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

AUTHENTICATION_BACKENDS = [
    "apps.accounts.backends.SSOBackend",
    "apps.accounts.backends.EmailPasswordBackend",
    "django.contrib.auth.backends.ModelBackend",
]

LANGUAGE_CODE = "zh-hans"
TIME_ZONE = "Asia/Shanghai"
USE_I18N = True
USE_TZ = True

# 事务由 service 层显式开启，不依赖隐式请求级事务。
ATOMIC_REQUESTS = False

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "var" / "static"
MEDIA_ROOT = BASE_DIR / "var" / "media"

# 简历等私有文件目录，不在任何静态/媒体 URL 映射之下。
PRIVATE_FILE_ROOT = Path(_env("PRIVATE_FILE_ROOT") or BASE_DIR / "var" / "private")

# 头像等对外展示图片的独立私有存储，不提供公开 URL，经鉴权接口读取。
AVATAR_FILE_ROOT = Path(_env("AVATAR_FILE_ROOT") or BASE_DIR / "var" / "avatars")

MAX_HEADCOUNT_LIMIT = 200
ALLOWED_EMAIL_DOMAINS = _env_list("ALLOWED_EMAIL_DOMAINS", "tongji.edu.cn")
ALLOW_DEV_LOGIN = _env_bool("ALLOW_DEV_LOGIN", False)

# 注册认证独立使用命名邮件后端，业务通知沿用站内渠道。
REGISTRATION_HMAC_KEY = _env("JIMEET_REGISTRATION_HMAC_KEY", "")
REGISTRATION_FROM_EMAIL = _env("JIMEET_SMTP_FROM", "")
REGISTRATION_EMAIL_DAILY_LIMIT = int(_env("JIMEET_REGISTRATION_EMAIL_DAILY_LIMIT", "10"))
REGISTRATION_IP_HOURLY_LIMIT = int(_env("JIMEET_REGISTRATION_IP_HOURLY_LIMIT", "20"))
REGISTRATION_GLOBAL_DAILY_LIMIT = int(_env("JIMEET_REGISTRATION_GLOBAL_DAILY_LIMIT", "100"))
MAILERS = {
    "default": {"BACKEND": "django.core.mail.backends.smtp.EmailBackend", "OPTIONS": {"host": "localhost"}},
}
if (
    REGISTRATION_FROM_EMAIL
    and REGISTRATION_FROM_EMAIL == _env("JIMEET_SMTP_USER")
    and _env("JIMEET_SMTP_PASSWORD")
    and _env_bool("JIMEET_SMTP_USE_SSL", True)
):
    MAILERS["registration"] = {
        "BACKEND": "django.core.mail.backends.smtp.EmailBackend",
        "OPTIONS": {
            "host": _env("JIMEET_SMTP_HOST", "smtpdm.aliyun.com"),
            "port": int(_env("JIMEET_SMTP_PORT", "465")),
            "username": REGISTRATION_FROM_EMAIL,
            "password": _env("JIMEET_SMTP_PASSWORD"),
            "use_ssl": True,
            "timeout": 12,
        },
    }

SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
CSRF_TRUSTED_ORIGINS = _env_list("CSRF_TRUSTED_ORIGINS")

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "apps.core.permissions.IsAuthenticatedBiz",
    ],
    "EXCEPTION_HANDLER": "apps.core.exception_handler.handle",
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    "DEFAULT_PAGINATION_CLASS": None,
}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "request_id": {"()": "apps.core.middleware.RequestIdLogFilter"},
    },
    "formatters": {
        "default": {
            "format": "%(asctime)s %(levelname)s [%(request_id)s] %(name)s %(message)s",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "filters": ["request_id"],
            "formatter": "default",
        },
    },
    "root": {"handlers": ["console"], "level": "INFO"},
}
