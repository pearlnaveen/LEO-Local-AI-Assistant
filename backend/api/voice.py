import io
import speech_recognition as sr
from fastapi import APIRouter, HTTPException, UploadFile, File, Depends
from pydantic import BaseModel
from backend.api.privacy import verify_leo_active, privacy_state

router = APIRouter(prefix="/api/voice", tags=["voice"])

class SynthesizeRequest(BaseModel):
    text: str

@router.post("/transcribe")
async def transcribe_audio(file: UploadFile = File(...), _active: None = Depends(verify_leo_active)):
    if not privacy_state.microphone_allowed:
        raise HTTPException(status_code=403, detail="Microphone input is disabled in Privacy Settings.")

    content = await file.read()
    if not content or len(content) < 50:
        raise HTTPException(status_code=400, detail="Audio recording too short or empty.")

    try:
        recognizer = sr.Recognizer()
        recognizer.energy_threshold = 300
        recognizer.dynamic_energy_threshold = True
        
        audio_file = sr.AudioFile(io.BytesIO(content))
        with audio_file as source:
            audio_data = recognizer.record(source)

        text = recognizer.recognize_google(audio_data)
        return {
            "status": "success",
            "transcription": text
        }
    except sr.UnknownValueError:
        return {
            "status": "empty",
            "transcription": "",
            "message": "No clear speech recognized. Please speak clearly into your microphone."
        }
    except sr.RequestError as e:
        return {
            "status": "error",
            "transcription": "",
            "message": f"Speech service unavailable: {e}"
        }
    except Exception as e:
        return {
            "status": "error",
            "transcription": "",
            "message": f"Transcription error: {str(e)}"
        }

@router.post("/synthesize")
async def synthesize_speech(req: SynthesizeRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty.")

    return {
        "status": "success",
        "text": req.text,
        "audio_url": None, # Browser Web Speech API handles client-side TTS
        "message": "Client side Web Speech API will synthesize audio."
    }
