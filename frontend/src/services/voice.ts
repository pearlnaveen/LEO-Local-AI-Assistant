import { api } from './api';

export const isSTTSupported = (): boolean => {
  return (
    'SpeechRecognition' in window ||
    'webkitSpeechRecognition' in window ||
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
  );
};

export const isTTSSupported = (): boolean => {
  return 'speechSynthesis' in window;
};

// Converts recorded Float32 samples into a standard 16-bit PCM WAV Blob
function encodeWAV(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM Format
  view.setUint16(22, 1, true); // Mono channel
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // 16 bits per sample
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function downsampleBuffer(buffer: Float32Array, inputRate: number, outputRate: number = 16000): Float32Array {
  if (inputRate === outputRate) return buffer;
  const ratio = inputRate / outputRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

export const startListening = (
  onResult: (text: string) => void,
  onError?: (err: string) => void,
  onEnd?: () => void
): (() => void) => {
  let isStopped = false;
  let mediaStream: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  let processor: ScriptProcessorNode | null = null;
  const audioChunks: Float32Array[] = [];
  let interimReceived = false;

  // 1. Try browser Web Speech API for live streaming words if available
  const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  let recognition: any = null;
  if (SpeechRecognition) {
    try {
      recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript) {
          interimReceived = true;
          onResult(transcript);
        }
      };

      recognition.onerror = (event: any) => {
        // In Electron, SpeechRecognition network error is expected; we fallback to microphone audio
        console.warn('Web Speech API status:', event.error);
      };

      recognition.onend = () => {
        if (!isStopped && interimReceived && onEnd) {
          onEnd();
        }
      };

      recognition.start();
    } catch (e) {
      console.warn('SpeechRecognition start skipped:', e);
    }
  }

  // 2. Guaranteed microphone audio capture using Web Audio API
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      .then((stream) => {
        if (isStopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        mediaStream = stream;
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        audioContext = new AudioCtx();
        const source = audioContext.createMediaStreamSource(stream);
        processor = audioContext.createScriptProcessor(4096, 1, 1);

        processor.onaudioprocess = (e) => {
          if (isStopped) return;
          const inputData = e.inputBuffer.getChannelData(0);
          audioChunks.push(new Float32Array(inputData));
        };

        source.connect(processor);
        processor.connect(audioContext.destination);
      })
      .catch((err) => {
        console.error('Microphone access error:', err);
        if (onError) onError('Microphone access denied or unavailable: ' + err.message);
        if (onEnd) onEnd();
      });
  }

  // Stop function called when recording ends or user toggles off
  return async () => {
    if (isStopped) return;
    isStopped = true;

    if (recognition) {
      try {
        recognition.stop();
      } catch (e) {}
    }

    if (processor) {
      processor.disconnect();
      processor = null;
    }

    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
    }

    const currentContext = audioContext;
    if (currentContext && currentContext.state !== 'closed') {
      try {
        await currentContext.close();
      } catch (e) {}
    }

    // If live Web Speech already gave us text, we are good
    if (interimReceived) {
      if (onEnd) onEnd();
      return;
    }

    // If audio chunks were captured, downsample & send to backend transcription
    if (audioChunks.length > 0 && currentContext) {
      try {
        let totalSamples = 0;
        for (const chunk of audioChunks) totalSamples += chunk.length;
        const merged = new Float32Array(totalSamples);
        let offset = 0;
        for (const chunk of audioChunks) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }

        const downsampled = downsampleBuffer(merged, currentContext.sampleRate, 16000);
        const wavBlob = encodeWAV(downsampled, 16000);

        if (wavBlob.size > 2000) {
          const res = await api.transcribeAudio(wavBlob);
          if (res.status === 'success' && res.transcription) {
            onResult(res.transcription);
          } else if (res.message && onError) {
            console.log('Dictation info:', res.message);
          }
        }
      } catch (err: any) {
        console.error('Audio transcription request failed:', err);
        if (onError) onError(err.message || 'Speech transcription failed');
      }
    }

    if (onEnd) onEnd();
  };
};

export const speakText = (text: string, onEnd?: () => void) => {
  if (!isTTSSupported()) return;

  // Clean markdown symbols for clearer speech synthesis
  const cleanText = text
    .replace(/[*_#`~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();

  window.speechSynthesis.cancel(); // Stop any active speech
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.rate = 1.75; // 1.75x fast, responsive speech speed
  utterance.pitch = 1.0;

  if (onEnd) {
    utterance.onend = onEnd;
  }

  window.speechSynthesis.speak(utterance);
};

export const cancelSpeech = () => {
  if (isTTSSupported()) {
    window.speechSynthesis.cancel();
  }
};
