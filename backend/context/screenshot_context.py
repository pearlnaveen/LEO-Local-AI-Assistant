import io
import base64
from PIL import ImageGrab

def capture_desktop_screenshot() -> dict:
    """
    Captures a single screenshot on demand upon explicit user activation/action.
    No continuous monitoring.
    """
    try:
        screenshot = ImageGrab.grab()
        # Resize image for efficient processing if needed
        screenshot.thumbnail((1280, 720))
        buffer = io.BytesIO()
        screenshot.save(buffer, format="JPEG", quality=75)
        base64_str = base64.b64encode(buffer.getvalue()).decode("utf-8")
        return {
            "success": True,
            "width": screenshot.width,
            "height": screenshot.height,
            "base64_image": f"data:image/jpeg;base64,{base64_str}",
            "summary": f"Captured screenshot of active desktop ({screenshot.width}x{screenshot.height})"
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "summary": "Screenshot capture unavailable or restricted."
        }
