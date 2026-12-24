# Obsidian VaultBridge AI

**Connect your Obsidian Markdown vault directly to Local LLMs (`Ollama`, `LM Studio`), OpenAI-compatible remote endpoints (`DeepSeek`, custom gateways), and a strictly `127.0.0.1` localhost MCP / JSON-RPC bridge for Cursor and Claude Desktop — with built-in zero-dependency secret redaction and explicit folder allowlists.**

- **100% Free Core** (local-first, zero telemetry, zero account required)
- **Optional One-Time Pro Unlock (`$29` / `¥99`)** verified **100% offline** via SHA-256 checksum key (`VBPRO-XXXX-XXXXXXXX-XXXXXXXX`) — no subscription, no license server, no cloud lock-in

---

## Architecture

```mermaid
flowchart LR
    subgraph Vault["Obsidian Desktop Vault (Local Markdown)"]
        Active["Active Note + [[Linked Notes]]"]
        Guard["VaultPathGuard\n(Allowlist / Denylist /\nBlocks ../ & .obsidian/)"]
        Redactor["Zero-Dep Secret Redactor\n(Strips OpenAI / Anthropic / GitHub /\nAWS / JWT / PEM / DB URIs)"]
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

    subgraph CloudModels["Optional Remote Endpoints (Redacted)"]
        DeepSeek["DeepSeek\napi.deepseek.com"]
        Custom["OpenAI-Compatible\nCustom Gateway"]
    end

    subgraph Agents["Local MCP Clients (127.0.0.1 Only)"]
        Cursor["Cursor / Windsurf"]
        Claude["Claude Desktop"]
        LocalAgents["Local MCP Agents"]
    end

    Active --> Guard --> Redactor
    Redactor --> LLMClient
    Redactor --> MCP
    Guard --> Batch
    Redactor --> Templates

    LLMClient --> Ollama
    LLMClient --> LMStudio
    LLMClient -. "Secret-Shielded HTTPS (Opt-In)" .-> DeepSeek
    LLMClient -. "Secret-Shielded HTTPS (Opt-In)" .-> Custom

    Cursor <-->|"http://127.0.0.1:27124/mcp"| MCP
    Claude <-->|"mcp-remote -> 127.0.0.1"| MCP
    LocalAgents <-->|"JSON-RPC 2.0"| MCP
```

---

## Free Core vs. Pro Tier

| Feature | Free Core (Community Plugin) | Pro Tier (`$29` / `¥99` One-Time Offline Key) |
| :--- | :---: | :---: |
| Local LLM Chat & Summarize over Active Note + `[[Linked Notes]]` | Included | Included |
| Providers: `Ollama`, `LM Studio`, `DeepSeek`, OpenAI-compatible | Included | Included |
| Markdown YAML Frontmatter & Auto-Tag Structurer | Included | Included |
| Zero-Telemetry Local-Only Lock (blocks all non-loopback requests) | Included | Included |
| Built-in Secret Redaction (OpenAI, Anthropic, GitHub, AWS, JWT, PEM, DB URIs) | Included | Included |
| Folder Allowlist & Denylist Security Guard (always blocks hidden config dirs, `../`) | Included | Included |
| **Strictly `127.0.0.1` Localhost MCP / JSON-RPC Vault Bridge** (`vault_search`, `vault_read_note`, `vault_append_daily`, `vault_backlinks`) | — | **Unlocked Offline** |
| **Batch Vault Auto-Linker & Semantic Index JSON Export** (`vaultbridge-index.json`) | — | **Unlocked Offline** |
| **Custom Prompt Templates Library** (`{{note}}`, `{{linked_notes}}`, `{{tags}}`, `{{selection}}`) | — | **Unlocked Offline** |

---

## Privacy, Network & Commercial Disclosures

Per Obsidian Community Developer Policies, please note:

- **Zero Telemetry & Zero Hidden Network Calls**: This plugin contains no analytics, no tracking beacons, no auto-updaters, and no license activation servers.
- **Network Use (Opt-In Only)**: By default, **Zero-Telemetry Local-Only Lock** is enabled (`ON`) and all non-loopback network requests are hard-blocked. Only local loopback LLM servers (`http://127.0.0.1:11434` for Ollama or `http://127.0.0.1:1234` for LM Studio) can be contacted until you explicitly disable the local-only lock and configure a remote endpoint (`https://api.deepseek.com/v1/chat/completions` or a custom OpenAI-compatible URL) with your own API key. When enabled, only the active note and allowed `[[linked notes]]` are sent to your chosen provider, with automatic secret redaction enabled by default.
- **Optional Paid Upgrade**: The Free Core is completely free and functional without payment or registration. An optional one-time paid Pro license key (`$29` USD / `¥99` CNY) unlocks the local `127.0.0.1` MCP server, Batch Vault Auto-Linker, Semantic Index JSON Export, and Custom Prompt Templates Library. License keys are validated 100% offline via local SHA-256 checksums.
- **Desktop Only**: Uses Node.js `http`, `fs`, `path`, and `crypto` for the optional `127.0.0.1` localhost MCP server and offline key validation (`isDesktopOnly: true`).
- **License**: Released under the [MIT License](LICENSE).

---

## Quick Setup

### 1. Local Offline Setup (Ollama / LM Studio — Zero Telemetry)

1. Install **VaultBridge AI** in Obsidian (`Settings -> Community Plugins`, or extract `obsidian-vaultbridge-ai-1.0.0.zip` from Releases into `<Vault>/.obsidian/plugins/`).
2. Keep **Zero-telemetry local-only lock** enabled (default `ON`).
3. Start Ollama (`ollama serve`, pull `qwen2.5:14b` or `llama3.2`) or LM Studio Local Server on `127.0.0.1:1234`.
4. Open any note and click the **VaultBridge AI** ribbon icon or run `VaultBridge AI: Summarize active note and linked context`.

### 2. Optional Remote Endpoint Setup (DeepSeek / OpenAI-Compatible)

1. In **Settings -> VaultBridge AI**:
   - Select **DeepSeek API** (`https://api.deepseek.com/v1/chat/completions`, model `deepseek-chat`) or **OpenAI-Compatible Custom Endpoint**.
   - Paste your provider API key (saved strictly inside your local vault plugin `data.json`).
   - Turn **Zero-telemetry local-only lock** `OFF`.
   - Keep **Auto-redact secrets before remote LLM calls** `ON` — VaultBridge automatically strips live OpenAI, Anthropic, GitHub, AWS, Stripe, JWT, PEM private keys, and DB passwords before any remote call.

### 3. Pro Localhost `127.0.0.1` MCP Bridge (Cursor / Claude Desktop)

1. Enter your offline Pro key (`VBPRO-XXXX-XXXXXXXX-XXXXXXXX`) in **Settings -> VaultBridge AI -> Pro offline license** and click **Verify offline**.
2. Configure your **Allowed folders allowlist** (e.g. `Projects`, `Knowledge`, `Daily`) and **Excluded folders denylist** (e.g. `Private`, `Secrets`).
3. Click **Start MCP server** — binds exclusively to `http://127.0.0.1:27124/mcp`.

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
- **VaultPathGuard**: Unconditionally blocks `../` path traversal, encoded `%2e%2e` segments, absolute paths, symlink escapes outside the vault root, Obsidian's config directory, `.git/`, `.trash/`, hidden dot-directories, and excluded folders.
- **Zero-Dependency Secret Redaction**: Strips live API keys and credentials with deterministic placeholders (`[REDACTED_OPENAI_KEY_1]`, `[REDACTED_GITHUB_TOKEN_1]`, `[REDACTED_AWS_ACCESS_KEY_1]`) prior to remote LLM requests and MCP responses.
- **100% Offline Pro Licensing**: License keys are validated locally with constant-time SHA-256 verification (`crypto.timingSafeEqual`). No activation servers, no analytics, no telemetry beacons.

---

## Pro Tier (Offline License)

One-time lifetime unlock (`$29` USD / `¥99` CNY):

- **China (Alipay / WeChat Pay)**: [爱发电 Afdian](https://afdian.com/a/vaultbridge) · [面包多 Mianbaoduo](https://mbd.pub/o/vaultbridge)
- **Global**: See [COMMUNITY_SUBMIT_GUIDE.md](COMMUNITY_SUBMIT_GUIDE.md) for external checkout setup.

---

## Development & Verification

```bash
npm install
npm run lint         # Official eslint-plugin-obsidianmd compliance check
npm run build        # TypeScript strict check + esbuild CJS bundle -> main.js
npm run package      # Builds & verifies dist/obsidian-vaultbridge-ai-1.0.0.zip
node --check main.js # Syntax-checks bundled release artifact
npm test             # Runs comprehensive node --test suite
npm run verify       # Runs all checks end-to-end
```
