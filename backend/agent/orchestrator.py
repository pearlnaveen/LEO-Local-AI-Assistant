import json
import time
import logging
import asyncio
from typing import Dict, Any, List, Optional, AsyncGenerator
from backend.agent.state import AgentState
from backend.providers.ollama_provider import OllamaProvider
from backend.providers.fallback_provider import FallbackProvider
from backend.providers.openai_provider import OpenAIProvider
from backend.tools.registry import tool_registry
from backend.security.permission_manager import permission_manager
from backend.memory.memory_manager import memory_manager

logger = logging.getLogger("leo.orchestrator")

class AgentOrchestrator:
    def __init__(self, ollama_url: str = "http://localhost:11434", model: str = "llama3.2"):
        self.openai = OpenAIProvider()
        self.ollama = OllamaProvider(base_url=ollama_url, model=model)
        self.fallback = FallbackProvider()
        self._cached_provider = None
        self._provider_checked_at = 0.0
        self._provider_ttl = 15.0  # Cache provider selection for 15 seconds

    async def get_active_provider(self):
        now = time.time()
        if self._cached_provider is not None and (now - self._provider_checked_at) < self._provider_ttl:
            return self._cached_provider

        if await self.openai.is_available():
            provider = self.openai
        elif await self.ollama.is_available():
            provider = self.ollama
        else:
            provider = self.fallback

        self._cached_provider = provider
        self._provider_checked_at = now
        return provider

    def _detect_intent_and_tools(self, text: str) -> Dict[str, Any]:
        text_lower = text.lower().strip()
        tools = []
        intent = "general_chat"

        # 1. Micro-intent: Instant Greetings
        if text_lower in ["hi", "hello", "hey", "hey leo", "yo", "yo leo", "good morning", "good evening", "ping"]:
            return {"intent": "greeting", "tools": []}

        # 2. Math & Calculation
        if any(op in text_lower for op in ["calculate", "math", "+", "-", "*", "/", "sum", "multiply", "%", "divided by"]):
            intent = "calculation"
            tools.append("calculator")

        # 3. Email & Inbox Check
        mail_keywords = [
            "mail", "mails", "email", "emails", "inbox", "unread mail",
            "check mail", "check mails", "check my mail", "check my mails",
            "check email", "check emails", "check my email", "check my emails",
            "read mail", "read emails", "any new mail", "any new email",
            "mail status", "email status", "unread emails", "unread mails"
        ]
        if any(kw in text_lower for kw in mail_keywords):
            intent = "email_check"
            tools.append("email_tool")

        # 4. System Automation & Launch
        elif any(kw in text_lower for kw in ["play", "youtube", "song", "music", "open whatsapp", "open spotify", "open chrome", "open app", "launch"]):
            intent = "system_automation"
            tools.append("system_automation")

        # 4. Web Search
        if any(kw in text_lower for kw in ["search", "web", "find online", "google", "weather", "news", "latest"]):
            intent = "web_search"
            tools.append("web_search")

        # 5. Document RAG
        if any(kw in text_lower for kw in ["document", "pdf", "knowledge", "rag", "search files"]):
            intent = "rag_search"
            tools.append("rag_search")

        # 6. Notes
        if any(kw in text_lower for kw in ["note", "memo", "take a note", "save note", "notes"]):
            intent = "notes"
            tools.append("notes")

        # 7. Tasks
        if any(kw in text_lower for kw in ["task", "todo", "add task", "list tasks", "project", "projects", "status", "what are my"]):
            intent = "tasks"
            tools.append("tasks")

        return {"intent": intent, "tools": tools}

    def _prepare_tool_args(self, tool_name: str, user_request: str, context: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        tool_args = {"input_text": user_request}
        if tool_name == "calculator":
            tool_args = {"expression": user_request}
        elif tool_name in ("web_search", "rag_search"):
            tool_args = {"query": user_request}
        elif tool_name in ("file_reader", "pdf_reader"):
            tool_args = {"file_path": context.get("file_path", "") if context else ""}
        elif tool_name == "notes":
            tool_args = {
                "action": "list" if any(k in user_request.lower() for k in ["what", "list", "show", "get"]) else "create",
                "content": user_request
            }
        elif tool_name == "tasks":
            tool_args = {"action": "list"}
        elif tool_name == "email_tool":
            req_lower = user_request.lower()
            if any(w in req_lower for w in ["open", "launch"]):
                tool_args = {"action": "open_mail"}
            else:
                tool_args = {"action": "check_inbox"}
        elif tool_name == "system_automation":
            req_lower = user_request.lower()
            if any(w in req_lower for w in ["youtube", "play", "song"]):
                tool_args = {"action": "play_youtube", "query": user_request}
            elif any(w in req_lower for w in ["message", "messages", "mail status", "unread"]):
                tool_args = {"action": "check_messages"}
            else:
                tool_args = {"action": "open_app", "app_name": user_request}
        return tool_args

    async def _execute_tools(self, selected_tools: List[str], user_request: str, context: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
        tool_results = []
        for tool_name in selected_tools:
            tool = tool_registry.get_tool(tool_name)
            if not tool:
                continue

            perm = permission_manager.check_tool_permission(tool.name, tool.permission_level)
            if not perm["allowed"]:
                tool_results.append({
                    "tool": tool_name,
                    "status": "requires_approval",
                    "approval_token": perm.get("approval_token"),
                    "message": perm["message"]
                })
                continue

            try:
                tool_args = self._prepare_tool_args(tool_name, user_request, context)
                res = await tool.execute(**tool_args)
                tool_results.append({
                    "tool": tool_name,
                    "status": "success",
                    "result": res
                })
            except Exception as e:
                logger.error(f"Error executing tool {tool_name}: {e}")
                tool_results.append({
                    "tool": tool_name,
                    "status": "error",
                    "error": str(e)
                })
        return tool_results

    def _resolve_fast_path(self, intent: str, tool_results: List[Dict[str, Any]]) -> Optional[str]:
        # Micro-intent: Greeting
        if intent == "greeting":
            return "Yo! **LEO** online and ready for action! Spider-Sense is calm, systems primed. What's the mission today? 🕸️"

        # Fast path tool responses
        if tool_results and not any(t.get("status") == "requires_approval" for t in tool_results):
            for t in tool_results:
                if t.get("tool") == "system_automation" and t.get("status") == "success":
                    res = t.get("result", {})
                    msg = res.get("message") if isinstance(res, dict) else str(res)
                    return f"🕸️ THWIP! {msg}"
                elif t.get("tool") == "calculator" and t.get("status") == "success":
                    res = t.get("result", {})
                    if isinstance(res, dict) and res.get("success"):
                        return f"🕸️ Calculation Result: **{res.get('formatted', res.get('result'))}**"
                    elif isinstance(res, dict) and res.get("result") is not None:
                        return f"🕸️ Calculation Result: **{res.get('result')}**"
                    return f"🕸️ {res}"
                elif t.get("tool") == "email_tool" and t.get("status") == "success":
                    res = t.get("result", {})
                    if res.get("status") == "connected":
                        unread = res.get("unread_count", 0)
                        unseen_list = res.get("recent_unseen", [])
                        details = ""
                        if unseen_list:
                            items = "\n".join([f"- **{m.get('from', 'Unknown')}**: {m.get('subject', 'No Subject')}" for m in unseen_list[:3]])
                            details = f"\n\n**Recent unread emails:**\n{items}"
                        return f"📧 **Mailbox Status** ({res.get('user', 'Account')}):\nYou have **{unread}** unread email{'s' if unread != 1 else ''}.{details}"
                    elif res.get("status") == "opened":
                        return f"📧 {res.get('message', 'Opening your mail client.')}"
                    else:
                        client_name = res.get("default_client", "Microsoft Outlook")
                        return (
                            f"📧 **Mailbox Status**:\n\n"
                            f"• **Live Account:** No IMAP account configured yet in Leo Settings.\n"
                            f"• **Default System Client:** {client_name}\n\n"
                            f"*Tip: Configure your IMAP/Gmail credentials in Settings or .env to fetch live unread counts directly in Leo.*\n\n"
                            f"Would you like me to open **{client_name}** or your webmail?"
                        )
        return None

    async def process_request(self, session_id: str, user_request: str, context: Optional[Dict[str, Any]] = None) -> AgentState:
        state = AgentState(
            session_id=session_id,
            user_request=user_request,
            context_used=context or {}
        )

        # Step 1: Detect Intent & Tool Selection
        intent_tools = self._detect_intent_and_tools(user_request)
        state.intent = intent_tools["intent"]
        state.selected_tools = intent_tools["tools"]

        # Save user message asynchronously
        memory_manager.save_chat_message(session_id, "user", user_request)

        # Step 2: Execute Tools (if any selected)
        tool_results = await self._execute_tools(state.selected_tools, user_request, context)
        state.tool_outputs = tool_results

        # Step 3: Fast-Path Evaluation (<1ms return without LLM overhead)
        fast_response = self._resolve_fast_path(state.intent, tool_results)
        if fast_response:
            state.final_response = fast_response
            state.is_completed = True
            memory_manager.save_chat_message(session_id, "assistant", fast_response)
            return state

        # Step 4: LLM Generation (deferred provider resolution)
        provider = await self.get_active_provider()

        session_history = memory_manager.get_session_history(session_id, limit=6)
        history_text = "\n".join([f"{msg['role'].capitalize()}: {msg['content']}" for msg in session_history]) if session_history else ""

        relevant_memories = memory_manager.search_memories(user_request, limit=3)
        memory_context = "\n".join([f"- {m['key']}: {m['value']}" for m in relevant_memories]) if relevant_memories else ""

        system_prompt = (
            "You are LEO, an advanced, intelligent AI desktop assistant. Your name is strictly LEO. "
            "Speak conversationally, heroically, and directly. "
            "CRITICAL: Keep your response concise, punchy, and helpful in 1 to 3 sentences unless the user explicitly asks for extensive code or detailed explanations."
        )

        full_prompt = f"User Request: {user_request}\n"
        if history_text:
            full_prompt += f"\nRecent History:\n{history_text}\n"
        if memory_context:
            full_prompt += f"\nRelevant Memory:\n{memory_context}\n"
        if context:
            full_prompt += f"\nContext:\n{json.dumps(context, indent=2)}\n"
        if tool_results:
            full_prompt += f"\nTool Results:\n{json.dumps(tool_results, indent=2)}\n"

        try:
            response_text = await provider.generate(
                prompt=full_prompt,
                system_prompt=system_prompt,
                max_tokens=220
            )
            state.final_response = response_text
            state.is_completed = True
            memory_manager.save_chat_message(session_id, "assistant", response_text)
        except Exception as e:
            state.error = str(e)
            state.final_response = f"I encountered an issue generating a response: {e}"

        return state

    async def stream_request(
        self,
        session_id: str,
        user_request: str,
        context: Optional[Dict[str, Any]] = None
    ) -> AsyncGenerator[Dict[str, Any], None]:
        # Step 1: Detect Intent & Tool Selection
        intent_tools = self._detect_intent_and_tools(user_request)
        intent = intent_tools["intent"]
        selected_tools = intent_tools["tools"]

        yield {
            "type": "init",
            "session_id": session_id,
            "intent": intent,
            "selected_tools": selected_tools
        }

        memory_manager.save_chat_message(session_id, "user", user_request)

        # Step 2: Tool execution
        tool_results = await self._execute_tools(selected_tools, user_request, context)
        for t in tool_results:
            yield {"type": "tool_output", "tool": t.get("tool"), "status": t.get("status"), "result": t.get("result")}

        # Step 3: Fast-path check
        fast_response = self._resolve_fast_path(intent, tool_results)
        if fast_response:
            yield {"type": "token", "content": fast_response}
            yield {
                "type": "done",
                "response": fast_response,
                "tool_outputs": tool_results,
                "intent": intent,
                "selected_tools": selected_tools
            }
            memory_manager.save_chat_message(session_id, "assistant", fast_response)
            return

        # Step 4: Stream from LLM provider
        provider = await self.get_active_provider()

        session_history = memory_manager.get_session_history(session_id, limit=6)
        history_text = "\n".join([f"{msg['role'].capitalize()}: {msg['content']}" for msg in session_history]) if session_history else ""

        relevant_memories = memory_manager.search_memories(user_request, limit=3)
        memory_context = "\n".join([f"- {m['key']}: {m['value']}" for m in relevant_memories]) if relevant_memories else ""

        system_prompt = (
            "You are LEO, an advanced, intelligent AI desktop assistant. Your name is strictly LEO. "
            "Speak conversationally, heroically, and directly. "
            "CRITICAL: Keep your response concise, punchy, and helpful in 1 to 3 sentences unless the user explicitly asks for extensive code or detailed explanations."
        )

        full_prompt = f"User Request: {user_request}\n"
        if history_text:
            full_prompt += f"\nRecent History:\n{history_text}\n"
        if memory_context:
            full_prompt += f"\nRelevant Memory:\n{memory_context}\n"
        if context:
            full_prompt += f"\nContext:\n{json.dumps(context, indent=2)}\n"
        if tool_results:
            full_prompt += f"\nTool Results:\n{json.dumps(tool_results, indent=2)}\n"

        full_response = []
        try:
            async for token in provider.stream(
                prompt=full_prompt,
                system_prompt=system_prompt,
                max_tokens=220
            ):
                full_response.append(token)
                yield {"type": "token", "content": token}

            complete_text = "".join(full_response)
            yield {
                "type": "done",
                "response": complete_text,
                "tool_outputs": tool_results,
                "intent": intent,
                "selected_tools": selected_tools
            }
            memory_manager.save_chat_message(session_id, "assistant", complete_text)
        except Exception as e:
            err_msg = f"Error during streaming: {e}"
            yield {"type": "token", "content": err_msg}
            yield {
                "type": "done",
                "response": err_msg,
                "error": str(e),
                "tool_outputs": tool_results
            }

agent_orchestrator = AgentOrchestrator()
