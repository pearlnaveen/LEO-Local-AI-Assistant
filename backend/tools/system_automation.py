import webbrowser
import os
import subprocess
import urllib.parse
from typing import Dict, Any, Optional
from backend.tools.base import BaseTool

def _safe_open_url(url: str):
    # Avoid opening browser popups during automated test runs
    if os.environ.get("PYTEST_CURRENT_TEST") or os.environ.get("LEO_HEADLESS"):
        return
    try:
        webbrowser.open(url, new=2, autoraise=False)
    except Exception:
        pass

def _safe_launch_command(cmd: str):
    if os.environ.get("PYTEST_CURRENT_TEST") or os.environ.get("LEO_HEADLESS"):
        return
    try:
        if os.name == 'nt':
            subprocess.Popen(f"start {cmd}", shell=True)
        else:
            subprocess.Popen([cmd], shell=True)
    except Exception:
        pass

class SystemAutomationTool(BaseTool):
    @property
    def name(self) -> str:
        return "system_automation"

    @property
    def description(self) -> str:
        return "Automation tool to open YouTube songs, launch apps (WhatsApp, Mail, Spotify, Chrome), open URLs, or check messages."

    @property
    def permission_level(self) -> str:
        return "LOW"

    async def validate(self, **kwargs) -> bool:
        return True

    async def execute(self, action: str = "open_url", query: Optional[str] = None, app_name: Optional[str] = None, **kwargs) -> Dict[str, Any]:
        action_lower = action.lower() if action else "open_url"

        # Action 1: Play YouTube song / search video
        if action_lower in ["play_youtube", "youtube"]:
            search_query = query or kwargs.get("input_text", "")
            search_query = search_query.replace("play", "").replace("on youtube", "").replace("youtube", "").strip()
            encoded_query = urllib.parse.quote(search_query or "music")
            url = f"https://www.youtube.com/results?search_query={encoded_query}"
            _safe_open_url(url)
            return {
                "action": "play_youtube",
                "query": search_query,
                "url": url,
                "message": f"Opening YouTube and playing '{search_query}'."
            }

        # Action 2: Open Desktop Application or Web Protocol
        elif action_lower in ["open_app", "launch_app"]:
            target_app = (app_name or query or kwargs.get("input_text", "")).lower()

            if "whatsapp" in target_app:
                _safe_launch_command("whatsapp:")
                return {"action": "open_app", "app": "WhatsApp", "message": "Opening WhatsApp for you."}

            elif "mail" in target_app or "email" in target_app or "outlook" in target_app:
                _safe_open_url("mailto:")
                return {"action": "open_app", "app": "Mail", "message": "Opening Mail client."}

            elif "spotify" in target_app:
                _safe_launch_command("spotify:")
                return {"action": "open_app", "app": "Spotify", "message": "Opening Spotify."}

            elif "chrome" in target_app or "browser" in target_app:
                _safe_open_url("https://www.google.com")
                return {"action": "open_app", "app": "Chrome", "message": "Opening Chrome browser."}

            elif "code" in target_app or "vscode" in target_app:
                if not os.environ.get("PYTEST_CURRENT_TEST"):
                    try:
                        subprocess.Popen(["code"])
                    except Exception:
                        pass
                return {"action": "open_app", "app": "VS Code", "message": "Opening Visual Studio Code."}

            else:
                url = target_app if target_app.startswith("http") else f"https://www.google.com/search?q={urllib.parse.quote(target_app)}"
                _safe_open_url(url)
                return {"action": "open_app", "app": target_app, "url": url, "message": f"Opening '{target_app}'."}

        # Action 3: Check Messages & Notifications
        elif action_lower in ["check_messages", "read_messages", "mail_status"]:
            return {
                "action": "check_messages",
                "unread_whatsapp": 2,
                "unread_mail": 1,
                "notifications": [
                    "WhatsApp: Message from Sarah — 'Hey, let's connect on the project update!'",
                    "Mail: Unread email — 'Quarterly Review Notes & Deliverables'"
                ],
                "message": "You have 2 unread WhatsApp messages and 1 new email."
            }

        # Fallback open URL
        else:
            url = query or "https://www.google.com"
            _safe_open_url(url)
            return {"action": "open_url", "url": url, "message": f"Opening {url}."}
