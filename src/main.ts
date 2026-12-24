/**
 * Obsidian VaultBridge AI — Main Plugin Entry Point
 *
 * Free Core:
 *  - Local & Coding-Plan LLM Chat / Summarize / Tagger over active note + [[linked notes]]
 *  - Markdown YAML Frontmatter Auto-Structurer
 *  - Zero-Telemetry Local-Only Privacy Lock & Secret Redaction
 *  - Explicit Folder Allowlist & Denylist Guard
 *
 * Pro Tier (Offline SHA-256 Checksum Key VBPRO-XXXX-XXXXXXXX-XXXXXXXX):
 *  - Strictly 127.0.0.1 Localhost MCP / JSON-RPC Server for Cursor, Claude Desktop & Antigravity
 *  - Batch Vault Auto-Linker & Semantic Index JSON Export
 *  - Custom Prompt Templates Library
 */

import {
  App,
  FileSystemAdapter,
  FuzzySuggestModal,
  MarkdownView,
  Modal,
  Notice,
  Plugin,
  TFile,
  normalizePath,
  requestUrl,
} from 'obsidian';

import {
  BUILTIN_PROMPT_TEMPLATES,
  PROVIDER_PRESETS,
  VaultBridgeLlmClient,
  type CustomPromptTemplate,
  type LlmChatResult,
  type NoteContextItem,
} from './llm.ts';
import {
  assertProLicense,
  isProUnlocked,
  ProLicenseRequiredError,
  STOREFRONT_URLS,
  validateProLicenseKey,
} from './license.ts';
import { buildMcpClientConfigs, VaultBridgeMcpServer } from './mcp-bridge.ts';
import { detectSecrets, isLocalEndpoint } from './redactor.ts';
import {
  DEFAULT_SETTINGS,
  VaultBridgeSettingTab,
  type VaultBridgeSettings,
  type VaultBridgeSettingsHost,
} from './settings.ts';
import {
  applyAutoLinks,
  buildSemanticIndex,
  checkVaultRelativePath,
  deriveNoteTitle,
  extractLinks,
  mergeFrontmatter,
  parseFrontmatter,
  type AutoLinkTarget,
  type VaultAccessPolicy,
  type VaultNoteRecord,
} from './vault-ops.ts';

class VaultBridgeChatModal extends Modal {
  private readonly plugin: VaultBridgePlugin;
  private readonly activeFile: TFile;
  private readonly activeContent: string;
  private readonly linkedNotes: NoteContextItem[];

  constructor(
    app: App,
    plugin: VaultBridgePlugin,
    activeFile: TFile,
    activeContent: string,
    linkedNotes: NoteContextItem[],
  ) {
    super(app);
    this.plugin = plugin;
    this.activeFile = activeFile;
    this.activeContent = activeContent;
    this.linkedNotes = linkedNotes;
  }

  public onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('vaultbridge-modal');

    const title = deriveNoteTitle(this.activeFile.path, this.activeContent);
    const isLocal = isLocalEndpoint(this.plugin.settings.endpointUrl);
    const secretCount = detectSecrets(this.activeContent, {
      includePii: this.plugin.settings.redactPii,
    }).length;

    contentEl.createEl('h3', { text: `VaultBridge AI — ${title}` });

    const metaBar = contentEl.createDiv({ cls: 'vaultbridge-meta-bar' });
    metaBar.createSpan({
      cls: 'vaultbridge-badge',
      text: `${this.plugin.settings.provider.toUpperCase()} · ${this.plugin.settings.model}`,
    });
    metaBar.createSpan({
      cls: 'vaultbridge-badge',
      text: `Linked notes: ${this.linkedNotes.length}`,
    });
    metaBar.createSpan({
      cls: isLocal ? 'vaultbridge-badge vaultbridge-badge-local' : 'vaultbridge-badge vaultbridge-badge-shield',
      text: isLocal
        ? '100% Local Loopback'
        : secretCount > 0
          ? `Secret Shield: ${secretCount} finding(s) will redact`
          : 'Secret Shield: Clean',
    });

    const promptInput = contentEl.createEl('textarea', {
      cls: 'vaultbridge-prompt-input',
      attr: {
        rows: '4',
        placeholder:
          'Ask a question over this note + linked notes (e.g. "Synthesize key risks and open action items")...',
      },
    });

    const controls = contentEl.createDiv({ cls: 'vaultbridge-actions' });
    const askBtn = controls.createEl('button', { text: 'Ask LLM', cls: 'mod-cta' });
    const summarizeBtn = controls.createEl('button', { text: 'Summarize note + links' });
    const copyBtn = controls.createEl('button', { text: 'Copy output' });
    const insertBtn = controls.createEl('button', { text: 'Insert callout into note' });
    copyBtn.disabled = true;
    insertBtn.disabled = true;

    const statusEl = contentEl.createDiv({ cls: 'vaultbridge-status-text' });
    const outputEl = contentEl.createEl('pre', { cls: 'vaultbridge-output' });
    let lastResult: LlmChatResult | null = null;

    const runAction = async (fn: () => Promise<LlmChatResult>): Promise<void> => {
      askBtn.disabled = true;
      summarizeBtn.disabled = true;
      statusEl.setText('Contacting configured LLM endpoint...');
      outputEl.setText('');
      try {
        lastResult = await fn();
        outputEl.setText(lastResult.content);
        const shieldNote =
          lastResult.redactedSecretCount > 0
            ? ` · Shielded ${lastResult.redactedSecretCount} secret(s)`
            : '';
        statusEl.setText(
          `Done (${lastResult.model} · ${lastResult.isLocal ? 'Local' : 'Remote'}${shieldNote})`,
        );
        copyBtn.disabled = false;
        insertBtn.disabled = false;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        statusEl.setText(`Error: ${msg}`);
        new Notice(`VaultBridge AI: ${msg}`);
      } finally {
        askBtn.disabled = false;
        summarizeBtn.disabled = false;
      }
    };

    const activeCtx: NoteContextItem = {
      path: this.activeFile.path,
      title,
      content: this.activeContent,
    };

    askBtn.addEventListener('click', () => {
      const q = promptInput.value.trim();
      if (!q) {
        new Notice('Enter a question first.');
        return;
      }
      void runAction(() =>
        this.plugin.createLlmClient().askOverNoteContext(q, activeCtx, this.linkedNotes),
      );
    });

    summarizeBtn.addEventListener('click', () => {
      void runAction(() =>
        this.plugin.createLlmClient().summarizeActiveNote(activeCtx, this.linkedNotes),
      );
    });

    copyBtn.addEventListener('click', () => {
      if (!lastResult) return;
      void navigator.clipboard.writeText(lastResult.content).then(() => {
        new Notice('Copied VaultBridge AI output to clipboard.');
      });
    });

    insertBtn.addEventListener('click', () => {
      if (!lastResult) return;
      const resultSnapshot = lastResult;
      const calloutLines = resultSnapshot.content
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
      const block = `\n\n> [!summary] VaultBridge AI (${resultSnapshot.model})\n${calloutLines}\n`;
      void this.app.vault.append(this.activeFile, block).then(() => {
        new Notice(`Inserted VaultBridge summary into ${this.activeFile.basename}.`);
        this.close();
      });
    });
  }

  public onClose(): void {
    this.contentEl.empty();
  }
}

class ProUpgradeModal extends Modal {
  private readonly plugin: VaultBridgePlugin;
  private readonly featureName: string;

  constructor(app: App, plugin: VaultBridgePlugin, featureName: string) {
    super(app);
    this.plugin = plugin;
    this.featureName = featureName;
  }

  public onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('vaultbridge-modal');

    contentEl.createEl('h3', { text: 'Unlock VaultBridge AI Pro (Offline Key)' });
    contentEl.createEl('p', {
      text: `"${this.featureName}" is part of VaultBridge AI Pro ($29 / ¥99 one-time, verified 100% offline with zero telemetry):`,
    });

    const list = contentEl.createEl('ul');
    list.createEl('li', {
      text: 'Strictly 127.0.0.1 Localhost MCP Server (vault_search, vault_read_note, vault_append_daily, vault_backlinks) for Cursor, Claude Desktop & Antigravity',
    });
    list.createEl('li', {
      text: 'Batch Vault Auto-Linker & Semantic Index JSON Export (vaultbridge-index.json)',
    });
    list.createEl('li', {
      text: 'Custom Prompt Templates Library with {{note}}, {{linked_notes}}, {{tags}}, {{selection}}',
    });

    const links = contentEl.createDiv({ cls: 'vaultbridge-storefront-links' });
    const a1 = links.createEl('a', { text: '爱发电 Afdian (¥99)', href: STOREFRONT_URLS.afdian });
    a1.setAttr('target', '_blank');
    links.createSpan({ text: ' · ' });
    const a2 = links.createEl('a', { text: '面包多 MBD (¥99)', href: STOREFRONT_URLS.mianbaoduo });
    a2.setAttr('target', '_blank');
    links.createSpan({ text: ' · ' });
    const a3 = links.createEl('a', { text: 'Global Pro ($29)', href: STOREFRONT_URLS.global });
    a3.setAttr('target', '_blank');

    const inputRow = contentEl.createDiv({ cls: 'vaultbridge-license-row' });
    const input = inputRow.createEl('input', {
      type: 'text',
      placeholder: 'VBPRO-2026-XXXXXXXX-XXXXXXXX',
      value: this.plugin.settings.proLicenseKey,
    });
    const activateBtn = inputRow.createEl('button', {
      text: 'Activate offline key',
      cls: 'mod-cta',
    });

    activateBtn.addEventListener('click', () => {
      const result = validateProLicenseKey(input.value);
      if (!result.valid) {
        new Notice(`Invalid key: ${result.reason ?? 'Check key format.'}`);
        return;
      }
      this.plugin.settings.proLicenseKey = result.normalizedKey ?? input.value.trim().toUpperCase();
      void this.plugin.saveSettings().then(() => {
        this.plugin.updateStatusBar();
        new Notice(`VaultBridge AI Pro activated! (Edition ${result.edition})`);
        this.close();
      });
    });
  }

  public onClose(): void {
    this.contentEl.empty();
  }
}

class PromptTemplatePickerModal extends FuzzySuggestModal<CustomPromptTemplate> {
  private readonly templates: CustomPromptTemplate[];
  private readonly onChoose: (tpl: CustomPromptTemplate) => void;

  constructor(
    app: App,
    templates: CustomPromptTemplate[],
    onChoose: (tpl: CustomPromptTemplate) => void,
  ) {
    super(app);
    this.templates = templates;
    this.onChoose = onChoose;
    this.setPlaceholder('Select a VaultBridge AI prompt template...');
  }

  public getItems(): CustomPromptTemplate[] {
    return this.templates;
  }

  public getItemText(item: CustomPromptTemplate): string {
    return `${item.name} — ${item.description}`;
  }

  public onChooseItem(item: CustomPromptTemplate): void {
    this.onChoose(item);
  }
}

export default class VaultBridgePlugin extends Plugin implements VaultBridgeSettingsHost {
  public settings: VaultBridgeSettings = { ...DEFAULT_SETTINGS };
  private mcpServer: VaultBridgeMcpServer | null = null;
  private statusBarEl: HTMLElement | null = null;

  public async onload(): Promise<void> {
    await this.loadSettings();

    this.addSettingTab(new VaultBridgeSettingTab(this.app, this));

    this.addRibbonIcon('brain-circuit', 'VaultBridge AI assistant', () => {
      void this.openAssistantForActiveNote();
    });

    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass('vaultbridge-status-bar');
    this.updateStatusBar();

    /* -------------------- Free Core Commands -------------------- */
    this.addCommand({
      id: 'open-assistant',
      name: 'Open AI chat over active note and linked notes',
      callback: () => {
        void this.openAssistantForActiveNote();
      },
    });

    this.addCommand({
      id: 'summarize-active-note',
      name: 'Summarize active note and linked context',
      callback: () => {
        void this.summarizeActiveNoteCommand();
      },
    });

    this.addCommand({
      id: 'auto-tag-and-frontmatter',
      name: 'Auto-structure YAML frontmatter and tags for active note',
      callback: () => {
        void this.autoStructureFrontmatterCommand();
      },
    });

    this.addCommand({
      id: 'preview-secret-redaction',
      name: 'Scan active note for secrets',
      callback: () => {
        void this.scanActiveNoteForSecretsCommand();
      },
    });

    this.addCommand({
      id: 'toggle-zero-telemetry',
      name: 'Toggle zero-telemetry local-only privacy mode',
      callback: async () => {
        this.settings.zeroTelemetryMode = !this.settings.zeroTelemetryMode;
        await this.saveSettings();
        this.updateStatusBar();
        new Notice(
          this.settings.zeroTelemetryMode
            ? 'Zero-telemetry local-only lock enabled (remote endpoints blocked).'
            : 'Zero-telemetry local-only lock disabled (remote endpoints allowed with secret redaction).',
        );
      },
    });

    /* ----------------------- Pro Commands ----------------------- */
    this.addCommand({
      id: 'toggle-mcp-server',
      name: 'Start or stop localhost 127.0.0.1 MCP server (Pro)',
      callback: () => {
        if (this.isMcpRunning()) {
          void this.stopMcpServer();
        } else {
          void this.startMcpServer();
        }
      },
    });

    this.addCommand({
      id: 'copy-mcp-config',
      name: 'Copy Cursor / Claude Desktop MCP config JSON (Pro)',
      callback: async () => {
        if (!this.ensureProOrPrompt('Localhost 127.0.0.1 MCP Server Config')) return;
        const configs = buildMcpClientConfigs(this.settings.mcpPort, this.settings.mcpAuthToken);
        await navigator.clipboard.writeText(configs.cursorJson);
        new Notice(`Copied Cursor MCP config for ${configs.endpoint}`);
      },
    });

    this.addCommand({
      id: 'run-custom-prompt',
      name: 'Run custom prompt template on active note (Pro)',
      callback: () => {
        void this.runCustomPromptTemplateCommand();
      },
    });

    this.addCommand({
      id: 'export-semantic-index',
      name: 'Export semantic vault index JSON (Pro)',
      callback: () => {
        void this.exportSemanticIndexCommand();
      },
    });

    this.addCommand({
      id: 'batch-auto-link',
      name: 'Batch auto-link unlinked note mentions across vault (Pro)',
      callback: () => {
        void this.batchAutoLinkVaultCommand();
      },
    });

    // Optional Pro auto-start of strictly 127.0.0.1 MCP server
    if (this.settings.mcpAutoStart && isProUnlocked(this.settings.proLicenseKey)) {
      this.app.workspace.onLayoutReady(() => {
        void this.startMcpServer();
      });
    }
  }

  public onunload(): void {
    if (this.mcpServer) {
      void this.mcpServer.stop();
      this.mcpServer = null;
    }
  }

  public async loadSettings(): Promise<void> {
    const saved = (await this.loadData()) as Partial<VaultBridgeSettings> | null;
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(saved ?? {}),
      allowedFolders: Array.isArray(saved?.allowedFolders)
        ? saved.allowedFolders
        : [...DEFAULT_SETTINGS.allowedFolders],
      excludedFolders: Array.isArray(saved?.excludedFolders)
        ? saved.excludedFolders
        : [...DEFAULT_SETTINGS.excludedFolders],
      customPromptTemplates: Array.isArray(saved?.customPromptTemplates)
        ? saved.customPromptTemplates
        : [...DEFAULT_SETTINGS.customPromptTemplates],
    };
  }

  public async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  public getAccessPolicy(): VaultAccessPolicy {
    return {
      allowedFolders: this.settings.allowedFolders,
      excludedFolders: this.settings.excludedFolders,
      configDir: this.app.vault.configDir,
    };
  }

  public createLlmClient(): VaultBridgeLlmClient {
    return new VaultBridgeLlmClient(
      {
        provider: this.settings.provider,
        endpointUrl: this.settings.endpointUrl,
        model: this.settings.model,
        apiKey: this.settings.apiKey,
        temperature: this.settings.temperature,
        maxTokens: this.settings.maxTokens,
        zeroTelemetryMode: this.settings.zeroTelemetryMode,
        redactSecretsBeforeSend: this.settings.redactSecretsBeforeSend,
        redactLocalRequests: this.settings.redactLocalRequests,
        redactPii: this.settings.redactPii,
        licenseKey: this.settings.proLicenseKey,
      },
      async (input, init) => {
        const rawHeaders = init?.headers as Record<string, string> | undefined;
        const res = await requestUrl({
          url: String(input),
          method: init?.method ?? 'POST',
          headers: rawHeaders,
          body: typeof init?.body === 'string' ? init.body : undefined,
          throw: false,
        });
        return {
          ok: res.status >= 200 && res.status < 300,
          status: res.status,
          statusText: String(res.status),
          text: () => Promise.resolve(res.text),
        };
      },
    );
  }

  public isMcpRunning(): boolean {
    return this.mcpServer !== null && this.mcpServer.isRunning();
  }

  public updateStatusBar(): void {
    if (!this.statusBarEl) return;
    const providerLabel = PROVIDER_PRESETS[this.settings.provider]?.id ?? this.settings.provider;
    const localTag = this.settings.zeroTelemetryMode ? 'Local-Lock' : 'Shield';
    const mcpTag = this.isMcpRunning() ? ` · MCP 127.0.0.1:${this.mcpServer?.getPort()}` : '';
    this.statusBarEl.setText(`VaultBridge [${providerLabel} · ${localTag}${mcpTag}]`);
  }

  private getVaultBasePath(): string {
    const adapter = this.app.vault.adapter;
    if (adapter instanceof FileSystemAdapter) {
      return adapter.getBasePath();
    }
    throw new Error('Localhost MCP Server requires Obsidian Desktop FileSystemAdapter.');
  }

  private ensureProOrPrompt(featureLabel: string): boolean {
    try {
      assertProLicense(this.settings.proLicenseKey, featureLabel);
      return true;
    } catch (err) {
      if (err instanceof ProLicenseRequiredError) {
        new ProUpgradeModal(this.app, this, featureLabel).open();
        return false;
      }
      throw err;
    }
  }

  public async startMcpServer(): Promise<void> {
    if (!this.ensureProOrPrompt('Localhost 127.0.0.1 MCP Server')) return;

    try {
      const vaultRoot = this.getVaultBasePath();
      if (this.mcpServer) {
        await this.mcpServer.stop();
      }
      this.mcpServer = new VaultBridgeMcpServer({
        vaultRoot,
        licenseKey: this.settings.proLicenseKey,
        host: '127.0.0.1',
        port: this.settings.mcpPort,
        allowedFolders: this.settings.allowedFolders,
        excludedFolders: this.settings.excludedFolders,
        dailyNotesFolder: this.settings.mcpDailyNotesFolder,
        redactSecrets: this.settings.mcpRedactSecrets,
        redactPii: this.settings.redactPii,
        authToken: this.settings.mcpAuthToken,
      });
      const started = await this.mcpServer.start();
      this.settings.mcpEnabled = true;
      await this.saveSettings();
      this.updateStatusBar();
      new Notice(`VaultBridge MCP Server running strictly on ${started.url}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      new Notice(`Failed to start VaultBridge MCP Server: ${msg}`);
    }
  }

  public async stopMcpServer(): Promise<void> {
    if (this.mcpServer) {
      await this.mcpServer.stop();
      this.mcpServer = null;
    }
    this.settings.mcpEnabled = false;
    await this.saveSettings();
    this.updateStatusBar();
    new Notice('VaultBridge MCP server stopped.');
  }

  public async restartMcpIfRunning(): Promise<void> {
    if (this.isMcpRunning()) {
      await this.stopMcpServer();
      await this.startMcpServer();
    }
  }

  private async gatherActiveAndLinkedNotes(): Promise<{
    file: TFile;
    content: string;
    linked: NoteContextItem[];
  } | null> {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const file = view?.file ?? this.app.workspace.getActiveFile();
    if (!file) {
      new Notice('Open a Markdown note first.');
      return null;
    }

    const policy = this.getAccessPolicy();
    const check = checkVaultRelativePath(file.path, policy);
    if (!check.allowed) {
      new Notice(`VaultBridge blocked "${file.path}": ${check.reason}`);
      return null;
    }

    const content = await this.app.vault.read(file);
    const linkNames = extractLinks(content).slice(0, this.settings.maxLinkedNotes);
    const linked: NoteContextItem[] = [];
    const seen = new Set<string>([file.path]);

    for (const linkName of linkNames) {
      const target = this.app.metadataCache.getFirstLinkpathDest(linkName, file.path);
      if (!target || seen.has(target.path)) continue;
      const targetCheck = checkVaultRelativePath(target.path, policy);
      if (!targetCheck.allowed) continue;
      seen.add(target.path);
      const targetContent = await this.app.vault.cachedRead(target);
      linked.push({
        path: target.path,
        title: deriveNoteTitle(target.path, targetContent),
        content: targetContent,
      });
    }

    return { file, content, linked };
  }

  private async openAssistantForActiveNote(): Promise<void> {
    const gathered = await this.gatherActiveAndLinkedNotes();
    if (!gathered) return;
    new VaultBridgeChatModal(
      this.app,
      this,
      gathered.file,
      gathered.content,
      gathered.linked,
    ).open();
  }

  private async summarizeActiveNoteCommand(): Promise<void> {
    const gathered = await this.gatherActiveAndLinkedNotes();
    if (!gathered) return;

    new Notice(`VaultBridge AI: Summarizing ${gathered.file.basename} + ${gathered.linked.length} linked note(s)...`);
    try {
      const res = await this.createLlmClient().summarizeActiveNote(
        {
          path: gathered.file.path,
          title: deriveNoteTitle(gathered.file.path, gathered.content),
          content: gathered.content,
        },
        gathered.linked,
      );
      const calloutBody = res.content
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
      await this.app.vault.append(
        gathered.file,
        `\n\n> [!summary] VaultBridge AI (${res.model})\n${calloutBody}\n`,
      );
      const shieldMsg =
        res.redactedSecretCount > 0 ? ` (redacted ${res.redactedSecretCount} secret(s))` : '';
      new Notice(`Inserted summary into ${gathered.file.basename}${shieldMsg}.`);
    } catch (err) {
      new Notice(`VaultBridge AI error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async autoStructureFrontmatterCommand(): Promise<void> {
    const gathered = await this.gatherActiveAndLinkedNotes();
    if (!gathered) return;

    new Notice(`VaultBridge AI: Structuring YAML frontmatter for ${gathered.file.basename}...`);
    try {
      const suggestion = await this.createLlmClient().suggestFrontmatter({
        path: gathered.file.path,
        title: deriveNoteTitle(gathered.file.path, gathered.content),
        content: gathered.content,
      });

      const updatedContent = mergeFrontmatter(gathered.content, {
        title: suggestion.title,
        summary: suggestion.summary,
        tags: suggestion.tags,
        category: suggestion.category,
        updated: new Date().toISOString().slice(0, 10),
        ai_structured: true,
      });

      await this.app.vault.modify(gathered.file, updatedContent);
      const shieldMsg =
        suggestion.redactedSecretCount > 0
          ? ` (shielded ${suggestion.redactedSecretCount} secret(s))`
          : '';
      new Notice(
        `Frontmatter updated with ${suggestion.tags.length} tag(s)${shieldMsg}.`,
      );
    } catch (err) {
      new Notice(`Frontmatter error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async scanActiveNoteForSecretsCommand(): Promise<void> {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new Notice('Open a Markdown note to scan.');
      return;
    }
    const content = await this.app.vault.read(file);
    const findings = detectSecrets(content, { includePii: this.settings.redactPii });
    if (findings.length === 0) {
      new Notice(`Secret Shield: No secrets detected in ${file.basename}.`);
      return;
    }
    const summary = findings
      .slice(0, 5)
      .map((f) => `L${f.line} ${f.placeholder} (${f.preview})`)
      .join(', ');
    new Notice(
      `Secret Shield found ${findings.length} secret(s) in ${file.basename}: ${summary}. They will be auto-redacted before remote LLM or MCP transfer.`,
      8000,
    );
  }

  private async runCustomPromptTemplateCommand(): Promise<void> {
    if (!this.ensureProOrPrompt('Custom Prompt Templates Library')) return;
    const gathered = await this.gatherActiveAndLinkedNotes();
    if (!gathered) return;

    const allTemplates = [
      ...BUILTIN_PROMPT_TEMPLATES,
      ...this.settings.customPromptTemplates.filter(
        (custom) => !BUILTIN_PROMPT_TEMPLATES.some((b) => b.id === custom.id),
      ),
    ];

    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const selection = view?.editor?.getSelection() ?? '';

    new PromptTemplatePickerModal(this.app, allTemplates, (tpl) => {
      new Notice(`Running template "${tpl.name}"...`);
      void this.createLlmClient()
        .runPromptTemplate(
          tpl,
          {
            path: gathered.file.path,
            title: deriveNoteTitle(gathered.file.path, gathered.content),
            content: gathered.content,
          },
          gathered.linked,
          selection,
        )
        .then(async (res) => {
          await navigator.clipboard.writeText(res.content);
          new Notice(`Template "${tpl.name}" complete — copied output to clipboard!`);
        })
        .catch((err: unknown) => {
          new Notice(`Template error: ${err instanceof Error ? err.message : String(err)}`);
        });
    }).open();
  }

  private async collectAllowedVaultNotes(): Promise<Array<{ file: TFile; record: VaultNoteRecord }>> {
    const policy = this.getAccessPolicy();
    const mdFiles = this.app.vault.getMarkdownFiles();
    const allowed: Array<{ file: TFile; record: VaultNoteRecord }> = [];

    for (const file of mdFiles) {
      const check = checkVaultRelativePath(file.path, policy);
      if (!check.allowed) continue;
      const content = await this.app.vault.cachedRead(file);
      allowed.push({ file, record: { path: file.path, content } });
    }
    return allowed;
  }

  private async exportSemanticIndexCommand(): Promise<void> {
    if (!this.ensureProOrPrompt('Semantic Vault Index JSON Export')) return;

    const outPath = normalizePath(
      this.settings.semanticIndexOutputPath.trim() || 'vaultbridge-index.json',
    );
    const allowed = await this.collectAllowedVaultNotes();
    const index = buildSemanticIndex(allowed.map((item) => item.record));
    const jsonPayload = JSON.stringify(index, null, 2);

    const existing = this.app.vault.getAbstractFileByPath(outPath);
    if (existing instanceof TFile) {
      await this.app.vault.process(existing, () => jsonPayload);
    } else {
      await this.app.vault.create(outPath, jsonPayload);
    }

    new Notice(
      `Exported semantic index (${index.noteCount} notes, ${index.totalWords} words) -> ${outPath}`,
    );
  }

  private async batchAutoLinkVaultCommand(): Promise<void> {
    if (!this.ensureProOrPrompt('Batch Vault Auto-Linker')) return;

    const allowed = await this.collectAllowedVaultNotes();
    const candidates: AutoLinkTarget[] = allowed.map(({ file, record }) => {
      const fm = parseFrontmatter(record.content);
      const aliases = Array.isArray(fm.data.aliases)
        ? fm.data.aliases.map(String)
        : typeof fm.data.aliases === 'string'
          ? [fm.data.aliases]
          : [];
      return {
        basename: file.basename,
        path: file.path,
        aliases,
      };
    });

    let modifiedNotes = 0;
    let totalLinksAdded = 0;

    for (const { file, record } of allowed) {
      const result = applyAutoLinks(record.content, candidates, file.path);
      if (result.linksAdded > 0) {
        await this.app.vault.process(file, (latest) => {
          const applied = applyAutoLinks(latest, candidates, file.path);
          return applied.content;
        });
        modifiedNotes++;
        totalLinksAdded += result.linksAdded;
      }
    }

    new Notice(
      `Batch Auto-Linker complete: added ${totalLinksAdded} [[wikilink(s)]] across ${modifiedNotes} note(s).`,
    );
  }
}
