# Obsidian VaultBridge AI — Community Directory Submission & Monetization Guide

This playbook covers:
1. Publishing **VaultBridge AI** (`id: "vaultbridge-ai"`) to the official **Obsidian Community Directory** at [https://community.obsidian.md](https://community.obsidian.md).
2. Monetizing the optional **Pro Tier** (`$29` / `¥99` one-time offline SHA-256 key) via **Afdian (爱发电)**, **面包多 (Mianbaoduo)**, and **Paddle** — with **zero EU DSA marketplace trader address exposure** and **zero Stripe requirement**.

> **2026 Obsidian Submission Update**: As of May 2026, `obsidianmd/obsidian-releases` no longer accepts GitHub Pull Requests (`remove PR templates & validation actions`, May 15, 2026). It is now an automated hourly mirror of `https://community.obsidian.md/assets/community-plugins.json`. All new plugin submissions go directly through **[https://community.obsidian.md](https://community.obsidian.md)**.

---

## Step 1: Build, Lint (`eslint-plugin-obsidianmd`), Test, and Verify Release Artifacts

Run the full verification suite locally before publishing:

```bash
npm run verify
```

This runs:
- `npm run lint` — Official **`eslint-plugin-obsidianmd`** automated review rules (0 errors)
- `npm run build` — Strict TypeScript check + `esbuild` production CJS bundle (`main.js`)
- `npm run package` — Verifies `dist/obsidian-vaultbridge-ai-1.0.0.zip`
- `node --check main.js` — Syntax check on compiled bundle
- `npm test` — Full unit & live `127.0.0.1` MCP JSON-RPC integration suite

Confirm all root release artifacts exist and match version `1.0.0`:
- `manifest.json` (`"id": "vaultbridge-ai"`, `"version": "1.0.0"`, `"minAppVersion": "1.5.0"`, `"isDesktopOnly": true`)
- `versions.json` (`{ "1.0.0": "1.5.0" }`)
- `main.js` (bundled CJS compatible with Obsidian Desktop Electron)
- `styles.css`
- `LICENSE` (MIT) and `README.md` (with explicit Network & Pro Disclosures)

---

## Step 2: Verify the GitHub Release (Exact Tag `1.0.0`, No Leading `v`)

Obsidian's plugin installer looks up GitHub release tags matching `manifest.json -> version` **verbatim without a leading `v`** (tag **`1.0.0`**, NOT `v1.0.0`), with these individual binary assets uploaded directly to the release:
1. `manifest.json`
2. `main.js`
3. `styles.css`
4. `obsidian-vaultbridge-ai-1.0.0.zip` (optional convenience archive for manual installation)

---

## Step 3: Submit via Official Obsidian Community Portal (`community.obsidian.md`)

1. Open [https://community.obsidian.md](https://community.obsidian.md) and **Sign in** with your Obsidian account (`https://obsidian.md/account/`).
2. In your Community profile sidebar, click **Connect** under **GitHub** to verify ownership of `Shah-Limon/obsidian-vaultbridge-ai`.
3. Open **Plugins** in the sidebar and click **New plugin**.
4. Enter the repository URL:
   ```text
   https://github.com/Shah-Limon/obsidian-vaultbridge-ai
   ```
5. Review and agree to the Obsidian Developer Policies and click **Submit**.
6. Automated verification runs immediately against HEAD `manifest.json` + GitHub Release `1.0.0` + `eslint-plugin-obsidianmd` checks — once green, click **Publish**!

---

## Step 4: Generate & Deliver Offline Pro License Keys (`¥99` / `$29`)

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

### Storefront Channels

| Channel | Audience & Settlement | Pricing | Setup Steps |
| :--- | :--- | :---: | :--- |
| **面包多 (mbd.pub)** | China (WeChat Pay / Alipay -> CN bank card) | **¥99** one-time | Create digital product -> enable **卡密自动发货** -> paste generated `VBPRO-...` keys |
| **爱发电 (afdian.com)** | China indie supporters (WeChat / Alipay) | **¥99** one-time | Create "VaultBridge AI Pro 永久离线激活码" product -> auto-deliver key on purchase |
| **Paddle (paddle.com)** | Global (Cards / PayPal / Apple Pay, MoR handles EU VAT) | **$29** one-time | Create one-time product -> attach license key pool or webhook calling `generateProLicenseKey(orderId, '2026')` |

---

## Step 5: Launch Channels & Positioning

- **Obsidian Forum Showcase** (`forum.obsidian.md/c/share-showcase`) & **r/ObsidianMD**: Highlight *"100% offline Ollama/LM Studio + automatic secret redaction + strict 127.0.0.1 MCP server for Cursor & Claude Desktop"*.
- **V2EX `/go/create` & `/go/obsidian` + 小红书 (Xiaohongshu)**: Highlight local-first **Ollama / LM Studio / DeepSeek** support with automatic API-key redaction and one-time **¥99** offline Pro unlock (no monthly subscription).
- **Cursor / MCP Directories**: List `obsidian-vaultbridge-ai` on MCP server showcases emphasizing folder allowlists, config-dir blocking, and secret redaction.
