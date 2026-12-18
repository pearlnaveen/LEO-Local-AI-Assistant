import os
import httpx
from typing import List, Dict, Any, AsyncGenerator, Optional
from backend.providers.base_provider import BaseLLMProvider

class OpenAIProvider(BaseLLMProvider):
    def __init__(self, api_key: Optional[str] = None, model: str = "gpt-4o-mini"):
        self.api_key = api_key or os.getenv("OPENAI_API_KEY", "")
        self.model = model
        self.base_url = "https://api.openai.com/v1/chat/completions"
        self._client: Optional[httpx.AsyncClient] = None

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(connect=3.0, read=45.0, write=5.0, pool=5.0),
                limits=httpx.Limits(max_keepalive_connections=5, max_connections=15)
            )
        return self._client

    async def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("sk-"))

    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        messages: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.7,
        max_tokens: int = 1024,
    ) -> str:
        if not await self.is_available():
            raise RuntimeError("OpenAI API Key is invalid or missing.")

        formatted_messages = []
        if system_prompt:
            formatted_messages.append({"role": "system", "content": system_prompt})

        if messages:
            for m in messages:
                formatted_messages.append({"role": m["role"], "content": m["content"]})
        else:
            formatted_messages.append({"role": "user", "content": prompt})

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }

        payload = {
            "model": self.model,
            "messages": formatted_messages,
            "temperature": temperature,
            "max_tokens": max_tokens
        }

        client = self._get_client()
        res = await client.post(self.base_url, headers=headers, json=payload)
        if res.status_code != 200:
            raise RuntimeError(f"OpenAI API Error ({res.status_code}): {res.text}")
        data = res.json()
        return data["choices"][0]["message"]["content"]

    async def stream(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        messages: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.7,
        max_tokens: int = 1024,
    ) -> AsyncGenerator[str, None]:
        text = await self.generate(prompt, system_prompt, messages, temperature, max_tokens)
        yield text
