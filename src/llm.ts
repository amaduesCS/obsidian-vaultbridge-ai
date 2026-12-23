/**
 * Obsidian VaultBridge AI — Local & Coding-Plan LLM Client
 *
 * Supports Ollama, LM Studio, Zhipu GLM-5.4, DeepSeek, and OpenAI-compatible APIs.
 * Enforces Zero-Telemetry Local-Only Lock and automatic Secret Redaction before remote calls.
 */

import { assertProLicense } from './license.ts';
import { isLocalEndpoint, redactText, type RedactOptions, type RedactionResult } from './redactor.ts';
import { deriveNoteTitle, extractTags } from './vault-ops.ts';

export type LlmProviderId = 'ollama' | 'lmstudio' | 'glm' | 'deepseek' | 'openai-compatible';

export interface ProviderPreset {
  id: LlmProviderId;
  label: string;
  endpointUrl: string;
  defaultModel: string;
  requiresApiKey: boolean;
  isLocalDefault: boolean;
  notes: string;
}

export const PROVIDER_PRESETS: Record<LlmProviderId, ProviderPreset> = {
  ollama: {
    id: 'ollama',
    label: 'Ollama (Local 127.0.0.1)',
    endpointUrl: 'http://127.0.0.1:11434/v1/chat/completions',
    defaultModel: 'qwen2.5:14b',
    requiresApiKey: false,
    isLocalDefault: true,
    notes: '100% local & offline via Ollama OpenAI-compatible API.',
  },
  lmstudio: {
    id: 'lmstudio',
    label: 'LM Studio (Local 127.0.0.1)',
    endpointUrl: 'http://127.0.0.1:1234/v1/chat/completions',
    defaultModel: 'local-model',
    requiresApiKey: false,
    isLocalDefault: true,
    notes: '100% local & offline via LM Studio Local Server.',
  },
  glm: {
    id: 'glm',
    label: 'Zhipu GLM-5.4 / Coding Plan',
    endpointUrl: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    defaultModel: 'glm-5.4',
    requiresApiKey: true,
    isLocalDefault: false,
    notes: 'Zhipu BigModel API & Coding Plan (secret redaction active before egress).',
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek API',
    endpointUrl: 'https://api.deepseek.com/v1/chat/completions',
    defaultModel: 'deepseek-chat',
    requiresApiKey: true,
    isLocalDefault: false,
    notes: 'DeepSeek V3/R1 OpenAI-compatible endpoint (secret redaction active before egress).',
  },
  'openai-compatible': {
    id: 'openai-compatible',
    label: 'OpenAI-Compatible Custom Endpoint',
    endpointUrl: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    requiresApiKey: true,
    isLocalDefault: false,
    notes: 'Any OpenAI-compatible /v1/chat/completions gateway (vLLM, OpenRouter, OneAPI, etc.).',
  },
};

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmClientConfig {
  provider: LlmProviderId;
  endpointUrl: string;
  model: string;
  apiKey?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  /** When true, refuses any request whose endpoint is not 127.0.0.1 / localhost / ::1. */
  zeroTelemetryMode: boolean;
  /** When true (default), redacts secrets before sending to non-local endpoints. */
  redactSecretsBeforeSend: boolean;
  /** When true, also redacts secrets before sending to local loopback endpoints. */
  redactLocalRequests?: boolean;
  redactPii?: boolean;
  licenseKey?: string;
}

export interface NoteContextItem {
  path: string;
  title: string;
  content: string;
}

export interface CustomPromptTemplate {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  userPromptTemplate: string;
  isProCustom?: boolean;
}

export const BUILTIN_PROMPT_TEMPLATES: CustomPromptTemplate[] = [
  {
    id: 'builtin-summary',
    name: 'Executive Summary (Active + Linked)',
    description: 'Distill the active note and linked notes into concise takeaways and open questions.',
    systemPrompt:
      'You are VaultBridge AI, a concise personal knowledge management assistant for Markdown vaults. Produce clear Markdown with bullet points and preserve [[wikilinks]] when referencing related notes.',
    userPromptTemplate:
      'Summarize the active note "{{title}}" using any linked notes as supporting context.\n\nOutput:\n1. TL;DR (2-3 sentences)\n2. Key Insights (bulleted)\n3. Suggested Next Actions or Questions\n\n--- ACTIVE NOTE ({{path}}) ---\n{{note}}\n\n--- LINKED NOTES ---\n{{linked_notes}}',
  },
  {
    id: 'builtin-atomic-zettelkasten',
    name: 'Atomic Zettelkasten Note',
    description: 'Refactor rough notes into a permanent atomic note with thesis, evidence, and links.',
    systemPrompt:
      'You transform raw research notes into clean Zettelkasten permanent notes in Markdown.',
    userPromptTemplate:
      'Convert "{{title}}" into a crisp Zettelkasten note with Core Thesis, Supporting Points, and Related Concepts.\n\n{{note}}',
    isProCustom: true,
  },
  {
    id: 'builtin-bilingual-digest',
    name: 'Bilingual Digest (中文 + English)',
    description: 'Generate a bilingual Chinese/English summary with terminology glossary.',
    systemPrompt:
      'You are a bilingual technical editor fluent in Chinese and English. Preserve Markdown structure.',
    userPromptTemplate:
      'Create a concise bilingual (中文 + English) digest of "{{title}}" with key terms.\n\n{{note}}',
    isProCustom: true,
  },
];

export interface LlmChatResult {
  content: string;
  model: string;
  endpointUrl: string;
  isLocal: boolean;
  redactedSecretCount: number;
  redactionSummary: Record<string, number>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

export interface StructuredFrontmatterSuggestion {
  title: string;
  summary: string;
  tags: string[];
  category: string;
  redactedSecretCount: number;
}

export class ZeroTelemetryViolationError extends Error {
  public readonly code = 'ZERO_TELEMETRY_BLOCKED';
  public readonly endpointUrl: string;

  constructor(endpointUrl: string) {
    super(
      `Zero-Telemetry Local-Only Mode blocked outbound request to "${endpointUrl}". ` +
        'Switch to Ollama (127.0.0.1:11434) / LM Studio (127.0.0.1:1234) or disable Zero-Telemetry Local-Only Lock in settings.',
    );
    this.name = 'ZeroTelemetryViolationError';
    this.endpointUrl = endpointUrl;
  }
}

export interface PreparedLlmPayload {
  endpointUrl: string;
  isLocal: boolean;
  messages: ChatMessage[];
  redactedSecretCount: number;
  redactionSummary: Record<string, number>;
  redactions: RedactionResult[];
}

/**
 * Validate endpoint privacy policy and redact secrets from outgoing chat messages
 * before any HTTP request is dispatched.
 */
export function prepareMessagesForLlm(
  messages: ChatMessage[],
  config: LlmClientConfig,
): PreparedLlmPayload {
  const preset = PROVIDER_PRESETS[config.provider] ?? PROVIDER_PRESETS.ollama;
  const endpointUrl = (config.endpointUrl || preset.endpointUrl).trim();
  const isLocal = isLocalEndpoint(endpointUrl);

  if (config.zeroTelemetryMode && !isLocal) {
    throw new ZeroTelemetryViolationError(endpointUrl);
  }

  const shouldRedact = (!isLocal && config.redactSecretsBeforeSend !== false) || Boolean(config.redactLocalRequests);
  const redactOpts: RedactOptions = {
    includePii: Boolean(config.redactPii),
  };

  let totalRedacted = 0;
  const summary: Record<string, number> = {};
  const redactions: RedactionResult[] = [];

  const sanitizedMessages: ChatMessage[] = messages.map((msg) => {
    if (!shouldRedact) {
      return { role: msg.role, content: msg.content };
    }
    const res = redactText(msg.content, redactOpts);
    if (res.redactionCount > 0) {
      redactions.push(res);
      totalRedacted += res.redactionCount;
      for (const [cat, count] of Object.entries(res.summaryByCategory)) {
        summary[cat] = (summary[cat] || 0) + count;
      }
    }
    return {
      role: msg.role,
      content: res.redactedText,
    };
  });

  return {
    endpointUrl,
    isLocal,
    messages: sanitizedMessages,
    redactedSecretCount: totalRedacted,
    redactionSummary: summary,
    redactions,
  };
}

/**
 * Substitute template variables (`{{note}}`, `{{title}}`, `{{path}}`, `{{tags}}`, `{{linked_notes}}`, `{{date}}`, `{{selection}}`).
 */
export function renderPromptTemplate(
  template: string,
  variables: Record<string, string>,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    return Object.prototype.hasOwnProperty.call(variables, key) ? variables[key] : '';
  });
}

/**
 * Parse LLM JSON output for frontmatter auto-structuring with deterministic fallback.
 */
export function parseStructuredFrontmatterResponse(
  rawResponse: string,
  fallbackPath: string,
  fallbackMarkdown: string,
): Omit<StructuredFrontmatterSuggestion, 'redactedSecretCount'> {
  const defaultTitle = deriveNoteTitle(fallbackPath, fallbackMarkdown);
  const existingTags = extractTags(fallbackMarkdown);

  const fencedMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(rawResponse);
  const candidate = fencedMatch ? fencedMatch[1].trim() : rawResponse.trim();

  const jsonStart = candidate.indexOf('{');
  const jsonEnd = candidate.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(candidate.slice(jsonStart, jsonEnd + 1)) as Record<string, unknown>;
      const title =
        typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : defaultTitle;
      const summary =
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 280)
          : '';
      const category =
        typeof parsed.category === 'string' && parsed.category.trim()
          ? parsed.category.trim().toLowerCase()
          : 'knowledge';
      const rawTags = Array.isArray(parsed.tags)
        ? parsed.tags.map((t) => String(t).trim().replace(/^#/, '').toLowerCase()).filter(Boolean)
        : existingTags;
      return {
        title,
        summary,
        tags: Array.from(new Set(rawTags)).slice(0, 10),
        category,
      };
    } catch {
      // Fall through to deterministic extraction
    }
  }

  const firstSentence =
    rawResponse
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200) || `Notes on ${defaultTitle}`;

  return {
    title: defaultTitle,
    summary: firstSentence,
    tags: existingTags.length > 0 ? existingTags : ['untagged'],
    category: 'knowledge',
  };
}

export type FetchLike = (
  input: string | URL,
  init?: RequestInit,
) => Promise<{
  ok: boolean;
  status: number;
  statusText: string;
  text(): Promise<string>;
}>;

export class VaultBridgeLlmClient {
  private readonly config: LlmClientConfig;
  private readonly fetchFn: FetchLike;

  constructor(config: LlmClientConfig, fetchFn?: FetchLike) {
    this.config = config;
    this.fetchFn = fetchFn ?? ((input, init) => globalThis.fetch(input, init));
  }

  public async chat(messages: ChatMessage[]): Promise<LlmChatResult> {
    const prepared = prepareMessagesForLlm(messages, this.config);
    const preset = PROVIDER_PRESETS[this.config.provider] ?? PROVIDER_PRESETS.ollama;
    const model = (this.config.model || preset.defaultModel).trim();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.config.apiKey && this.config.apiKey.trim()) {
      headers.Authorization = `Bearer ${this.config.apiKey.trim()}`;
    }

    const controller = new AbortController();
    const timeoutMs = this.config.timeoutMs ?? 60_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await this.fetchFn(prepared.endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: prepared.messages,
          temperature: this.config.temperature ?? 0.3,
          max_tokens: this.config.maxTokens ?? 1400,
          stream: false,
        }),
        signal: controller.signal,
      });

      const bodyText = await response.text();
      if (!response.ok) {
        throw new Error(
          `LLM endpoint returned HTTP ${response.status} (${response.statusText}): ${bodyText.slice(0, 300)}`,
        );
      }

      const parsed = JSON.parse(bodyText) as {
        choices?: Array<{ message?: { content?: string }; text?: string }>;
        message?: { content?: string };
        model?: string;
        usage?: LlmChatResult['usage'];
      };

      const content =
        parsed.choices?.[0]?.message?.content ??
        parsed.choices?.[0]?.text ??
        parsed.message?.content ??
        '';

      return {
        content: content.trim(),
        model: parsed.model || model,
        endpointUrl: prepared.endpointUrl,
        isLocal: prepared.isLocal,
        redactedSecretCount: prepared.redactedSecretCount,
        redactionSummary: prepared.redactionSummary,
        usage: parsed.usage,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async summarizeActiveNote(
    activeNote: NoteContextItem,
    linkedNotes: NoteContextItem[] = [],
  ): Promise<LlmChatResult> {
    const linkedBlock =
      linkedNotes.length > 0
        ? linkedNotes
            .map((n) => `### [[${n.title}]] (${n.path})\n${n.content.slice(0, 2500)}`)
            .join('\n\n')
        : '(No linked notes included)';

    const tpl = BUILTIN_PROMPT_TEMPLATES[0];
    const userPrompt = renderPromptTemplate(tpl.userPromptTemplate, {
      title: activeNote.title,
      path: activeNote.path,
      note: activeNote.content.slice(0, 12000),
      linked_notes: linkedBlock,
      tags: extractTags(activeNote.content).join(', '),
      date: new Date().toISOString().slice(0, 10),
    });

    return this.chat([
      { role: 'system', content: tpl.systemPrompt },
      { role: 'user', content: userPrompt },
    ]);
  }

  public async askOverNoteContext(
    question: string,
    activeNote: NoteContextItem,
    linkedNotes: NoteContextItem[] = [],
  ): Promise<LlmChatResult> {
    const linkedBlock =
      linkedNotes.length > 0
        ? linkedNotes
            .map((n) => `### [[${n.title}]] (${n.path})\n${n.content.slice(0, 2500)}`)
            .join('\n\n')
        : '(None)';

    return this.chat([
      {
        role: 'system',
        content:
          'You are VaultBridge AI inside a private Markdown knowledge vault. Answer strictly using the provided active note and linked context, citing [[Note Title]] references where helpful. Be concise and accurate.',
      },
      {
        role: 'user',
        content:
          `Question: ${question}\n\n` +
          `--- ACTIVE NOTE: ${activeNote.title} (${activeNote.path}) ---\n${activeNote.content.slice(0, 12000)}\n\n` +
          `--- LINKED NOTES ---\n${linkedBlock}`,
      },
    ]);
  }

  public async suggestFrontmatter(
    activeNote: NoteContextItem,
  ): Promise<StructuredFrontmatterSuggestion> {
    const res = await this.chat([
      {
        role: 'system',
        content:
          'You structure Markdown YAML frontmatter. Return ONLY valid JSON with keys: "title" (string), "summary" (1-2 concise sentences), "tags" (array of 3-7 lowercase kebab-case tags without #), and "category" (single lowercase word like project, research, meeting, reference, daily, idea).',
      },
      {
        role: 'user',
        content: `Analyze this note (${activeNote.path}) and return strict JSON:\n\n${activeNote.content.slice(0, 10000)}`,
      },
    ]);

    const structured = parseStructuredFrontmatterResponse(
      res.content,
      activeNote.path,
      activeNote.content,
    );

    return {
      ...structured,
      redactedSecretCount: res.redactedSecretCount,
    };
  }

  public async runPromptTemplate(
    template: CustomPromptTemplate,
    activeNote: NoteContextItem,
    linkedNotes: NoteContextItem[] = [],
    selection = '',
  ): Promise<LlmChatResult> {
    if (template.isProCustom) {
      assertProLicense(this.config.licenseKey, `Custom Prompt Template "${template.name}"`);
    }

    const linkedBlock =
      linkedNotes.length > 0
        ? linkedNotes
            .map((n) => `### [[${n.title}]] (${n.path})\n${n.content.slice(0, 2500)}`)
            .join('\n\n')
        : '(None)';

    const userPrompt = renderPromptTemplate(template.userPromptTemplate, {
      title: activeNote.title,
      path: activeNote.path,
      note: activeNote.content.slice(0, 12000),
      linked_notes: linkedBlock,
      tags: extractTags(activeNote.content).join(', '),
      date: new Date().toISOString().slice(0, 10),
      selection,
    });

    return this.chat([
      { role: 'system', content: template.systemPrompt },
      { role: 'user', content: userPrompt },
    ]);
  }
}
