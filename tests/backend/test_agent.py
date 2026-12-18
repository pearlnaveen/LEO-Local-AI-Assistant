import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend.api.privacy import privacy_state

client = TestClient(app)

def test_health_check():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "ollama_available" in data
    assert "active_provider" in data

def test_privacy_status_and_toggle():
    # Verify initial status
    res = client.get("/api/privacy/status")
    assert res.status_code == 200
    assert res.json()["leo_active"] is True

    # Toggle Leo OFF
    toggle_res = client.post("/api/privacy/toggle", json={"setting": "leo_active", "enabled": False})
    assert toggle_res.status_code == 200
    assert privacy_state.leo_active is False

    # Verify endpoint rejects requests with 403 Forbidden when OFF
    chat_res = client.post("/api/chat", json={"message": "Hello Leo"})
    assert chat_res.status_code == 403

    # Toggle Leo back ON
    client.post("/api/privacy/toggle", json={"setting": "leo_active", "enabled": True})
    assert privacy_state.leo_active is True

def test_chat_endpoint():
    res = client.post("/api/chat", json={"message": "Calculate 5 + 10"})
    assert res.status_code == 200
    data = res.json()
    assert "response" in data
    assert data["intent"] == "calculation"
    assert "calculator" in data["selected_tools"]

def test_chat_stream_endpoint():
    with client.stream("POST", "/api/chat/stream", json={"message": "Calculate 5 + 10"}) as res:
        assert res.status_code == 200
        lines = [line for line in res.iter_lines() if line.strip()]
        assert any("data: " in line for line in lines)

def test_tools_endpoint():
    res = client.get("/api/tools")
    assert res.status_code == 200
    tools = res.json()
    assert isinstance(tools, list)
    assert any(t["name"] == "calculator" for t in tools)
    assert any(t["name"] == "web_search" for t in tools)

def test_memory_crud():
    # Create memory
    res = client.post("/api/memory", json={"content": "Test user prefers TypeScript", "category": "preference"})
    assert res.status_code == 200
    mem = res.json()["memory"]
    mem_id = mem["id"]

    # List memories
    list_res = client.get("/api/memory")
    assert list_res.status_code == 200
    assert any(m["id"] == mem_id for m in list_res.json())

    # Delete memory
    del_res = client.delete(f"/api/memory/{mem_id}")
    assert del_res.status_code == 200

def test_tasks_crud():
    # Create task
    res = client.post("/api/tasks", json={"title": "Test backend task", "description": "Pytest task item"})
    assert res.status_code == 200
    task_id = res.json()["id"]

    # Update task status
    update_res = client.patch(f"/api/tasks/{task_id}", json={"status": "completed"})
    assert update_res.status_code == 200
    assert update_res.json()["status"] == "completed"

    # Delete task
    del_res = client.delete(f"/api/tasks/{task_id}")
    assert del_res.status_code == 200

def test_system_automation():
    res = client.post("/api/chat", json={"message": "Play Interstellar theme on YouTube"})
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "system_automation"
    assert "system_automation" in data["selected_tools"]

def test_check_mails():
    res = client.post("/api/chat", json={"message": "check my mails"})
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "email_check"
    assert "email_tool" in data["selected_tools"]
    assert "Mailbox Status" in data["response"] or "Mail Status" in data["response"]

