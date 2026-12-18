import os
import imaplib
import email
from email.header import decode_header
import webbrowser
import asyncio
from typing import Dict, Any, List, Optional
from backend.tools.base import BaseTool
from backend.database.session import SessionLocal
from backend.database.models import SettingModel

def _decode_mime_words(s: str) -> str:
    """Decodes MIME encoded email header words into utf-8 string."""
    if not s:
        return ""
    try:
        decoded_fragments = decode_header(s)
        parts = []
        for fragment, encoding in decoded_fragments:
            if isinstance(fragment, bytes):
                parts.append(fragment.decode(encoding or "utf-8", errors="replace"))
            else:
                parts.append(str(fragment))
        return "".join(parts)
    except Exception:
        return str(s)

def _get_setting(key: str, default: str = "") -> str:
    # First check environment variables
    env_val = os.getenv(key.upper())
    if env_val:
        return env_val

    # Check database settings
    db = SessionLocal()
    try:
        item = db.query(SettingModel).filter(SettingModel.key == key).first()
        return item.value if item else default
    except Exception:
        return default
    finally:
        db.close()

def _detect_default_mail_client() -> str:
    if os.name == "nt":
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Clients\Mail") as key:
                val, _ = winreg.QueryValueEx(key, "")
                if val:
                    return str(val)
        except Exception:
            pass
    return "Default Mail Client"

def _query_imap(server: str, port: int, user: str, password: str) -> Dict[str, Any]:
    """Synchronous worker that performs SSL IMAP inbox check."""
    mail = None
    try:
        mail = imaplib.IMAP4_SSL(server, port, timeout=6.0)
        mail.login(user, password)
        status, select_data = mail.select("INBOX", readonly=True)
        if status != "OK":
            return {"status": "error", "message": f"Could not select INBOX: {select_data}"}

        total_count = int(select_data[0].decode()) if select_data and select_data[0] else 0

        # Search for unread emails
        status, search_data = mail.search(None, "UNSEEN")
        unseen_ids = search_data[0].split() if (status == "OK" and search_data and search_data[0]) else []
        unread_count = len(unseen_ids)

        recent_unseen = []
        # Fetch the latest 3 unseen messages
        for msg_id in reversed(unseen_ids[-3:]):
            try:
                res_status, msg_data = mail.fetch(msg_id, "(BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])")
                if res_status == "OK" and msg_data:
                    raw_header = msg_data[0][1]
                    msg = email.message_from_bytes(raw_header)
                    sender = _decode_mime_words(msg.get("From", "Unknown Sender"))
                    subject = _decode_mime_words(msg.get("Subject", "(No Subject)"))
                    date_str = msg.get("Date", "")
                    recent_unseen.append({
                        "from": sender,
                        "subject": subject,
                        "date": date_str
                    })
            except Exception:
                continue

        return {
            "status": "connected",
            "provider": "IMAP",
            "server": server,
            "user": user,
            "unread_count": unread_count,
            "total_count": total_count,
            "recent_unseen": recent_unseen,
            "message": f"You have {unread_count} unread email{'s' if unread_count != 1 else ''} out of {total_count} total messages."
        }
    except Exception as e:
        return {
            "status": "auth_error",
            "message": f"IMAP connection failed for {user}@{server}: {str(e)}"
        }
    finally:
        if mail:
            try:
                mail.close()
            except Exception:
                pass
            try:
                mail.logout()
            except Exception:
                pass

class EmailTool(BaseTool):
    @property
    def name(self) -> str:
        return "email_tool"

    @property
    def description(self) -> str:
        return "Checks actual mailbox inbox status, unread emails, and recent messages, or opens the desktop/web mail client."

    @property
    def permission_level(self) -> str:
        return "LOW"

    async def validate(self, **kwargs) -> bool:
        return True

    async def execute(self, action: str = "check_inbox", **kwargs) -> Dict[str, Any]:
        action_lower = action.lower() if action else "check_inbox"

        if action_lower in ["open", "open_mail", "open_client", "launch"]:
            webmail_url = _get_setting("email_webmail_url", "")
            if webmail_url and webmail_url.startswith("http") and not os.environ.get("PYTEST_CURRENT_TEST"):
                webbrowser.open(webmail_url)
                return {"status": "opened", "target": webmail_url, "message": f"Opening your webmail at {webmail_url}."}
            else:
                if not os.environ.get("PYTEST_CURRENT_TEST"):
                    try:
                        webbrowser.open("mailto:")
                    except Exception:
                        pass
                client_name = _detect_default_mail_client()
                return {"status": "opened", "target": "mailto:", "message": f"Opening {client_name}."}

        # Action: check_inbox
        server = _get_setting("email_imap_server", "")
        port_str = _get_setting("email_port", "993")
        user = _get_setting("email_user", "")
        password = _get_setting("email_password", "")

        try:
            port = int(port_str)
        except ValueError:
            port = 993

        # If IMAP account is configured, perform live IMAP check
        if server and user and password:
            result = await asyncio.to_thread(_query_imap, server, port, user, password)
            return result

        # If not yet configured, provide actual system status & default client
        client_name = _detect_default_mail_client()
        return {
            "status": "not_configured",
            "default_client": client_name,
            "message": f"No IMAP account configured yet in Leo Settings. Default system client detected: {client_name}.",
            "help": "Add your email credentials (IMAP server, email, and app password) in Leo Settings or .env to fetch live unread counts directly in chat!"
        }

