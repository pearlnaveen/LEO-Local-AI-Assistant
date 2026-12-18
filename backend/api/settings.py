from fastapi import APIRouter
from pydantic import BaseModel
from backend.database.session import SessionLocal
from backend.database.models import SettingModel

router = APIRouter(prefix="/api/settings", tags=["settings"])

class SettingItem(BaseModel):
    key: str
    value: str

DEFAULTS = {
    "ollama_base_url": "http://localhost:11434",
    "ollama_model": "llama3.2",
    "global_shortcut": "Ctrl+Space",
    "theme": "dark_glassmorphism",
    "email_imap_server": "",
    "email_port": "993",
    "email_user": "",
    "email_password": "",
    "email_webmail_url": "https://mail.google.com"
}

@router.get("")
def get_settings():
    db = SessionLocal()
    try:
        settings_db = db.query(SettingModel).all()
        result = DEFAULTS.copy()
        for s in settings_db:
            result[s.key] = s.value
        return result
    finally:
        db.close()

@router.post("")
def update_setting(item: SettingItem):
    db = SessionLocal()
    try:
        setting = db.query(SettingModel).filter(SettingModel.key == item.key).first()
        if setting:
            setting.value = item.value
        else:
            setting = SettingModel(key=item.key, value=item.value)
            db.add(setting)
        db.commit()
        return {"status": "success", "key": item.key, "value": item.value}
    finally:
        db.close()
