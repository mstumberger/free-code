# Changelog

## [3.0.0] - 2026-04-16

### Web UI Enhancements

- **Markdown Rendering**: Web UI now properly renders markdown including bold, italic, code blocks, links, and line breaks
- **Streaming Messages**: Added real-time streaming support showing:
  - Text generation as the AI responds
  - Tool use with live parameter updates
  - Thinking blocks showing AI reasoning
- **Cancel Button**: Added cancel button (✕) to abort queries from web UI, equivalent to ESC key in CLI
- **Command Name in Resume Hint**: Resume command now uses actual CLI binary name instead of hardcoded "claude --resume"

### Bug Fixes

- **No More Automatic Model Switching**: Fixed Copilot provider to NOT automatically fall back to different models when requested model fails. Returns clear error with available alternatives instead.
- **Fixed Duplicate Messages**: Web UI no longer shows duplicate entries when sending messages
- **ESC Key Navigation**: ESC key now returns to chat panel from other panels in web UI
- **Filtered Internal Info**: Removed technical details like "Base directory for this skill" from web UI display

### External Skills Integration

- **Andrej Karpathy Skills**: Added support for `andrej-karpathy-skills` repository
- **Claude Meta Skills**: Added support for `claude-meta-skill` repository
- **Mempalace Plugin**: Added support for `mempalace` memory palace plugin
- **/external-skills Command**: New command to manage external skill repositories (install, update, list, uninstall)

### Model Support

- **Expanded Copilot Models**: Increased available Copilot models from ~10 to ~30, organized by provider and capability
- **Better Model Sorting**: Added `copilotModelSortKey()` for intelligent model organization
- **Model Mapping Improvements**: Claude models now pass through directly to Copilot API without forced mapping

---

# Codex API Support: Feature Parity & UI Overhaul

## Key Changes

### 1. Codex API Gateway Adapter (`codex-fetch-adapter.ts`)
- **Native Vision Translation**: Anthropic `base64` image schemas now map precisely to the Codex expected `input_image` payloads.
- **Strict Payload Mapping**: Refactored the internal mapping logic to translate `msg.content` items precisely into `input_text`, sidestepping OpenAI's strict `v1/responses` validation rules (`Invalid value: 'text'`).
- **Tool Logic Fixes**: Properly routed `tool_result` items into top-level `function_call_output` objects to guarantee that local CLI tool executions (File Reads, Bash loops) cleanly feed back into Codex logic without throwing "No tool output found" errors.
- **Cache Stripping**: Cleanly stripped Anthropic-only `cache_control` annotations from tool bindings and prompts prior to transmission so the Codex API doesn't reject malformed JSON.

### 2. Deep UI & Routing Integration
- **Model Cleanups (`model.ts`)**: Updated `getPublicModelDisplayName` and `getClaudeAiUserDefaultModelDescription` to recognize Codex GPT strings. Models like `gpt-5.1-codex-max` now beautifully map to `Codex 5.1 Max` in the CLI visual outputs instead of passing the raw proxy IDs.
- **Default Reroutes**: Made `getDefaultMainLoopModelSetting` aware of `isCodexSubscriber()`, automatically defaulting to `gpt-5.2-codex` instead of `sonnet46`.
- **Billing Visuals (`logoV2Utils.ts`)**: Refactored `formatModelAndBilling` logic to render `Codex API Billing` proudly inside the terminal header when authenticated.

### 3. Reasoning & Metrics Support
- **Thinking Animations**: `codex-fetch-adapter` now intentionally intercepts the proprietary `response.reasoning.delta` SSE frames emitted by `codex-max` models. It wraps them into Anthropic `<thinking>` events, ensuring the standard CLI "Thinking..." spinner continues to function flawlessly for OpenAI reasoning.
- **Token Accuracy**: Bound logic to track `response.completed` completion events, fetching `usage.input_tokens` and `output_tokens`. These are injected natively into the final `message_stop` token handler, meaning Codex queries correctly trigger the terminal's Token/Price tracker summary logic.

### 4. Git Housekeeping
- Configured `.gitignore` to securely and durably exclude the `openclaw/` gateway directory from staging commits.
