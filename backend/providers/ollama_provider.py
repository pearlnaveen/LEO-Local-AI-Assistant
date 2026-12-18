import os
import json
import time
import socket
import urllib.parse
import httpx
from typing import List, Dict, Any, AsyncGenerator, Optional
from backend.providers.base_provider import BaseLLMProvider

def fast_socket_check(url: str, timeout: float = 0.15) -> bool:
    try:
        parsed = urllib.parse.urlparse(url)
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or (443 if parsed.scheme == "https" else 11434)
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(timeout)
        s.connect((host, port))
        s.close()
        return True
    except Exception:
        return False

class OllamaProvider(BaseLLMProvider):
    def __init__(self, base_url: Optional[str] = None, model: Optional[str] = None):
        self.base_url = (base_url or os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")).rstrip("/")
        self.model = model or os.getenv("OLLAMA_MODEL", "llama3.2")
        self._client: Optional[httpx.AsyncClient] = None
        self._is_available_cache: Optional[bool] = None
        self._cache_timestamp: float = 0.0
        self._cache_ttl: float = 10.0  # Cache availability for 10 seconds

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(connect=1.0, read=45.0, write=5.0, pool=5.0),
                limits=httpx.Limits(max_keepalive_connections=10, max_connections=20)
            )
        return self._client

    async def is_available(self) -> bool:
        now = time.time()
        if self._is_available_cache is not None and (now - self._cache_timestamp) < self._cache_ttl:
            return self._is_available_cache

        # Instant sub-millisecond check if port is open before attempting HTTP client
        if not fast_socket_check(self.base_url, timeout=0.15):
            self._is_available_cache = False
            self._cache_timestamp = now
            return False

        client = self._get_client()
        try:
            res = await client.get(f"{self.base_url}/api/tags", timeout=1.0)
            available = (res.status_code == 200)
        except Exception:
            available = False

        self._is_available_cache = available
        self._cache_timestamp = now
        return available

    async def list_models(self) -> List[str]:
        if not await self.is_available():
            return []
        client = self._get_client()
        try:
            res = await client.get(f"{self.base_url}/api/tags", timeout=2.0)
            if res.status_code == 200:
                data = res.json()
                return [m.get("name") for m in data.get("models", [])]
        except Exception:
            pass
        return []

    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        messages: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.5,
        max_tokens: int = 256,
    ) -> str:
        formatted_messages = []
        if system_prompt:
            formatted_messages.append({"role": "system", "content": system_prompt})
        if messages:
            formatted_messages.extend(messages)
        else:
            formatted_messages.append({"role": "user", "content": prompt})

        payload = {
            "model": self.model,
            "messages": formatted_messages,
            "stream": False,
            "keep_alive": "30m",
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens
            }
        }

        client = self._get_client()
        res = await client.post(f"{self.base_url}/api/chat", json=payload)
        res.raise_for_status()
        data = res.json()
        return data.get("message", {}).get("content", "")

    async def stream(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        messages: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.5,
        max_tokens: int = 512,
    ) -> AsyncGenerator[str, None]:
        formatted_messages = []
        if system_prompt:
            formatted_messages.append({"role": "system", "content": system_prompt})
        if messages:
            formatted_messages.extend(messages)
        else:
            formatted_messages.append({"role": "user", "content": prompt})

        payload = {
            "model": self.model,
            "messages": formatted_messages,
            "stream": True,
            "keep_alive": "30m",
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens
            }
        }

        client = self._get_client()
        async with client.stream("POST", f"{self.base_url}/api/chat", json=payload) as response:
            response.raise_for_status()
            async for line in response.aiter_lines():
                if line:
                    try:
                        chunk = json.loads(line)
                        content = chunk.get("message", {}).get("content", "")
                        if content:
                            yield content
                    except json.JSONDecodeError:
                        continue
