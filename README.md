# Obsidian VaultBridge AI

**Connect your Obsidian Markdown vault directly to Local LLMs (`Ollama`, `LM Studio`), Coding Plans (`GLM-5.4`, `DeepSeek`, OpenAI-compatible), and a strictly `127.0.0.1` localhost MCP / JSON-RPC bridge for Cursor, Claude Desktop, and Antigravity — with built-in zero-dependency secret redaction and explicit folder allowlists.**

- **100% Free Core** on Obsidian Community Plugins (local-first, zero telemetry, zero required account)
- **Optional One-Time Pro Unlock (`$29` / `¥99`)** verified **100% offline** via SHA-256 checksum key (`VBPRO-XXXX-XXXXXXXX-XXXXXXXX`) — no subscription, no license server, no cloud lock-in

---

## Architecture

```mermaid
flowchart LR
    subgraph Vault["Obsidian Desktop Vault (Local Markdown)"]
        Active["Active Note + [[Linked Notes]]"]
        Guard["VaultPathGuard\n(Allowlist / Denylist /\nBlocks ../ & .obsidian/)"]
        Redactor["Zero-Dep Secret Redactor\n(Strips OpenAI / GLM / GitHub /\nAWS / JWT / PEM / DB URIs)"]
    end

    subgraph FreeCore["Free Core (MIT / Community Plugin)"]
        LLMClient["LLM Client & Frontmatter Structurer\n(Zero-Telemetry Local-Lock Option)"]
    end

    subgraph ProTier["Pro Tier (Offline VBPRO Key)"]
        MCP["127.0.0.1 Localhost MCP Server\nPOST /mcp (JSON-RPC 2.0)\nvault_search · vault_read_note\nvault_append_daily · vault_backlinks"]
        Batch["Batch Auto-Linker &\nSemantic Index JSON Export"]
        Templates["Custom Prompt Templates Library"]
    end

    subgraph LocalModels["Local Loopback LLMs"]
        Ollama["Ollama\n127.0.0.1:11434"]
        LMStudio["LM Studio\n127.0.0.1:1234"]
    end

    subgraph CloudModels["Remote Coding Plans (Redacted)"]
        GLM["Zhipu GLM-5.4\nopen.bigmodel.cn"]
        DeepSeek["DeepSeek\napi.deepseek.com"]
    end

    subgraph Agents["Local MCP Clients (127.0.0.1 Only)"]
        Cursor["Cursor / Windsurf"]
        Claude["Claude Desktop"]
        AGY["Antigravity / Local Agents"]
    end

    Active --> Guard --> Redactor
    Redactor --> LLMClient
    Redactor --> MCP
    Guard --> Batch
    Redactor --> Templates

    LLMClient --> Ollama
    LLMClient --> LMStudio
    LLMClient -. "Secret-Shielded HTTPS" .-> GLM
    LLMClient -. "Secret-Shielded HTTPS" .-> DeepSeek

    Cursor <-->|"http://127.0.0.1:27124/mcp"| MCP
    Claude <-->|"mcp-remote -> 127.0.0.1"| MCP
    AGY <-->|"JSON-RPC 2.0"| MCP
```

---

## Free Core vs. Pro Tier

| Feature | Free Core (Community Plugin) | Pro Tier (`$29` / `¥99` One-Time Offline Key) |
| :--- | :---: | :---: |
| Local LLM Chat & Summarize over Active Note + `[[Linked Notes]]` | Included | Included |
| Providers: `Ollama`, `LM Studio`, `GLM-5.4`, `DeepSeek`, OpenAI-compatible | Included | Included |
| Markdown YAML Frontmatter & Auto-Tag Structurer | Included | Included |
| Zero-Telemetry Local-Only Lock (blocks all non-loopback requests) | Included | Included |
| Built-in Secret Redaction (OpenAI, GLM, GitHub, AWS, JWT, PEM, DB URIs) | Included | Included |
| Folder Allowlist & Denylist Security Guard (always blocks `.obsidian/`, `../`) | Included | Included |
| **Strictly `127.0.0.1` Localhost MCP / JSON-RPC Vault Bridge** (`vault_search`, `vault_read_note`, `vault_append_daily`, `vault_backlinks`) | — | **Unlocked Offline** |
| **Batch Vault Auto-Linker & Semantic Index JSON Export** (`vaultbridge-index.json`) | — | **Unlocked Offline** |
| **Custom Prompt Templates Library** (`{{note}}`, `{{linked_notes}}`, `{{tags}}`, `{{selection}}`) | — | **Unlocked Offline** |

---

## Quick Setup

### 1. Local Offline Setup (Ollama / LM Studio — Zero Telemetry)

1. Install **VaultBridge AI** in Obsidian (`Settings -> Community Plugins`, or extract `dist/obsidian-vaultbridge-ai-1.0.0.zip` into `<Vault>/.obsidian/plugins/`).
2. Keep **Zero-Telemetry Local-Only Lock** enabled (default `ON`).
3. Start Ollama (`ollama serve`, pull `qwen2.5:14b` or `llama3.2`) or LM Studio Local Server on `127.0.0.1:1234`.
4. Open any note and click the **VaultBridge AI** ribbon icon or run `VaultBridge AI: Summarize Active Note + Linked Context`.

### 2. Coding Plan Setup (Zhipu GLM-5.4 / DeepSeek)

1. In **Settings -> VaultBridge AI**:
   - Select **Zhipu GLM-5.4 / Coding Plan** (`https://open.bigmodel.cn/api/paas/v4/chat/completions`, model `glm-5.4`) or **DeepSeek API** (`https://api.deepseek.com/v1/chat/completions`, model `deepseek-chat`).
   - Paste your provider API key (saved strictly inside your local vault `.obsidian/plugins/vaultbridge-ai/data.json`).
   - Turn **Zero-Telemetry Local-Only Lock** `OFF`.
   - Keep **Auto-Redact Secrets Before Remote LLM Calls** `ON` — VaultBridge automatically strips live OpenAI, Zhipu GLM, GitHub, AWS, Stripe, JWT, PEM private keys, and DB passwords before any remote call.

### 3. Pro Localhost `127.0.0.1` MCP Bridge (Cursor / Claude Desktop / Antigravity)

1. Enter your offline Pro key (`VBPRO-XXXX-XXXXXXXX-XXXXXXXX`) in **Settings -> VaultBridge AI -> Pro License** and click **Verify Offline**.
2. Configure your **Allowed Folders** (e.g. `Projects`, `Knowledge`, `Daily`) and **Excluded Folders** (e.g. `Private`, `Secrets`).
3. Click **Start MCP Server** — binds exclusively to `http://127.0.0.1:27124/mcp`.

#### Cursor (`~/.cursor/mcp.json` or `.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "obsidian-vaultbridge": {
      "url": "http://127.0.0.1:27124/mcp"
    }
  }
}
```

#### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "obsidian-vaultbridge": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://127.0.0.1:27124/mcp"]
    }
  }
}
```

#### Direct JSON-RPC Smoke Check (`curl`)

```bash
curl -sS http://127.0.0.1:27124/health

curl -sS -X POST http://127.0.0.1:27124/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

---

## Security & Privacy Guarantees

- **Strict `127.0.0.1` Binding**: The MCP bridge programmatically refuses any non-loopback host (`0.0.0.0`, LAN IPs, or IPv6 wildcard).
- **DNS Rebinding Protection**: Rejects HTTP requests carrying non-localhost `Origin` headers with `403 Forbidden`.
- **VaultPathGuard**: Unconditionally blocks `../` path traversal, encoded `%2e%2e` segments, absolute paths, symlink escapes outside the vault root, `.obsidian/`, `.git/`, `.trash/`, hidden dot-directories, and excluded folders.
- **Zero-Dependency Secret Redaction**: Strips live API keys and credentials with deterministic placeholders (`[REDACTED_OPENAI_KEY_1]`, `[REDACTED_ZHIPU_GLM_KEY_1]`, `[REDACTED_GITHUB_TOKEN_1]`, `[REDACTED_AWS_ACCESS_KEY_1]`) prior to remote LLM requests and MCP responses.
- **100% Offline Pro Licensing**: License keys are validated locally with constant-time SHA-256 verification (`crypto.timingSafeEqual`). No activation servers, no analytics, no telemetry beacons.

---

## Pro Tier (Offline License)

One-time lifetime unlock (`$29` USD / `¥99` CNY):

- **China (Alipay / WeChat Pay)**: [爱发电 Afdian](https://afdian.com/a/vaultbridge) · [面包多 Mianbaoduo](https://mbd.pub/o/vaultbridge)
- **Global**: See [COMMUNITY_SUBMIT_GUIDE.md](COMMUNITY_SUBMIT_GUIDE.md) for Paddle / external checkout setup.

---

## Development & Verification

```bash
npm install
npm run build        # TypeScript strict check + esbuild CJS bundle -> main.js
npm run package      # Builds & verifies dist/obsidian-vaultbridge-ai-1.0.0.zip
node --check main.js # Syntax-checks bundled release artifact
npm test             # Runs comprehensive node --test suite
```
