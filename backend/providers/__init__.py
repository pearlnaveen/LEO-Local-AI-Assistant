from backend.providers.base_provider import BaseLLMProvider
from backend.providers.ollama_provider import OllamaProvider
from backend.providers.fallback_provider import FallbackProvider

async def get_active_provider() -> BaseLLMProvider:
    ollama = OllamaProvider()
    if await ollama.is_available():
        return ollama
    return FallbackProvider()
