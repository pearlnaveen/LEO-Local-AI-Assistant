import sys

def get_selected_text_info() -> dict:
    """
    Safely retrieves user selected text / explicit clipboard context.
    No silent monitoring - invoked strictly on user trigger.
    """
    try:
        if sys.platform == "win32":
            import ctypes
            # Read text content safely from Windows Clipboard API
            CF_UNICODETEXT = 13
            user32 = ctypes.windll.user32
            kernel32 = ctypes.windll.kernel32

            if user32.OpenClipboard(None):
                try:
                    handle = user32.GetClipboardData(CF_UNICODETEXT)
                    if handle:
                        pointer = kernel32.GlobalLock(handle)
                        if pointer:
                            text = ctypes.wstring_at(pointer)
                            kernel32.GlobalUnlock(handle)
                            return {
                                "selected_text": text[:5000] if text else "",
                                "has_selection": bool(text)
                            }
                finally:
                    user32.CloseClipboard()
    except Exception:
        pass
    return {
        "selected_text": "",
        "has_selection": False
    }
