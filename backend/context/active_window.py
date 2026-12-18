import sys

def get_active_window_info() -> dict:
    """
    Safely retrieves the title of the active application window on Windows / Cross-platform.
    """
    try:
        if sys.platform == "win32":
            import ctypes
            hwnd = ctypes.windll.user32.GetForegroundWindow()
            length = ctypes.windll.user32.GetWindowTextLengthW(hwnd)
            buf = ctypes.create_unicode_buffer(length + 1)
            ctypes.windll.user32.GetWindowTextW(hwnd, buf, length + 1)
            title = buf.value
            return {
                "active_window_title": title or "Desktop Application",
                "platform": "win32"
            }
    except Exception as e:
        pass
    return {
        "active_window_title": "Active Desktop Workspace",
        "platform": sys.platform
    }
