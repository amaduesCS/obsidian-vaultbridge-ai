# Obsidian VaultBridge AI — Community Plugin Submission & Monetization Guide

This playbook covers:
1. Publishing **VaultBridge AI** (`id: "vaultbridge-ai"`) to the official **Obsidian Community Plugins** directory (`obsidianmd/obsidian-releases`).
2. Monetizing the optional **Pro Tier** (`$29` / `¥99` one-time offline SHA-256 key) via **Afdian (爱发电)**, **面包多 (Mianbaoduo)**, and **Paddle** — with **zero EU DSA marketplace trader address exposure** and **zero Stripe requirement**.

---

## Why Obsidian Community Plugins + External Offline Keys Win

- **Free & High-WTP Knowledge Worker Audience**: Obsidian's Community Plugin directory has zero listing fees, zero revenue share, and no EU DSA public residential address disclosure.
- **100% Compliant Freemium Model**: Obsidian allows plugins with a genuine free core and an optional paid upgrade (declared transparently via `fundingUrl` and settings). The Free Core delivers full local/coding-plan LLM chat, summarization, frontmatter structuring, secret redaction, and folder exclusion without any paywall.
- **China + Global Direct Settlement**: Offline `VBPRO-XXXX-XXXXXXXX-XXXXXXXX` keys let you sell via **Afdian / 面包多** (¥99, Alipay/WeChat Pay straight to a CN personal bank card) and **Paddle** ($29, Merchant of Record handling global VAT/tax) with zero backend server cost.

---

## Step 1: Build, Test, and Verify Release Artifacts

Run the full verification suite locally before tagging:

```bash
npm run verify
```

Confirm all four root release artifacts exist and match version `1.0.0`:
- `manifest.json` (`"id": "vaultbridge-ai"`, `"version": "1.0.0"`, `"minAppVersion": "1.5.0"`, `"isDesktopOnly": true`)
- `versions.json` (`{ "1.0.0": "1.5.0" }`)
- `main.js` (bundled CJS compatible with Obsidian Desktop Electron)
- `styles.css`
- `dist/obsidian-vaultbridge-ai-1.0.0.zip` (archive for manual installers & GitHub Release attachment)

---

## Step 2: Create the GitHub Release (Tag `1.0.0`!)

> **Important Obsidian Convention**: Obsidian's official plugin installer looks up release tags matching `manifest.json -> version` **verbatim without a leading `v`** (i.e., tag **`1.0.0`**, NOT `v1.0.0`!). If you also create `v1.0.0` for internal tracking, ensure the `1.0.0` tag exists for `obsidian-releases` review.

Attach the following **4 individual files** to the GitHub Release:
1. `manifest.json`
2. `main.js`
3. `styles.css`
4. `dist/obsidian-vaultbridge-ai-1.0.0.zip`

Example using GitHub CLI (`gh`):

```bash
git tag -a 1.0.0 -m "VaultBridge AI 1.0.0"
git push origin main --tags

gh release create 1.0.0 \
  manifest.json \
  main.js \
  styles.css \
  dist/obsidian-vaultbridge-ai-1.0.0.zip \
  --title "VaultBridge AI 1.0.0" \
  --notes "Initial release: Local LLM (Ollama/LM Studio) & Coding Plans (GLM-5.4/DeepSeek), built-in secret redaction, frontmatter auto-structurer, and optional Pro 127.0.0.1 localhost MCP bridge."
```

---

## Step 3: Submit PR to `obsidianmd/obsidian-releases`

1. Fork [https://github.com/obsidianmd/obsidian-releases](https://github.com/obsidianmd/obsidian-releases).
2. Edit **`community-plugins.json`** and append this entry at the **end of the array** (before the closing `]`):

```json
  {
    "id": "vaultbridge-ai",
    "name": "VaultBridge AI",
    "author": "VaultBridge Labs",
    "description": "Connect your vault to Ollama, LM Studio, GLM-5.4, and DeepSeek with built-in secret redaction and a localhost 127.0.0.1 MCP bridge for Cursor and Claude Desktop.",
    "repo": "amaduesCS/obsidian-vaultbridge-ai"
  }
```

3. Open a Pull Request titled **`Add plugin: VaultBridge AI`** using the official Obsidian plugin submission PR template.
4. Automated Validation Bot Checklist (already satisfied by this repo):
   - `id` does NOT contain `obsidian` or end with `-plugin` (`"vaultbridge-ai"`).
   - `name` does NOT contain `Obsidian` (`"VaultBridge AI"`).
   - `description` does NOT contain `Obsidian`, ends with `.`, and is under 250 characters.
   - `isDesktopOnly: true` is declared because the localhost MCP bridge uses Node `http`/`fs`/`crypto`.
   - `LICENSE` (MIT) and `README.md` exist at repo root.
   - Release tag `1.0.0` attaches `manifest.json`, `main.js`, and `styles.css`.
   - Zero telemetry, zero hidden network beacons, clean `onunload()` stopping the HTTP server.

---

## Step 4: Generate & Deliver Offline Pro License Keys (¥99 / $29)

VaultBridge AI validates Pro keys **100% offline** via SHA-256 checksum (`src/license.ts`). No activation backend or database is needed.

Generate a batch of 200 unique keys ready for **面包多 (Mianbaoduo) 卡密自动发货** or **爱发电 (Afdian)**:

```bash
node --input-type=module -e '
import { generateProLicenseKey } from "./src/license.ts";
for (let i = 1; i <= 200; i++) {
  console.log(generateProLicenseKey(`MBD-VBPRO-2026-${String(i).padStart(4, "0")}`, "2026"));
}
' > /tmp/vaultbridge-pro-keys-batch.txt
```

> **Security**: Never commit generated customer key batches to git! Keep `/tmp/vaultbridge-pro-keys-batch.txt` outside the repo and upload directly to your storefront's auto-delivery vault.

### Recommended Storefront Setup

| Channel | Audience & Settlement | Pricing | Setup Steps |
| :--- | :--- | :---: | :--- |
| **面包多 (mbd.pub)** | China (WeChat Pay / Alipay -> CN bank card) | **¥99** one-time | Create digital product -> enable **卡密自动发货** -> paste generated `VBPRO-...` keys |
| **爱发电 (afdian.com)** | China indie supporters (WeChat / Alipay) | **¥99** one-time | Create "VaultBridge AI Pro 永久离线激活码" product -> auto-deliver key on purchase |
| **Paddle (paddle.com)** | Global (Cards / PayPal / Apple Pay, MoR handles EU VAT) | **$29** one-time | Create one-time product -> attach license key pool or webhook calling `generateProLicenseKey(orderId, '2026')` |

---

## Step 5: Launch Channels & Positioning

- **Obsidian Forum Showcase** (`forum.obsidian.md/c/share-showcase`) & **r/ObsidianMD**: Highlight *"100% offline Ollama/LM Studio + automatic secret redaction + strict 127.0.0.1 MCP server for Cursor & Claude Desktop"*.
- **V2EX `/go/create` & `/go/obsidian` + 小红书 (Xiaohongshu)**: Highlight native **GLM-5.4 Coding Plan + DeepSeek** preset with automatic API-key redaction and one-time **¥99** offline Pro unlock (no monthly subscription).
- **Cursor / MCP Directories**: List `obsidian-vaultbridge-ai` on MCP server showcases emphasizing folder allowlists, `.obsidian/` blocking, and secret redaction.
