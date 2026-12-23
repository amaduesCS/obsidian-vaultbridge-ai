/**
 * Obsidian VaultBridge AI — Strictly 127.0.0.1 Localhost MCP / JSON-RPC 2.0 Vault Bridge (Pro)
 *
 * Exposes safe, folder-allowlisted, secret-redacted vault tools to Cursor, Claude Desktop,
 * Antigravity, and local AI agents over HTTP JSON-RPC (`POST /mcp`, `POST /rpc`, `GET /health`).
 *
 * Security Invariants:
 *  1. Strictly binds to 127.0.0.1 ONLY (refuses 0.0.0.0 / LAN / non-loopback hosts).
 *  2. Gated by offline SHA-256 Pro license verification (`VBPRO-XXXX-XXXXXXXX-XXXXXXXX`).
 *  3. Enforces VaultPathGuard (blocks ../, absolute paths, symlinks outside vault, .obsidian/, excluded folders, and outside allowlist).
 *  4. Redacts live API keys & secrets before returning note excerpts by default.
 *  5. Blocks non-localhost Origin headers to prevent browser DNS-rebinding / CSRF attacks.
 */

import http, { type IncomingMessage, type Server, type ServerResponse } from 'http';
import fs from 'fs';
import path from 'path';
import { timingSafeEqual } from 'crypto';
import type { AddressInfo } from 'net';

import { assertProLicense } from './license.ts';
import { redactText } from './redactor.ts';
import {
  checkVaultRelativePath,
  deriveNoteTitle,
  extractHeadings,
  extractLinks,
  extractTags,
  listAllowedMarkdownFiles,
  normalizeFolderEntry,
  parseFrontmatter,
  resolveSafeVaultFilePath,
  VaultPathSecurityError,
  type VaultAccessPolicy,
} from './vault-ops.ts';

export const MCP_PROTOCOL_VERSION = '2024-11-05';
export const MCP_SERVER_NAME = 'obsidian-vaultbridge-ai';
export const MCP_SERVER_VERSION = '1.0.0';
export const DEFAULT_MCP_HOST = '127.0.0.1';
export const DEFAULT_MCP_PORT = 27124;

const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB cap
const STRICT_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class McpSecurityError extends Error {
  public readonly code = 'MCP_SECURITY_VIOLATION';

  constructor(message: string) {
    super(message);
    this.name = 'McpSecurityError';
  }
}

export interface McpBridgeConfig {
  vaultRoot: string;
  licenseKey: string;
  host?: string;
  port?: number;
  allowedFolders?: string[];
  excludedFolders?: string[];
  dailyNotesFolder?: string;
  redactSecrets?: boolean;
  redactPii?: boolean;
  authToken?: string;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'vault_search',
    description:
      'Search allowed Markdown notes in the Obsidian vault by keyword, tag, or folder. Secret values are automatically redacted.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query matched against note title, headings, tags, and body.',
        },
        tag: {
          type: 'string',
          description: 'Optional tag filter (with or without leading #).',
        },
        folder: {
          type: 'string',
          description: 'Optional relative folder prefix to scope the search.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 10,
          description: 'Maximum number of matching notes to return.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'vault_read_note',
    description:
      'Read a single Markdown note by vault-relative path, enforcing folder allowlists/denylists and automatic secret redaction.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Vault-relative path to a Markdown file (e.g. "Projects/Architecture.md").',
        },
        includeFrontmatter: {
          type: 'boolean',
          default: true,
          description: 'Include parsed frontmatter metadata alongside note content.',
        },
        includeLinks: {
          type: 'boolean',
          default: true,
          description: 'Include extracted outgoing wikilinks and markdown links.',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'vault_append_daily',
    description:
      'Safely append a timestamped note entry to the daily Markdown note inside the configured daily notes folder.',
    inputSchema: {
      type: 'object',
      properties: {
        content: {
          type: 'string',
          description: 'Markdown content to append to the daily note.',
        },
        date: {
          type: 'string',
          description: 'Optional date in YYYY-MM-DD format (defaults to today).',
        },
        heading: {
          type: 'string',
          description: 'Optional subheading label for the appended block.',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional inline tags to attach to the appended entry.',
        },
      },
      required: ['content'],
    },
  },
  {
    name: 'vault_backlinks',
    description:
      'Find all allowed notes linking to a target note via [[wikilinks]] or Markdown links, returning redacted context snippets.',
    inputSchema: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          description: 'Target note path (e.g. "Projects/Roadmap.md") or basename ("Roadmap").',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 25,
          description: 'Maximum number of backlinks to return.',
        },
      },
      required: ['target'],
    },
  },
];

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

function isAllowedLocalOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return true; // CLI/desktop MCP clients typically omit Origin
  const trimmed = originHeader.trim();
  if (trimmed === 'app://obsidian.md' || trimmed === 'capacitor://localhost') return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function formatLocalDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatLocalTime(now = new Date()): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function makeSnippet(content: string, query: string, maxLen = 240): string {
  const clean = content.replace(/\s+/g, ' ').trim();
  if (!query.trim()) return clean.slice(0, maxLen);
  const idx = clean.toLowerCase().indexOf(query.trim().toLowerCase());
  if (idx === -1) return clean.slice(0, maxLen);
  const start = Math.max(0, idx - 80);
  const end = Math.min(clean.length, start + maxLen);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < clean.length ? '...' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

export class VaultBridgeMcpServer {
  private readonly vaultRoot: string;
  private readonly licenseKey: string;
  private readonly host: string;
  private readonly requestedPort: number;
  private readonly policy: VaultAccessPolicy;
  private readonly dailyNotesFolder: string;
  private readonly redactSecrets: boolean;
  private readonly redactPii: boolean;
  private readonly authToken: string;

  private server: Server | null = null;
  private boundPort = 0;

  constructor(config: McpBridgeConfig) {
    const requestedHost = (config.host ?? DEFAULT_MCP_HOST).trim();
    if (requestedHost !== '127.0.0.1') {
      throw new McpSecurityError(
        `VaultBridge MCP Server strictly binds to 127.0.0.1 only; refused unsafe host "${requestedHost}".`,
      );
    }

    this.vaultRoot = path.resolve(config.vaultRoot);
    this.licenseKey = config.licenseKey ?? '';
    this.host = '127.0.0.1';
    this.requestedPort = config.port ?? DEFAULT_MCP_PORT;
    this.policy = {
      allowedFolders: (config.allowedFolders ?? []).map(normalizeFolderEntry).filter(Boolean),
      excludedFolders: (config.excludedFolders ?? []).map(normalizeFolderEntry).filter(Boolean),
    };
    this.dailyNotesFolder = normalizeFolderEntry(config.dailyNotesFolder ?? 'Daily') || 'Daily';
    this.redactSecrets = config.redactSecrets !== false;
    this.redactPii = Boolean(config.redactPii);
    this.authToken = (config.authToken ?? '').trim();
  }

  public isRunning(): boolean {
    return this.server !== null && this.server.listening;
  }

  public getUrl(): string {
    return `http://${this.host}:${this.boundPort || this.requestedPort}/mcp`;
  }

  public getPort(): number {
    return this.boundPort || this.requestedPort;
  }

  public async start(): Promise<{ host: string; port: number; url: string }> {
    // Strictly require valid offline Pro license before binding socket
    assertProLicense(this.licenseKey, 'Localhost 127.0.0.1 MCP Server');

    if (this.server && this.server.listening) {
      return { host: this.host, port: this.boundPort, url: this.getUrl() };
    }

    const srv = http.createServer((req, res) => {
      void this.handleHttpRequest(req, res);
    });

    await new Promise<void>((resolve, reject) => {
      const onError = (err: Error) => {
        srv.removeListener('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        srv.removeListener('error', onError);
        const addr = srv.address() as AddressInfo | null;
        this.boundPort = addr?.port ?? this.requestedPort;
        resolve();
      };
      srv.once('error', onError);
      srv.once('listening', onListening);
      srv.listen(this.requestedPort, '127.0.0.1');
    });

    this.server = srv;
    return {
      host: this.host,
      port: this.boundPort,
      url: this.getUrl(),
    };
  }

  public async stop(): Promise<void> {
    const srv = this.server;
    this.server = null;
    this.boundPort = 0;
    if (!srv) return;
    await new Promise<void>((resolve) => {
      srv.close(() => resolve());
    });
  }

  private redactIfEnabled(text: string): { text: string; redactedCount: number } {
    if (!this.redactSecrets) {
      return { text, redactedCount: 0 };
    }
    const result = redactText(text, { includePii: this.redactPii });
    return { text: result.redactedText, redactedCount: result.redactionCount };
  }

  private sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  }

  private async readRequestBody(req: IncomingMessage): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const chunks: Buffer[] = [];
      let total = 0;
      req.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX_BODY_BYTES) {
          reject(new Error('Request body exceeds 1 MiB limit.'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  private async handleHttpRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!isAllowedLocalOrigin(req.headers.origin)) {
      this.sendJson(res, 403, {
        error: 'Forbidden non-localhost Origin header (DNS rebinding protection).',
      });
      return;
    }

    const parsedUrl = new URL(req.url || '/', `http://${this.host}:${this.getPort()}`);
    const pathname = parsedUrl.pathname;

    if (req.method === 'GET' && pathname === '/health') {
      this.sendJson(res, 200, {
        ok: true,
        service: MCP_SERVER_NAME,
        version: MCP_SERVER_VERSION,
        protocolVersion: MCP_PROTOCOL_VERSION,
        host: this.host,
        port: this.getPort(),
        allowedFolders: this.policy.allowedFolders,
        excludedFolders: this.policy.excludedFolders,
        redactSecrets: this.redactSecrets,
        authRequired: Boolean(this.authToken),
      });
      return;
    }

    if (req.method !== 'POST' || (pathname !== '/mcp' && pathname !== '/rpc' && pathname !== '/')) {
      this.sendJson(res, 404, {
        error: 'Not Found. Use GET /health or POST /mcp (JSON-RPC 2.0).',
      });
      return;
    }

    if (this.authToken) {
      const authHeader = req.headers.authorization ?? '';
      const expected = `Bearer ${this.authToken}`;
      if (!constantTimeEquals(authHeader, expected)) {
        this.sendJson(res, 401, {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32001, message: 'Unauthorized: invalid or missing Bearer token.' },
        });
        return;
      }
    }

    let rawBody: string;
    try {
      rawBody = await this.readRequestBody(req);
    } catch (err) {
      this.sendJson(res, 413, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: err instanceof Error ? err.message : 'Payload too large.' },
      });
      return;
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      this.sendJson(res, 400, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: invalid JSON payload.' },
      });
      return;
    }

    if (Array.isArray(parsedBody)) {
      const responses: JsonRpcResponse[] = [];
      for (const item of parsedBody) {
        const resp = await this.handleJsonRpcMessage(item as JsonRpcRequest);
        if (resp) responses.push(resp);
      }
      if (responses.length === 0) {
        res.writeHead(202);
        res.end();
        return;
      }
      this.sendJson(res, 200, responses);
      return;
    }

    const response = await this.handleJsonRpcMessage(parsedBody as JsonRpcRequest);
    if (!response) {
      res.writeHead(202);
      res.end();
      return;
    }
    this.sendJson(res, 200, response);
  }

  public async handleJsonRpcMessage(req: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    if (!req || typeof req !== 'object' || req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
      return {
        jsonrpc: '2.0',
        id: req?.id ?? null,
        error: { code: -32600, message: 'Invalid Request: expected JSON-RPC 2.0 object.' },
      };
    }

    const isNotification = req.id === undefined;
    const id = req.id ?? null;

    if (req.method === 'notifications/initialized' || req.method === 'notifications/cancelled') {
      return isNotification ? null : { jsonrpc: '2.0', id, result: {} };
    }

    try {
      let result: unknown;
      switch (req.method) {
        case 'initialize':
          result = {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
              resources: { listChanged: false },
            },
            serverInfo: {
              name: MCP_SERVER_NAME,
              version: MCP_SERVER_VERSION,
            },
          };
          break;

        case 'ping':
          result = {};
          break;

        case 'tools/list':
          result = { tools: MCP_TOOLS };
          break;

        case 'tools/call':
          result = this.handleToolCall(req.params ?? {});
          break;

        case 'resources/list':
          result = this.handleResourcesList();
          break;

        case 'resources/read':
          result = this.handleResourcesRead(req.params ?? {});
          break;

        default:
          return isNotification
            ? null
            : {
                jsonrpc: '2.0',
                id,
                error: { code: -32601, message: `Method not found: ${req.method}` },
              };
      }

      return isNotification ? null : { jsonrpc: '2.0', id, result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const code = err instanceof VaultPathSecurityError ? -32003 : -32603;
      return isNotification
        ? null
        : {
            jsonrpc: '2.0',
            id,
            error: { code, message },
          };
    }
  }

  private handleResourcesList(): {
    resources: Array<{ uri: string; name: string; mimeType: string }>;
  } {
    const files = listAllowedMarkdownFiles(this.vaultRoot, this.policy).slice(0, 200);
    return {
      resources: files.map((relPath) => ({
        uri: `vault:///${encodeURI(relPath)}`,
        name: relPath,
        mimeType: 'text/markdown',
      })),
    };
  }

  private handleResourcesRead(params: Record<string, unknown>): {
    contents: Array<{ uri: string; mimeType: string; text: string }>;
  } {
    const uri = typeof params.uri === 'string' ? params.uri : '';
    if (!uri.startsWith('vault:///')) {
      throw new VaultPathSecurityError(uri, 'Resource URI must start with vault:///');
    }
    const relPath = decodeURI(uri.slice('vault:///'.length));
    const read = this.toolReadNote({ path: relPath });
    return {
      contents: [
        {
          uri,
          mimeType: 'text/markdown',
          text: read.content,
        },
      ],
    };
  }

  private handleToolCall(params: Record<string, unknown>): {
    content: Array<{ type: 'text'; text: string }>;
    structuredContent: unknown;
    isError: boolean;
  } {
    const toolName = typeof params.name === 'string' ? params.name : '';
    const args = (params.arguments && typeof params.arguments === 'object'
      ? params.arguments
      : {}) as Record<string, unknown>;

    try {
      let data: unknown;
      switch (toolName) {
        case 'vault_search':
          data = this.toolSearch(args);
          break;
        case 'vault_read_note':
          data = this.toolReadNote(args);
          break;
        case 'vault_append_daily':
          data = this.toolAppendDaily(args);
          break;
        case 'vault_backlinks':
          data = this.toolBacklinks(args);
          break;
        default:
          return {
            content: [{ type: 'text', text: JSON.stringify({ error: `Unknown tool: ${toolName}` }) }],
            structuredContent: { error: `Unknown tool: ${toolName}` },
            isError: true,
          };
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        structuredContent: data,
        isError: false,
      };
    } catch (err) {
      const errorObj = {
        error: err instanceof Error ? err.message : String(err),
        code: err instanceof VaultPathSecurityError ? err.code : 'TOOL_ERROR',
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(errorObj, null, 2) }],
        structuredContent: errorObj,
        isError: true,
      };
    }
  }

  private toolSearch(args: Record<string, unknown>): {
    query: string;
    totalMatches: number;
    results: Array<{
      path: string;
      title: string;
      tags: string[];
      score: number;
      snippet: string;
      redactedSecretCount: number;
    }>;
  } {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (!query) {
      throw new Error('vault_search requires a non-empty "query" string.');
    }

    const tagFilter =
      typeof args.tag === 'string' ? args.tag.trim().replace(/^#/, '').toLowerCase() : '';
    const folderFilter =
      typeof args.folder === 'string' ? normalizeFolderEntry(args.folder) : '';
    const limit = Math.min(50, Math.max(1, Number(args.limit ?? 10) || 10));

    if (folderFilter) {
      const check = checkVaultRelativePath(`${folderFilter}/_probe.md`, this.policy);
      if (!check.allowed) {
        throw new VaultPathSecurityError(folderFilter, check.reason ?? 'Folder not allowed.');
      }
    }

    const queryTokens = query
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const files = listAllowedMarkdownFiles(this.vaultRoot, this.policy);
    const hits: Array<{
      path: string;
      title: string;
      tags: string[];
      score: number;
      snippet: string;
      redactedSecretCount: number;
    }> = [];

    for (const relPath of files) {
      if (folderFilter) {
        const lowerRel = relPath.toLowerCase();
        const lowerFolder = folderFilter.toLowerCase();
        if (!lowerRel.startsWith(`${lowerFolder}/`)) continue;
      }

      const absPath = path.join(this.vaultRoot, relPath);
      let raw: string;
      try {
        raw = fs.readFileSync(absPath, 'utf8');
      } catch {
        continue;
      }

      const tags = extractTags(raw);
      if (tagFilter && !tags.includes(tagFilter)) continue;

      const title = deriveNoteTitle(relPath, raw);
      const headings = extractHeadings(raw);
      const lowerTitle = title.toLowerCase();
      const lowerBody = raw.toLowerCase();
      const lowerHeadings = headings.join(' ').toLowerCase();

      let score = 0;
      for (const tok of queryTokens) {
        if (lowerTitle.includes(tok)) score += 6;
        if (tags.some((t) => t.includes(tok))) score += 5;
        if (lowerHeadings.includes(tok)) score += 3;
        if (lowerBody.includes(tok)) score += 2;
      }
      if (lowerBody.includes(query.toLowerCase())) score += 4;

      if (score <= 0) continue;

      const redacted = this.redactIfEnabled(raw);
      hits.push({
        path: relPath,
        title,
        tags,
        score,
        snippet: makeSnippet(redacted.text, query),
        redactedSecretCount: redacted.redactedCount,
      });
    }

    hits.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));

    return {
      query,
      totalMatches: hits.length,
      results: hits.slice(0, limit),
    };
  }

  private toolReadNote(args: Record<string, unknown>): {
    path: string;
    title: string;
    content: string;
    frontmatter?: Record<string, string | string[] | boolean | number>;
    tags: string[];
    outgoingLinks?: string[];
    redactedSecretCount: number;
  } {
    const requestedPath = typeof args.path === 'string' ? args.path.trim() : '';
    if (!requestedPath) {
      throw new Error('vault_read_note requires a non-empty "path" string.');
    }

    const { relativePath, absolutePath } = resolveSafeVaultFilePath(
      this.vaultRoot,
      requestedPath,
      this.policy,
    );

    if (!relativePath.toLowerCase().endsWith('.md')) {
      throw new VaultPathSecurityError(
        requestedPath,
        'Only Markdown (.md) notes may be read through VaultBridge MCP.',
      );
    }

    if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
      throw new Error(`Note not found: ${relativePath}`);
    }

    const raw = fs.readFileSync(absolutePath, 'utf8');
    const redacted = this.redactIfEnabled(raw);
    const parsed = parseFrontmatter(redacted.text);
    const includeFrontmatter = args.includeFrontmatter !== false;
    const includeLinks = args.includeLinks !== false;

    const response: {
      path: string;
      title: string;
      content: string;
      frontmatter?: Record<string, string | string[] | boolean | number>;
      tags: string[];
      outgoingLinks?: string[];
      redactedSecretCount: number;
    } = {
      path: relativePath,
      title: deriveNoteTitle(relativePath, redacted.text),
      content: redacted.text,
      tags: extractTags(redacted.text),
      redactedSecretCount: redacted.redactedCount,
    };

    if (includeFrontmatter) {
      response.frontmatter = parsed.data;
    }
    if (includeLinks) {
      response.outgoingLinks = extractLinks(redacted.text);
    }

    return response;
  }

  private toolAppendDaily(args: Record<string, unknown>): {
    path: string;
    date: string;
    created: boolean;
    appendedBytes: number;
  } {
    const content = typeof args.content === 'string' ? args.content.trim() : '';
    if (!content) {
      throw new Error('vault_append_daily requires a non-empty "content" string.');
    }

    const date =
      typeof args.date === 'string' && args.date.trim()
        ? args.date.trim()
        : formatLocalDate();

    if (!STRICT_DATE_REGEX.test(date)) {
      throw new VaultPathSecurityError(
        date,
        'Invalid date format; expected strict YYYY-MM-DD.',
      );
    }

    const heading = typeof args.heading === 'string' ? args.heading.trim() : '';
    const rawTags = Array.isArray(args.tags) ? args.tags : [];
    const tagLine = rawTags
      .map((t) => String(t).trim().replace(/^#/, ''))
      .filter(Boolean)
      .map((t) => `#${t}`)
      .join(' ');

    const relTarget = `${this.dailyNotesFolder}/${date}.md`;
    const { relativePath, absolutePath } = resolveSafeVaultFilePath(
      this.vaultRoot,
      relTarget,
      this.policy,
    );

    const parentDir = path.dirname(absolutePath);
    fs.mkdirSync(parentDir, { recursive: true });

    const created = !fs.existsSync(absolutePath);
    const timeLabel = formatLocalTime();
    const blockHeader = heading ? `## ${timeLabel} — ${heading}` : `## ${timeLabel}`;
    const entryLines = [blockHeader];
    if (tagLine) entryLines.push(tagLine);
    entryLines.push(content);
    const entryBlock = `${entryLines.join('\n')}\n`;

    if (created) {
      const initial = `---\ndate: ${date}\ntags:\n  - daily\n---\n\n# ${date}\n\n${entryBlock}`;
      fs.writeFileSync(absolutePath, initial, 'utf8');
      return {
        path: relativePath,
        date,
        created: true,
        appendedBytes: Buffer.byteLength(entryBlock, 'utf8'),
      };
    }

    const existing = fs.readFileSync(absolutePath, 'utf8');
    const separator = existing.endsWith('\n\n') ? '' : existing.endsWith('\n') ? '\n' : '\n\n';
    fs.appendFileSync(absolutePath, `${separator}${entryBlock}`, 'utf8');

    return {
      path: relativePath,
      date,
      created: false,
      appendedBytes: Buffer.byteLength(entryBlock, 'utf8'),
    };
  }

  private toolBacklinks(args: Record<string, unknown>): {
    target: string;
    totalBacklinks: number;
    backlinks: Array<{
      sourcePath: string;
      sourceTitle: string;
      snippets: string[];
    }>;
  } {
    const rawTarget = typeof args.target === 'string' ? args.target.trim() : '';
    if (!rawTarget) {
      throw new Error('vault_backlinks requires a non-empty "target" string.');
    }

    // Reject path traversal or forbidden folders in target
    const probeTarget = rawTarget.endsWith('.md') ? rawTarget : `${rawTarget}.md`;
    if (rawTarget.includes('/') || rawTarget.includes('\\') || rawTarget.includes('..')) {
      const check = checkVaultRelativePath(probeTarget, this.policy);
      if (!check.allowed) {
        throw new VaultPathSecurityError(rawTarget, check.reason ?? 'Target blocked by policy.');
      }
    }

    const limit = Math.min(50, Math.max(1, Number(args.limit ?? 25) || 25));
    const normTargetNoExt = rawTarget.replace(/\\/g, '/').replace(/\.md$/i, '').toLowerCase();
    const targetBasename = path.posix.basename(normTargetNoExt);

    const files = listAllowedMarkdownFiles(this.vaultRoot, this.policy);
    const matches: Array<{
      sourcePath: string;
      sourceTitle: string;
      snippets: string[];
    }> = [];

    for (const relPath of files) {
      const relNoExt = relPath.replace(/\.md$/i, '').toLowerCase();
      if (relNoExt === normTargetNoExt) continue;

      const absPath = path.join(this.vaultRoot, relPath);
      let raw: string;
      try {
        raw = fs.readFileSync(absPath, 'utf8');
      } catch {
        continue;
      }

      const links = extractLinks(raw);
      const isLinked = links.some((lnk) => {
        const normLink = lnk.replace(/\\/g, '/').replace(/\.md$/i, '').toLowerCase();
        return (
          normLink === normTargetNoExt ||
          normLink === targetBasename ||
          path.posix.basename(normLink) === targetBasename
        );
      });

      if (!isLinked) continue;

      const redacted = this.redactIfEnabled(raw);
      const snippets = redacted.text
        .split('\n')
        .filter((line) => line.toLowerCase().includes(targetBasename))
        .map((line) => line.trim().slice(0, 220))
        .slice(0, 3);

      matches.push({
        sourcePath: relPath,
        sourceTitle: deriveNoteTitle(relPath, redacted.text),
        snippets,
      });
    }

    return {
      target: rawTarget,
      totalBacklinks: matches.length,
      backlinks: matches.slice(0, limit),
    };
  }
}

/**
 * Generate copy-pasteable MCP client configurations for Cursor, Claude Desktop, and Antigravity.
 */
export function buildMcpClientConfigs(port = DEFAULT_MCP_PORT, authToken = ''): {
  endpoint: string;
  cursorJson: string;
  claudeDesktopJson: string;
  curlExample: string;
} {
  const endpoint = `http://127.0.0.1:${port}/mcp`;
  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : undefined;

  const cursorConfig = {
    mcpServers: {
      'obsidian-vaultbridge': {
        url: endpoint,
        ...(headers ? { headers } : {}),
      },
    },
  };

  const claudeConfig = {
    mcpServers: {
      'obsidian-vaultbridge': {
        command: 'npx',
        args: ['-y', 'mcp-remote', endpoint],
      },
    },
  };

  const authFlag = authToken ? ` -H "Authorization: Bearer ${authToken}"` : '';
  const curlExample =
    `curl -sS -X POST ${endpoint} -H "Content-Type: application/json"${authFlag} ` +
    `-d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;

  return {
    endpoint,
    cursorJson: JSON.stringify(cursorConfig, null, 2),
    claudeDesktopJson: JSON.stringify(claudeConfig, null, 2),
    curlExample,
  };
}
