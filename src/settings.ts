/**
 * Obsidian VaultBridge AI — Plugin Settings Schema & Obsidian Settings Tab UI
 */

import { App, Notice, Plugin, PluginSettingTab, Setting } from 'obsidian';

import {
  BUILTIN_PROMPT_TEMPLATES,
  PROVIDER_PRESETS,
  type CustomPromptTemplate,
  type LlmProviderId,
} from './llm.ts';
import { STOREFRONT_URLS, validateProLicenseKey } from './license.ts';
import { buildMcpClientConfigs, DEFAULT_MCP_PORT } from './mcp-bridge.ts';

export interface VaultBridgeSettings {
  // LLM provider configuration (Free Core)
  provider: LlmProviderId;
  endpointUrl: string;
  model: string;
  apiKey: string;
  temperature: number;
  maxTokens: number;
  maxLinkedNotes: number;

  // Privacy, Redaction & Folder Access Policy (Free Core)
  zeroTelemetryMode: boolean;
  redactSecretsBeforeSend: boolean;
  redactLocalRequests: boolean;
  redactPii: boolean;
  allowedFolders: string[];
  excludedFolders: string[];

  // Pro Tier — Offline License Key (VBPRO-XXXX-XXXXXXXX-XXXXXXXX)
  proLicenseKey: string;

  // Pro Tier — Strictly 127.0.0.1 Localhost MCP Server
  mcpEnabled: boolean;
  mcpAutoStart: boolean;
  mcpPort: number;
  mcpDailyNotesFolder: string;
  mcpRedactSecrets: boolean;
  mcpAuthToken: string;

  // Pro Tier — Batch Auto-Linker & Semantic Index
  semanticIndexOutputPath: string;

  // Pro Tier — Custom Prompt Templates Library
  customPromptTemplates: CustomPromptTemplate[];
}

export const DEFAULT_SETTINGS: VaultBridgeSettings = {
  provider: 'ollama',
  endpointUrl: PROVIDER_PRESETS.ollama.endpointUrl,
  model: PROVIDER_PRESETS.ollama.defaultModel,
  apiKey: '',
  temperature: 0.3,
  maxTokens: 1400,
  maxLinkedNotes: 5,

  zeroTelemetryMode: true,
  redactSecretsBeforeSend: true,
  redactLocalRequests: false,
  redactPii: false,
  allowedFolders: [],
  excludedFolders: ['Private', 'Secrets', 'Templates'],

  proLicenseKey: '',

  mcpEnabled: false,
  mcpAutoStart: false,
  mcpPort: DEFAULT_MCP_PORT,
  mcpDailyNotesFolder: 'Daily',
  mcpRedactSecrets: true,
  mcpAuthToken: '',

  semanticIndexOutputPath: 'vaultbridge-index.json',

  customPromptTemplates: BUILTIN_PROMPT_TEMPLATES.filter((t) => t.isProCustom).map((t) => ({
    ...t,
  })),
};

export interface VaultBridgeSettingsHost {
  settings: VaultBridgeSettings;
  saveSettings(): Promise<void>;
  restartMcpIfRunning(): Promise<void>;
  startMcpServer(): Promise<void>;
  stopMcpServer(): Promise<void>;
  isMcpRunning(): boolean;
  updateStatusBar(): void;
}

function parseFolderLines(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim().replace(/^\/+|\/+$/g, ''))
    .filter(Boolean);
}

export class VaultBridgeSettingTab extends PluginSettingTab {
  private readonly host: VaultBridgeSettingsHost;

  constructor(app: App, plugin: Plugin & VaultBridgeSettingsHost) {
    super(app, plugin);
    this.host = plugin;
  }

  public display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass('vaultbridge-settings');

    const license = validateProLicenseKey(this.host.settings.proLicenseKey);

    containerEl.createEl('h2', { text: 'VaultBridge AI — Local LLM & 127.0.0.1 MCP Bridge' });

    const banner = containerEl.createDiv({ cls: 'vaultbridge-tier-banner' });
    banner.createEl('strong', {
      text: license.valid
        ? `Pro Unlocked (Edition ${license.edition}) — Offline Verified`
        : 'Free Core Active — 100% Local-First & Zero Telemetry',
    });
    banner.createEl('p', {
      text: license.valid
        ? 'Localhost 127.0.0.1 MCP Server, Batch Auto-Linker & Semantic Index JSON Export, and Custom Prompt Templates are unlocked.'
        : 'Free Core includes Local/Remote LLM Chat & Summarizer, Frontmatter Auto-Structurer, Secret Redaction, and Folder Exclusions. Unlock Pro ($29 / ¥99 one-time offline key) for the 127.0.0.1 MCP Server, Batch Auto-Linker, and Custom Prompt Library.',
    });

    /* --------------------- Section 1: LLM Provider --------------------- */
    containerEl.createEl('h3', { text: '1. LLM Provider & Coding Plan (Free Core)' });

    new Setting(containerEl)
      .setName('Provider Preset')
      .setDesc('Choose Ollama or LM Studio for 100% offline local inference, or GLM-5.4 / DeepSeek / OpenAI-compatible APIs.')
      .addDropdown((dd) => {
        for (const preset of Object.values(PROVIDER_PRESETS)) {
          dd.addOption(preset.id, preset.label);
        }
        dd.setValue(this.host.settings.provider);
        dd.onChange(async (value) => {
          const id = value as LlmProviderId;
          const preset = PROVIDER_PRESETS[id];
          this.host.settings.provider = id;
          this.host.settings.endpointUrl = preset.endpointUrl;
          this.host.settings.model = preset.defaultModel;
          if (!preset.isLocalDefault && this.host.settings.zeroTelemetryMode) {
            new Notice(
              'Note: Zero-Telemetry Local-Only Lock is currently enabled. Disable it below to call remote APIs like GLM-5.4 or DeepSeek.',
            );
          }
          await this.host.saveSettings();
          this.host.updateStatusBar();
          this.display();
        });
      });

    new Setting(containerEl)
      .setName('Chat Completions Endpoint URL')
      .setDesc('OpenAI-compatible /v1/chat/completions URL (e.g. http://127.0.0.1:11434/v1/chat/completions or https://open.bigmodel.cn/api/paas/v4/chat/completions).')
      .addText((text) =>
        text
          .setPlaceholder(PROVIDER_PRESETS.ollama.endpointUrl)
          .setValue(this.host.settings.endpointUrl)
          .onChange(async (value) => {
            this.host.settings.endpointUrl = value.trim();
            await this.host.saveSettings();
            this.host.updateStatusBar();
          }),
      );

    new Setting(containerEl)
      .setName('Model Name')
      .setDesc('Examples: qwen2.5:14b, llama3.2, glm-5.4, deepseek-chat, gpt-4o-mini.')
      .addText((text) =>
        text
          .setPlaceholder('qwen2.5:14b')
          .setValue(this.host.settings.model)
          .onChange(async (value) => {
            this.host.settings.model = value.trim();
            await this.host.saveSettings();
            this.host.updateStatusBar();
          }),
      );

    new Setting(containerEl)
      .setName('API Key (Optional for Ollama / LM Studio)')
      .setDesc('Stored locally in your vault plugin data.json. Never logged or transmitted outside your configured provider.')
      .addText((text) => {
        text.inputEl.type = 'password';
        text
          .setPlaceholder('Leave blank for local Ollama / LM Studio')
          .setValue(this.host.settings.apiKey)
          .onChange(async (value) => {
            this.host.settings.apiKey = value.trim();
            await this.host.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName('Max Linked Notes Context')
      .setDesc('Number of [[wikilinked]] notes attached when summarizing or chatting over the active note.')
      .addSlider((slider) =>
        slider
          .setLimits(0, 15, 1)
          .setValue(this.host.settings.maxLinkedNotes)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.host.settings.maxLinkedNotes = value;
            await this.host.saveSettings();
          }),
      );

    /* ---------------- Section 2: Privacy & Secret Shield ---------------- */
    containerEl.createEl('h3', { text: '2. Zero-Telemetry Privacy, Secret Redaction & Folder Guard' });

    new Setting(containerEl)
      .setName('Zero-Telemetry Local-Only Lock')
      .setDesc('Hard-block any outbound LLM call to non-loopback endpoints. Keep ON for air-gapped Ollama/LM Studio workflows; turn OFF to use GLM-5.4 / DeepSeek.')
      .addToggle((toggle) =>
        toggle.setValue(this.host.settings.zeroTelemetryMode).onChange(async (value) => {
          this.host.settings.zeroTelemetryMode = value;
          await this.host.saveSettings();
          this.host.updateStatusBar();
        }),
      );

    new Setting(containerEl)
      .setName('Auto-Redact Secrets Before Remote LLM Calls')
      .setDesc('Automatically strips OpenAI, Zhipu GLM, Anthropic, GitHub, AWS, Stripe, JWT, PEM private keys & DB URIs before sending note text to remote endpoints.')
      .addToggle((toggle) =>
        toggle.setValue(this.host.settings.redactSecretsBeforeSend).onChange(async (value) => {
          this.host.settings.redactSecretsBeforeSend = value;
          await this.host.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Also Redact PII (Emails, +86/Intl Phones, Private IPs)')
      .setDesc('Optional stricter redaction mode for personal journals or client meeting notes.')
      .addToggle((toggle) =>
        toggle.setValue(this.host.settings.redactPii).onChange(async (value) => {
          this.host.settings.redactPii = value;
          await this.host.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Allowed Folders Allowlist (Optional)')
      .setDesc('One folder per line. When non-empty, ONLY notes inside these folders are accessible to AI context, Semantic Index, and the MCP bridge.')
      .addTextArea((area) => {
        area
          .setPlaceholder('Projects\nKnowledge\nDaily')
          .setValue(this.host.settings.allowedFolders.join('\n'))
          .onChange(async (value) => {
            this.host.settings.allowedFolders = parseFolderLines(value);
            await this.host.saveSettings();
            await this.host.restartMcpIfRunning();
          });
        area.inputEl.rows = 3;
      });

    new Setting(containerEl)
      .setName('Excluded Folders Denylist')
      .setDesc('One folder per line. Always denied (denylist overrides allowlist). .obsidian/, .git/, and .trash/ are unconditionally blocked.')
      .addTextArea((area) => {
        area
          .setPlaceholder('Private\nSecrets\nTemplates')
          .setValue(this.host.settings.excludedFolders.join('\n'))
          .onChange(async (value) => {
            this.host.settings.excludedFolders = parseFolderLines(value);
            await this.host.saveSettings();
            await this.host.restartMcpIfRunning();
          });
        area.inputEl.rows = 3;
      });

    /* -------------- Section 3: Offline Pro License Key -------------- */
    containerEl.createEl('h3', { text: '3. VaultBridge AI Pro — Offline License ($29 / ¥99 One-Time)' });

    new Setting(containerEl)
      .setName('Offline Pro License Key')
      .setDesc(
        license.valid
          ? `Active Pro key (${license.edition}). Verified 100% offline via SHA-256 checksum.`
          : 'Enter your VBPRO-XXXX-XXXXXXXX-XXXXXXXX key (zero license server, 100% offline verification).',
      )
      .addText((text) =>
        text
          .setPlaceholder('VBPRO-2026-XXXXXXXX-XXXXXXXX')
          .setValue(this.host.settings.proLicenseKey)
          .onChange(async (value) => {
            this.host.settings.proLicenseKey = value.trim();
            await this.host.saveSettings();
            this.host.updateStatusBar();
          }),
      )
      .addButton((btn) =>
        btn.setButtonText('Verify Offline').onClick(async () => {
          const check = validateProLicenseKey(this.host.settings.proLicenseKey);
          if (check.valid) {
            this.host.settings.proLicenseKey = check.normalizedKey ?? this.host.settings.proLicenseKey;
            await this.host.saveSettings();
            new Notice(`VaultBridge AI Pro unlocked! (Edition ${check.edition})`);
            this.display();
          } else {
            new Notice(`Invalid Pro key: ${check.reason ?? 'Check formatting.'}`);
          }
        }),
      );

    if (!license.valid) {
      const linksDiv = containerEl.createDiv({ cls: 'vaultbridge-storefront-links' });
      linksDiv.createSpan({ text: 'Get a lifetime offline Pro key: ' });
      const a1 = linksDiv.createEl('a', { text: '爱发电 Afdian (¥99)', href: STOREFRONT_URLS.afdian });
      a1.setAttr('target', '_blank');
      linksDiv.createSpan({ text: ' · ' });
      const a2 = linksDiv.createEl('a', { text: '面包多 MBD (¥99)', href: STOREFRONT_URLS.mianbaoduo });
      a2.setAttr('target', '_blank');
      linksDiv.createSpan({ text: ' · ' });
      const a3 = linksDiv.createEl('a', { text: 'Global Checkout ($29)', href: STOREFRONT_URLS.global });
      a3.setAttr('target', '_blank');
    }

    /* -------------- Section 4: Localhost 127.0.0.1 MCP Bridge -------------- */
    containerEl.createEl('h3', { text: '4. Localhost 127.0.0.1 MCP / JSON-RPC Vault Bridge (Pro)' });

    new Setting(containerEl)
      .setName('MCP Server Status')
      .setDesc(
        this.host.isMcpRunning()
          ? `Running strictly on http://127.0.0.1:${this.host.settings.mcpPort}/mcp`
          : 'Stopped. Exposes vault_search, vault_read_note, vault_append_daily, and vault_backlinks exclusively on 127.0.0.1.',
      )
      .addButton((btn) =>
        btn
          .setButtonText(this.host.isMcpRunning() ? 'Stop MCP Server' : 'Start MCP Server')
          .setCta()
          .onClick(async () => {
            if (this.host.isMcpRunning()) {
              await this.host.stopMcpServer();
            } else {
              await this.host.startMcpServer();
            }
            this.display();
          }),
      );

    new Setting(containerEl)
      .setName('Auto-Start 127.0.0.1 MCP Bridge on Vault Open (Pro)')
      .setDesc('Automatically start the localhost MCP server when Obsidian opens this vault.')
      .addToggle((toggle) =>
        toggle.setValue(this.host.settings.mcpAutoStart).onChange(async (value) => {
          this.host.settings.mcpAutoStart = value;
          await this.host.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Localhost Port (Bound Strictly to 127.0.0.1)')
      .setDesc('Default: 27124. Never exposed to 0.0.0.0 or LAN.')
      .addText((text) =>
        text
          .setPlaceholder(String(DEFAULT_MCP_PORT))
          .setValue(String(this.host.settings.mcpPort))
          .onChange(async (value) => {
            const parsed = Number.parseInt(value, 10);
            if (!Number.isNaN(parsed) && parsed >= 1024 && parsed <= 65535) {
              this.host.settings.mcpPort = parsed;
              await this.host.saveSettings();
              await this.host.restartMcpIfRunning();
            }
          }),
      );

    new Setting(containerEl)
      .setName('Daily Notes Folder for vault_append_daily')
      .setDesc('Relative vault folder where MCP agents append YYYY-MM-DD.md daily entries.')
      .addText((text) =>
        text
          .setPlaceholder('Daily')
          .setValue(this.host.settings.mcpDailyNotesFolder)
          .onChange(async (value) => {
            this.host.settings.mcpDailyNotesFolder = value.trim() || 'Daily';
            await this.host.saveSettings();
            await this.host.restartMcpIfRunning();
          }),
      );

    new Setting(containerEl)
      .setName('Optional Local Bearer Auth Token')
      .setDesc('If set, Cursor / Claude Desktop / local scripts must pass Authorization: Bearer <token>.')
      .addText((text) => {
        text.inputEl.type = 'password';
        text
          .setPlaceholder('Optional shared secret for local clients')
          .setValue(this.host.settings.mcpAuthToken)
          .onChange(async (value) => {
            this.host.settings.mcpAuthToken = value.trim();
            await this.host.saveSettings();
            await this.host.restartMcpIfRunning();
          });
      });

    new Setting(containerEl)
      .setName('Redact Secrets in MCP Tool Responses')
      .setDesc('Recommended ON: strips API keys, private keys, and DB passwords before returning vault excerpts to external MCP agents.')
      .addToggle((toggle) =>
        toggle.setValue(this.host.settings.mcpRedactSecrets).onChange(async (value) => {
          this.host.settings.mcpRedactSecrets = value;
          await this.host.saveSettings();
          await this.host.restartMcpIfRunning();
        }),
      );

    const snippets = buildMcpClientConfigs(
      this.host.settings.mcpPort,
      this.host.settings.mcpAuthToken,
    );
    new Setting(containerEl)
      .setName('Copy Client MCP Config')
      .setDesc(`Endpoint: ${snippets.endpoint}`)
      .addButton((btn) =>
        btn.setButtonText('Copy Cursor Config').onClick(async () => {
          await navigator.clipboard.writeText(snippets.cursorJson);
          new Notice('Copied Cursor MCP JSON config to clipboard.');
        }),
      )
      .addButton((btn) =>
        btn.setButtonText('Copy Claude Desktop Config').onClick(async () => {
          await navigator.clipboard.writeText(snippets.claudeDesktopJson);
          new Notice('Copied Claude Desktop MCP JSON config to clipboard.');
        }),
      );

    /* -------------- Section 5: Batch Auto-Linker & Templates -------------- */
    containerEl.createEl('h3', { text: '5. Batch Semantic Index & Custom Prompt Templates (Pro)' });

    new Setting(containerEl)
      .setName('Semantic Index Export Path')
      .setDesc('Vault-relative JSON filename exported by "Export Semantic Vault Index JSON (Pro)".')
      .addText((text) =>
        text
          .setPlaceholder('vaultbridge-index.json')
          .setValue(this.host.settings.semanticIndexOutputPath)
          .onChange(async (value) => {
            this.host.settings.semanticIndexOutputPath = value.trim() || 'vaultbridge-index.json';
            await this.host.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName('Custom Prompt Templates (JSON)')
      .setDesc('Pro library of reusable templates supporting {{title}}, {{path}}, {{note}}, {{linked_notes}}, {{tags}}, {{date}}, and {{selection}}.')
      .addTextArea((area) => {
        area
          .setValue(JSON.stringify(this.host.settings.customPromptTemplates, null, 2))
          .onChange(async (value) => {
            try {
              const parsed = JSON.parse(value) as CustomPromptTemplate[];
              if (Array.isArray(parsed)) {
                this.host.settings.customPromptTemplates = parsed.map((tpl) => ({
                  ...tpl,
                  isProCustom: true,
                }));
                await this.host.saveSettings();
              }
            } catch {
              // Ignore incomplete JSON while typing
            }
          });
        area.inputEl.rows = 8;
        area.inputEl.addClass('vaultbridge-mono-textarea');
      });
  }
}
