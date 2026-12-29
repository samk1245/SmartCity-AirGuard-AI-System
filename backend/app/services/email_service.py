import logging
import smtplib
from email.message import EmailMessage
from typing import Any, Dict, List, Optional, Tuple

from app.core.config import settings

logger = logging.getLogger("airguard.email")


def _parse_recipients(extra_recipients: Optional[List[str]] = None) -> List[str]:
    recipients: List[str] = []
    if settings.ALERT_EMAIL_RECIPIENTS:
        for addr in settings.ALERT_EMAIL_RECIPIENTS.split(","):
            cleaned = addr.strip()
            if cleaned and "@" in cleaned and cleaned not in recipients:
                recipients.append(cleaned)
    if extra_recipients:
        for addr in extra_recipients:
            cleaned = addr.strip()
            if cleaned and "@" in cleaned and cleaned not in recipients:
                recipients.append(cleaned)
    return recipients


def is_email_configured() -> bool:
    return bool(settings.SMTP_HOST.strip() and settings.SMTP_FROM_EMAIL.strip())


def get_email_service_status() -> Dict[str, Any]:
    configured = is_email_configured()
    recipients = _parse_recipients()
    return {
        "email_configured": configured,
        "smtp_host": settings.SMTP_HOST if configured else None,
        "smtp_port": settings.SMTP_PORT if configured else None,
        "from_email": settings.SMTP_FROM_EMAIL if configured else None,
        "default_recipients_count": len(recipients),
        "note": (
            "SMTP email notifications are active for Danger/Critical alerts."
            if configured
            else "SMTP email service is not configured. Set SMTP_HOST and SMTP_FROM_EMAIL in backend/.env to enable email delivery."
        ),
    }


def send_alert_email(
    subject: str,
    body: str,
    extra_recipients: Optional[List[str]] = None,
) -> Tuple[bool, str]:
    """
    Attempt to send an alert notification email via configured SMTP server.
    Returns (sent, status_reason). Never raises unhandled exceptions.
    """
    if not is_email_configured():
        return False, "SMTP not configured"

    recipients = _parse_recipients(extra_recipients)
    if not recipients:
        return False, "No valid email recipients configured"

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.SMTP_FROM_EMAIL.strip()
    msg["To"] = ", ".join(recipients)
    msg.set_content(body)

    try:
        with smtplib.SMTP(settings.SMTP_HOST.strip(), int(settings.SMTP_PORT), timeout=8) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        logger.info("Sent pollution alert email to %d recipient(s)", len(recipients))
        return True, f"Sent to {len(recipients)} recipient(s)"
    except Exception as exc:
        logger.warning("Failed to send alert email: %s", exc)
        return False, str(exc)
