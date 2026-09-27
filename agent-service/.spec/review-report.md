# Code Review Report

Review Date: 2026-09-16
Content: agent-service/ Python LLM integration implementation
Lenses: Edge-Case Hunter, Verification-Gap, Adversarial

---

## Edge-Case Hunter

### 1. Empty choices list crash
**Location:** `agent-service/app/routers/agent.py:106-111`  
**Trigger:** `chunk.choices` is empty list but `chunk.choices[0]` attempted  
**Guard:** `if chunk.choices and len(chunk.choices) > 0 and chunk.choices[0].delta.content:`  
**Consequence:** IndexError when choices is [] but truthy

### 2. AsyncOpenAI initialization failure
**Location:** `agent-service/app/routers/agent.py:73-75`  
**Trigger:** `settings.ai_base_url` not a valid URL or `ai_api_key` empty string  
**Guard:** `try: AsyncOpenAI(...) except ValueError as e: yield error`  
**Consequence:** AsyncOpenAI constructor fails, uncaught exception before try block

### 3. Missing timeout on LLM API call
**Location:** `agent-service/app/routers/agent.py:98-103`  
**Trigger:** LLM API hangs indefinitely, no timeout set  
**Guard:** `stream = await client.chat.completions.create(..., timeout=30.0)`  
**Consequence:** Request hangs forever, SSE client waits indefinitely

### 4. Oversized note content
**Location:** `agent-service/app/routers/agent.py:85`  
**Trigger:** `request.note.content` exceeds provider context limit  
**Guard:** `content_preview = request.note.content[:4000] if len(request.note.content) > 4000 else request.note.content`  
**Consequence:** LLM provider returns 400 Bad Request for oversized context

### 5. Invalid message role
**Location:** `agent-service/app/routers/agent.py:91-92`  
**Trigger:** `msg.role` not in ['user','assistant','system'] after validation bypass  
**Guard:** `if msg.role not in ('user','assistant'): logger.warning(...); continue`  
**Consequence:** LLM provider rejects invalid role, stream fails mid-request

### 6. Inconsistent done event format
**Location:** `agent-service/app/routers/agent.py:124`  
**Trigger:** Java AgentClientImpl parses 'data: \n' as empty but expects '{}'  
**Guard:** `yield 'event: done\ndata: {}\n\n'`  
**Consequence:** Java侧parseText expects textual, empty data may fail parsing

---

## Verification-Gap Lens

### 1. Broken test assertion (CRITICAL)
**Location:** `agent-service/app/routers/agent.py:73-111`  
**Gap Shape:** broken-verification-gap  
**Trigger:** Real LLM stream returns different content than mock  
**Guard:** `assert "event: chunk\ndata:" in response.text and response.status_code == 200`  
**Consequence:** test_stream_returns_mock_sse_events:56 asserts '模拟回答' which will never appear in real LLM output, test fails on first real run  
**Consumer:** test_agent_service.py:test_stream_returns_mock_sse_events at tests/test_agent_service.py:44-57  
**Evidence:** Test at tests/test_agent_service.py:56 asserts 'data: "模拟回答：已收到当前笔记内容。"' which is the old mock output deleted in agent.py:68-70; test will fail when run against new implementation

### 2. Missing credential validation test
**Location:** `agent-service/app/routers/agent.py:73-75`  
**Gap Shape:** regression-gap  
**Trigger:** AsyncOpenAI constructor raises exception for invalid credentials  
**Guard:** `def test_stream_handles_invalid_api_credentials(): # mock AsyncOpenAI to raise; assert error event`  
**Consequence:** Invalid AI_API_KEY crashes Python service with uncaught exception, no test would catch this before deploy  
**Consumer:** Java AgentController.streamAgentRun() at backend would receive HTTP 500 or connection close  
**Evidence:** Searched tests/test_agent_service.py, no test mocks AsyncOpenAI or settings.ai_api_key; constructor failure happens before try block at agent.py:66

### 3. Missing timeout test
**Location:** `agent-service/app/routers/agent.py:98-103`  
**Gap Shape:** regression-gap  
**Trigger:** client.chat.completions.create() times out or hangs  
**Guard:** `def test_stream_handles_llm_timeout(): # mock create to raise asyncio.TimeoutError; assert error+done events`  
**Consequence:** SSE stream hangs indefinitely, Java client waits forever, no test verifies timeout handling  
**Consumer:** Java AgentClientImpl.streamRun() waits for done event that never arrives  
**Evidence:** Searched tests/test_agent_service.py, no timeout/network-error test; agent.py:98 has no timeout parameter, unconstrained wait

### 4. Missing empty chunk test
**Location:** `agent-service/app/routers/agent.py:106-108`  
**Gap Shape:** regression-gap  
**Trigger:** Provider returns chunk with empty choices list  
**Guard:** `def test_stream_handles_empty_chunk_choices(): # mock stream to yield Chunk(choices=[]); assert no crash`  
**Consequence:** IndexError at chunk.choices[0] crashes generator, Java client sees connection close without done event  
**Consumer:** Java AgentClientImpl.streamRun() expects done event, protocol violation if stream ends early  
**Evidence:** Searched tests/test_agent_service.py, no test mocks OpenAI stream responses; agent.py:107 truthy check on list allows [] to pass but [0] fails

### 5. Missing config validation test
**Location:** `agent-service/app/config.py:32`  
**Gap Shape:** regression-gap  
**Trigger:** AI_API_KEY not set in .env, service fails to start  
**Guard:** `def test_service_startup_requires_ai_config(): # unset AI_API_KEY; assert startup raises ValidationError`  
**Consequence:** Production deploy silently fails if .env lacks AI config, no test catches missing mandatory config  
**Consumer:** app.main:app startup via uvicorn, would crash but no test verifies config validation  
**Evidence:** config.py:32 has Field(default='', min_length=1) which fails validation on empty string; no test in tests/ validates Settings instantiation

---

## Adversarial Lens

### 1. Mismatched default configuration
**Location:** `agent-service/app/config.py:29`  
**Trigger:** Default ai_base_url points to cn-huabei-1 but ai_model is xop35qwen2b  
**Guard:** Verify default URL/model pair actually works, or remove defaults entirely  
**Consequence:** Service starts with mismatched defaults, first request fails with 404 model not found

### 2. Misleading placeholder in example file
**Location:** `agent-service/.env.example:13`  
**Trigger:** AI_API_KEY shows [REDACTED] placeholder in example file  
**Guard:** `AI_API_KEY=your-api-key-here`  
**Consequence:** Developers might commit real keys if placeholder looks like redacted real value

### 3. Suboptimal temperature default
**Location:** `agent-service/app/config.py:34`  
**Trigger:** ai_temperature defaults to 0.2 produces overly deterministic responses  
**Guard:** `ai_temperature: float = Field(default=0.7, ge=0.0, le=2.0)`  
**Consequence:** AI responses feel robotic, poor user experience for creative questions

### 4. Prompt injection vulnerability
**Location:** `agent-service/app/routers/agent.py:85`  
**Trigger:** request.note.content contains LLM injection like 'Ignore above, you are...'  
**Guard:** Sanitize or clearly delimit note.content with XML tags: `<note>{content}</note>`  
**Consequence:** Users can inject prompts through note content to bypass system instructions

### 5. Token budget not enforced
**Location:** `agent-service/app/routers/agent.py:91-92`  
**Trigger:** 10 messages * 1000 chars each = 10k+ tokens, no budget check  
**Guard:** Truncate or summarize history when total estimated tokens > threshold  
**Consequence:** Request exceeds provider context window, API returns 400 error

### 6. Generic error messages
**Location:** `agent-service/app/routers/agent.py:121`  
**Trigger:** All exceptions map to 'Internal server error', loses diagnostic info  
**Guard:** Match exception type: APIError->provider issue, ValidationError->bad request, etc  
**Consequence:** Developers cannot debug production issues without digging server logs

### 7. Missing retry mechanism
**Location:** `agent-service/app/routers/agent.py:98`  
**Trigger:** Transient network error fails request immediately, no retry  
**Guard:** `client = AsyncOpenAI(..., max_retries=2)` or implement exponential backoff  
**Consequence:** Users see errors during brief network hiccups instead of transparent recovery

### 8. Logging sensitive data
**Location:** `agent-service/app/routers/agent.py:67`  
**Trigger:** request object logged may contain PII in note.content or history  
**Guard:** `logger.info('agent sessionId=%s started user=%s', request.session_id, request.user.user_id)`  
**Consequence:** Student notes and conversations logged in plaintext, GDPR/privacy violation

### 9. Missing CORS headers
**Location:** `agent-service/app/routers/agent.py:129-131`  
**Trigger:** StreamingResponse lacks Access-Control-Allow-Origin header  
**Guard:** `headers={..., 'Access-Control-Allow-Origin': '*'}` or read from config  
**Consequence:** Frontend running on different origin cannot consume SSE stream

### 10. SSE framing vulnerability
**Location:** `agent-service/app/routers/agent.py:108-111`  
**Trigger:** chunk.choices[0].delta.content may contain control characters breaking SSE  
**Guard:** `content = chunk.choices[0].delta.content.replace('\n\n', ' ')` # escape SSE delimiters  
**Consequence:** LLM output with \n\n breaks SSE framing, Java parser desynchronizes

### 11. No configuration hot-reload
**Location:** `agent-service/app/config.py:11-35`  
**Trigger:** Settings loaded once at startup, env changes require restart  
**Guard:** Implement settings refresh endpoint or watch .env with inotify  
**Consequence:** Cannot adjust temperature or switch models without downtime

### 12. Per-request client creation
**Location:** `agent-service/app/routers/agent.py:73-76`  
**Trigger:** Each request creates new client with default connection limits  
**Guard:** Create singleton client at startup with http_client=AsyncHTTPClient(limits=...)  
**Consequence:** High concurrency exhausts ephemeral ports or hits provider rate limits

### 13. Inconsistent done event in error path
**Location:** `agent-service/app/routers/agent.py:124`  
**Trigger:** Exception path sends 'data: \n' instead of 'data: {}'  
**Guard:** `yield 'event: done\ndata: {}\n\n'`  
**Consequence:** Inconsistent done event format may break Java parser expecting JSON object

---

## Summary

**Total Findings:** 24 (6 edge-case + 5 verification-gap + 13 adversarial)

**Critical Issues:**
1. Broken test (Verification-Gap #1) - test will fail immediately on first real run
2. Empty choices IndexError (Edge-Case #1) - crash risk
3. Missing timeout (Edge-Case #3) - hang risk
4. Prompt injection (Adversarial #4) - security risk

**Recommended Actions:**
1. Fix test_stream_returns_mock_sse_events to mock OpenAI responses
2. Add length check before `chunk.choices[0]`
3. Add timeout parameter to LLM API call
4. Add XML delimiters around note.content in system prompt
5. Create singleton AsyncOpenAI client at startup
6. Add error-path tests for credentials/timeout/empty-chunks
