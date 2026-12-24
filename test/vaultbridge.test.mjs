import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  generateProLicenseKey,
  validateProLicenseKey,
  assertProLicense,
  ProLicenseRequiredError,
} from '../src/license.ts';
import { detectSecrets, redactText, isLocalEndpoint } from '../src/redactor.ts';
import {
  checkVaultRelativePath,
  resolveSafeVaultFilePath,
  VaultPathSecurityError,
  parseFrontmatter,
  mergeFrontmatter,
  buildSemanticIndex,
  applyAutoLinks,
} from '../src/vault-ops.ts';
import {
  VaultBridgeLlmClient,
  ZeroTelemetryViolationError,
  BUILTIN_PROMPT_TEMPLATES,
  renderPromptTemplate,
} from '../src/llm.ts';
import {
  VaultBridgeMcpServer,
  McpSecurityError,
  buildMcpClientConfigs,
} from '../src/mcp-bridge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Construct synthetic high-entropy test credentials dynamically so scanners never flag static fixtures
const FAKE_OPENAI_KEY = ['sk', 'proj', '9xK2mP7qR4tV8wZ1bN5cF3hJ6kL0pQ9r'].join('-');
const FAKE_COMPOSITE_KEY = ['4a9f8c2e1b7d6053a2e9c4f18d7b360e', 'Xy9KmP4qR7tW2vN8'].join('.');
const FAKE_GITHUB_TOKEN = ['ghp', 'A7bC9dE2fG4hI6jK8lM0nO2pQ4rS6tU8vW0x'].join('_');
const FAKE_AWS_ACCESS = ['AKIA', '7Q9M2X4K8P3R5T6V'].join('');
const FAKE_AWS_SECRET = ['wJalrXUtnFEMI/K7MDENG/bPxRfiCY', '9zK2mP7qR4'].join('');
const FAKE_DB_URI = ['postgres://', 'vault_admin', ':', 'Sup3rS3cret!99', '@db.internal:5432/prod'].join('');

/* ========================================================================== */
/*  1. Folder Allowlist / Denylist & Path Traversal Security Tests            */
/* ========================================================================== */

test('Security: blocks path traversal, absolute paths, .obsidian/, and excluded folders', () => {
  const policy = {
    allowedFolders: ['Projects', 'Daily', 'Knowledge'],
    excludedFolders: ['Projects/Confidential', 'Private'],
  };

  // Allowed notes
  assert.equal(checkVaultRelativePath('Projects/Roadmap.md', policy).allowed, true);
  assert.equal(checkVaultRelativePath('Daily/2026-12-23.md', policy).allowed, true);

  // Path traversal attempts
  for (const malicious of [
    '../outside.md',
    'Projects/../../etc/passwd',
    'Projects/%2e%2e/%2e%2e/secret.md',
    '..\\..\\Windows\\system.ini',
    '/etc/passwd',
    'C:\\Users\\secret.md',
    'Projects/foo\0bar.md',
  ]) {
    const res = checkVaultRelativePath(malicious, policy);
    assert.equal(res.allowed, false, `Expected "${malicious}" to be blocked`);
  }

  // .obsidian and hidden system folders are ALWAYS blocked — even if added to allowlist!
  const hostilePolicy = {
    allowedFolders: ['.obsidian', '.git', 'Projects'],
    excludedFolders: [],
  };
  assert.equal(checkVaultRelativePath('.obsidian/app.json', hostilePolicy).allowed, false);
  assert.equal(checkVaultRelativePath('.obsidian/plugins/vaultbridge-ai/data.json', hostilePolicy).allowed, false);
  assert.equal(checkVaultRelativePath('.git/config', hostilePolicy).allowed, false);
  assert.equal(checkVaultRelativePath('.trash/deleted.md', hostilePolicy).allowed, false);
  assert.equal(checkVaultRelativePath('Projects/.env', hostilePolicy).allowed, false);

  // Denylist overrides allowlist
  assert.equal(checkVaultRelativePath('Projects/Confidential/Salary.md', policy).allowed, false);
  assert.equal(checkVaultRelativePath('Private/Diary.md', policy).allowed, false);

  // Outside allowlist blocked
  assert.equal(checkVaultRelativePath('Inbox/Random.md', policy).allowed, false);
  assert.equal(checkVaultRelativePath('RootNote.md', policy).allowed, false);
});

test('Security: resolveSafeVaultFilePath blocks symlink escapes outside vault root', () => {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-symlink-test-'));
  const vaultRoot = path.join(tmpBase, 'vault');
  const outsideDir = path.join(tmpBase, 'outside');
  fs.mkdirSync(path.join(vaultRoot, 'Projects'), { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });
  const outsideFile = path.join(outsideDir, 'host-secret.md');
  fs.writeFileSync(outsideFile, 'TOP SECRET HOST FILE', 'utf8');

  const symlinkPath = path.join(vaultRoot, 'Projects', 'escaped.md');
  fs.symlinkSync(outsideFile, symlinkPath);

  try {
    assert.throws(
      () =>
        resolveSafeVaultFilePath(vaultRoot, 'Projects/escaped.md', {
          allowedFolders: ['Projects'],
          excludedFolders: [],
        }),
      VaultPathSecurityError,
    );
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

/* ========================================================================== */
/*  2. Built-in Secret Redaction & Remote LLM Egress Protection               */
/* ========================================================================== */

test('Secret Redactor: strips OpenAI, Composite API, GitHub, AWS & DB credentials while preserving benign text', () => {
  const note = [
    '# Deployment Runbook',
    `OPENAI_API_KEY=${FAKE_OPENAI_KEY}`,
    `PROVIDER_COMPOSITE_KEY=${FAKE_COMPOSITE_KEY}`,
    `GITHUB_TOKEN=${FAKE_GITHUB_TOKEN}`,
    `AWS_ACCESS_KEY_ID=${FAKE_AWS_ACCESS}`,
    `AWS_SECRET_ACCESS_KEY=${FAKE_AWS_SECRET}`,
    `DATABASE_URL=${FAKE_DB_URI}`,
    'Commit SHA-256 hash: 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    'Example placeholder: sk-your_api_key_here_placeholder',
  ].join('\n');

  const result = redactText(note);
  assert.ok(result.redactionCount >= 6, `Expected >= 6 redactions, got ${result.redactionCount}`);
  assert.equal(result.redactedText.includes(FAKE_OPENAI_KEY), false);
  assert.equal(result.redactedText.includes(FAKE_COMPOSITE_KEY), false);
  assert.equal(result.redactedText.includes(FAKE_GITHUB_TOKEN), false);
  assert.equal(result.redactedText.includes(FAKE_AWS_ACCESS), false);
  assert.equal(result.redactedText.includes(FAKE_AWS_SECRET), false);
  assert.equal(result.redactedText.includes(FAKE_DB_URI), false);

  assert.match(result.redactedText, /\[REDACTED_OPENAI_KEY_1\]/);
  assert.match(result.redactedText, /\[REDACTED_COMPOSITE_API_KEY_1\]/);
  assert.match(result.redactedText, /\[REDACTED_GITHUB_TOKEN_1\]/);
  assert.match(result.redactedText, /\[REDACTED_AWS_ACCESS_KEY_1\]/);
  assert.match(result.redactedText, /\[REDACTED_AWS_SECRET_KEY_1\]/);
  assert.match(result.redactedText, /\[REDACTED_DATABASE_URI_1\]/);

  // Benign SHA-256 commit hash & obvious placeholder must NOT be falsely redacted
  assert.ok(result.redactedText.includes('9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08'));
  assert.ok(result.redactedText.includes('sk-your_api_key_here_placeholder'));

  // Inline suppression comment respected
  const suppressed = detectSecrets(`OPENAI_API_KEY=${FAKE_OPENAI_KEY} <!-- vaultbridge-ignore -->`);
  assert.equal(suppressed.length, 0);
});

test('LLM Client: enforces Zero-Telemetry Local-Only Lock and redacts secrets before remote DeepSeek call', async () => {
  assert.equal(isLocalEndpoint('http://127.0.0.1:11434/v1/chat/completions'), true);
  assert.equal(isLocalEndpoint('http://localhost:1234/v1/chat/completions'), true);
  assert.equal(isLocalEndpoint('https://api.deepseek.com/v1/chat/completions'), false);

  // Zero-Telemetry Lock must block outbound remote API requests
  const lockedClient = new VaultBridgeLlmClient({
    provider: 'deepseek',
    endpointUrl: 'https://api.deepseek.com/v1/chat/completions',
    model: 'deepseek-chat',
    zeroTelemetryMode: true,
    redactSecretsBeforeSend: true,
  });

  await assert.rejects(
    () => lockedClient.chat([{ role: 'user', content: 'Summarize my vault' }]),
    ZeroTelemetryViolationError,
  );

  // When Zero-Telemetry Lock is OFF, remote DeepSeek call must redact all secrets before transmission
  let capturedBody = '';
  const mockFetch = async (_url, init) => {
    capturedBody = String(init?.body ?? '');
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      async text() {
        return JSON.stringify({
          model: 'deepseek-chat',
          choices: [{ message: { content: 'Clean summary produced without seeing raw keys.' } }],
        });
      },
    };
  };

  const remoteClient = new VaultBridgeLlmClient(
    {
      provider: 'deepseek',
      endpointUrl: 'https://api.deepseek.com/v1/chat/completions',
      model: 'deepseek-chat',
      apiKey: 'mock-transport-token',
      zeroTelemetryMode: false,
      redactSecretsBeforeSend: true,
    },
    mockFetch,
  );

  const response = await remoteClient.summarizeActiveNote({
    path: 'Projects/Keys.md',
    title: 'Keys',
    content: `Deploy uses ${FAKE_OPENAI_KEY}, ${FAKE_COMPOSITE_KEY}, ${FAKE_GITHUB_TOKEN}, and ${FAKE_AWS_ACCESS}.`,
  });

  assert.equal(response.isLocal, false);
  assert.equal(response.redactedSecretCount, 4);
  assert.equal(capturedBody.includes(FAKE_OPENAI_KEY), false);
  assert.equal(capturedBody.includes(FAKE_COMPOSITE_KEY), false);
  assert.equal(capturedBody.includes(FAKE_GITHUB_TOKEN), false);
  assert.equal(capturedBody.includes(FAKE_AWS_ACCESS), false);
  assert.ok(capturedBody.includes('[REDACTED_OPENAI_KEY_1]'));
  assert.ok(capturedBody.includes('[REDACTED_COMPOSITE_API_KEY_1]'));
  assert.ok(capturedBody.includes('[REDACTED_GITHUB_TOKEN_1]'));
  assert.ok(capturedBody.includes('[REDACTED_AWS_ACCESS_KEY_1]'));

  // Local Ollama endpoint succeeds even when Zero-Telemetry Local-Only Lock is ON
  const localOllamaClient = new VaultBridgeLlmClient(
    {
      provider: 'ollama',
      endpointUrl: 'http://127.0.0.1:11434/v1/chat/completions',
      model: 'qwen2.5:14b',
      zeroTelemetryMode: true,
      redactSecretsBeforeSend: true,
    },
    async () => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      async text() {
        return JSON.stringify({
          model: 'qwen2.5:14b',
          choices: [
            {
              message: {
                content: '```json\n{"title":"Local LLM Plan","summary":"Offline vault summary.","tags":["ollama","local-llm"],"category":"architecture"}\n```',
              },
            },
          ],
        });
      },
    }),
  );

  const fmSuggestion = await localOllamaClient.suggestFrontmatter({
    path: 'Projects/Ollama.md',
    title: 'Ollama',
    content: '# Local LLM Plan\nRunning qwen2.5 locally.',
  });
  assert.equal(fmSuggestion.title, 'Local LLM Plan');
  assert.deepEqual(fmSuggestion.tags, ['ollama', 'local-llm']);
  assert.equal(fmSuggestion.category, 'architecture');
});

/* ========================================================================== */
/*  3. Offline Pro License Key Validation & Feature Gating                    */
/* ========================================================================== */

test('Offline Pro License: validates genuine VBPRO keys, rejects tampered keys, gates Pro features', async () => {
  const validKey = generateProLicenseKey('AFDIAN-ORDER-2026-0001', '2026');
  assert.match(validKey, /^VBPRO-2026-[A-F0-9]{8}-[A-F0-9]{8}$/);

  // Valid key (case-insensitive & whitespace tolerant)
  const ok = validateProLicenseKey(`  ${validKey.toLowerCase()}  `);
  assert.equal(ok.valid, true);
  assert.equal(ok.tier, 'Pro');
  assert.equal(ok.edition, '2026');
  assert.equal(ok.normalizedKey, validKey);

  // Tampered checksum
  const lastChar = validKey.slice(-1);
  const flippedChar = lastChar === 'A' ? 'B' : 'A';
  const tamperedChecksum = validKey.slice(0, -1) + flippedChar;
  const bad1 = validateProLicenseKey(tamperedChecksum);
  assert.equal(bad1.valid, false);
  assert.equal(bad1.tier, 'Free');

  // Tampered payload
  const parts = validKey.split('-');
  parts[2] = parts[2] === '00000000' ? '11111111' : '00000000';
  const tamperedPayload = parts.join('-');
  assert.equal(validateProLicenseKey(tamperedPayload).valid, false);

  // Wrong prefix / empty / malformed
  assert.equal(validateProLicenseKey('').valid, false);
  assert.equal(validateProLicenseKey('SSAI-PRO-2026-A1B2C3D4-E5F60718').valid, false);
  assert.equal(validateProLicenseKey('VBPRO-2026-NOTHEX!!-E5F60718').valid, false);

  // assertProLicense throws ProLicenseRequiredError for Free tier
  assert.throws(() => assertProLicense('', 'Localhost MCP Server'), ProLicenseRequiredError);
  assert.throws(() => assertProLicense(tamperedChecksum, 'Custom Templates'), ProLicenseRequiredError);

  // Pro custom prompt template gated when no license key
  const proTemplate = BUILTIN_PROMPT_TEMPLATES.find((t) => t.isProCustom);
  assert.ok(proTemplate, 'Expected at least one Pro prompt template');
  const freeClient = new VaultBridgeLlmClient({
    provider: 'ollama',
    endpointUrl: 'http://127.0.0.1:11434/v1/chat/completions',
    model: 'qwen2.5:14b',
    zeroTelemetryMode: true,
    redactSecretsBeforeSend: true,
    licenseKey: '',
  });
  await assert.rejects(
    () =>
      freeClient.runPromptTemplate(proTemplate, {
        path: 'Projects/Idea.md',
        title: 'Idea',
        content: 'Raw draft note',
      }),
    ProLicenseRequiredError,
  );

  // Prompt variable substitution
  assert.equal(
    renderPromptTemplate('Title: {{title}} ({{tags}})', { title: 'MCP Spec', tags: 'mcp, ai' }),
    'Title: MCP Spec (mcp, ai)',
  );
});

/* ========================================================================== */
/*  4. Live 127.0.0.1 MCP JSON-RPC Server Against Real Temporary Vault        */
/* ========================================================================== */

test('MCP Bridge: rejects non-loopback hosts and gates server startup behind offline Pro key', async () => {
  const tmpVault = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-mcp-gate-'));
  const validKey = generateProLicenseKey('TEST-MCP-GATE', '2026');

  try {
    // Non-127.0.0.1 host rejected immediately in constructor
    assert.throws(
      () =>
        new VaultBridgeMcpServer({
          vaultRoot: tmpVault,
          licenseKey: validKey,
          host: '0.0.0.0',
          port: 0,
        }),
      McpSecurityError,
    );

    // Invalid/missing Pro key prevents MCP server from starting
    const unlicensedServer = new VaultBridgeMcpServer({
      vaultRoot: tmpVault,
      licenseKey: 'VBPRO-2026-DEADBEEF-00000000',
      host: '127.0.0.1',
      port: 0,
    });
    await assert.rejects(() => unlicensedServer.start(), ProLicenseRequiredError);
    assert.equal(unlicensedServer.isRunning(), false);
  } finally {
    fs.rmSync(tmpVault, { recursive: true, force: true });
  }
});

test('MCP Bridge: live 127.0.0.1 JSON-RPC server (initialize, tools/list, vault_search, vault_read_note, vault_append_daily, vault_backlinks)', async () => {
  const tmpVault = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-live-vault-'));
  const proKey = generateProLicenseKey('TEST-LIVE-MCP-001', '2026');
  const authToken = 'local-test-bearer-secret-42';

  // Populate realistic Markdown vault
  fs.mkdirSync(path.join(tmpVault, 'Projects'), { recursive: true });
  fs.mkdirSync(path.join(tmpVault, 'Daily'), { recursive: true });
  fs.mkdirSync(path.join(tmpVault, 'Private'), { recursive: true });
  fs.mkdirSync(path.join(tmpVault, '.obsidian'), { recursive: true });

  fs.writeFileSync(
    path.join(tmpVault, 'Projects', 'Architecture.md'),
    [
      '---',
      'title: VaultBridge Architecture',
      'tags:',
      '  - architecture',
      '  - mcp',
      '---',
      '',
      '# VaultBridge Architecture',
      '',
      'Connects Obsidian vaults to Ollama and [[DeepSeek Notes]] securely.',
      `Never leak OpenAI key ${FAKE_OPENAI_KEY} or GitHub token ${FAKE_GITHUB_TOKEN}.`,
    ].join('\n'),
    'utf8',
  );

  fs.writeFileSync(
    path.join(tmpVault, 'Projects', 'DeepSeek Notes.md'),
    [
      '# DeepSeek Coding Notes',
      '',
      'References [[Architecture]] for the local MCP server specification.',
      `Testing composite key ${FAKE_COMPOSITE_KEY} and AWS key ${FAKE_AWS_ACCESS}.`,
      '#llm #deepseek',
    ].join('\n'),
    'utf8',
  );

  fs.writeFileSync(
    path.join(tmpVault, 'Private', 'Diary.md'),
    [
      '# Private Diary',
      'Should never appear in search or backlinks even though it mentions [[Architecture]] and MCP.',
    ].join('\n'),
    'utf8',
  );

  fs.writeFileSync(
    path.join(tmpVault, '.obsidian', 'app.json'),
    JSON.stringify({ secretInternalConfig: true }),
    'utf8',
  );

  const server = new VaultBridgeMcpServer({
    vaultRoot: tmpVault,
    licenseKey: proKey,
    host: '127.0.0.1',
    port: 0, // Ephemeral loopback port
    allowedFolders: ['Projects', 'Daily'],
    excludedFolders: ['Private'],
    dailyNotesFolder: 'Daily',
    redactSecrets: true,
    authToken,
  });

  const started = await server.start();
  assert.equal(started.host, '127.0.0.1');
  assert.ok(started.port > 0);

  const rpc = async (payload, extraHeaders = {}) => {
    const res = await fetch(`http://127.0.0.1:${started.port}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
        ...extraHeaders,
      },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null };
  };

  try {
    // 1. Health endpoint
    const healthRes = await fetch(`http://127.0.0.1:${started.port}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.host, '127.0.0.1');
    assert.equal(health.redactSecrets, true);

    // 2. Reject missing Bearer token (401) & non-localhost Origin header (403 DNS-rebinding protection)
    const unauth = await fetch(`http://127.0.0.1:${started.port}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'ping' }),
    });
    assert.equal(unauth.status, 401);

    const evilOrigin = await rpc(
      { jsonrpc: '2.0', id: 0, method: 'ping' },
      { Origin: 'https://evil-attacker.example' },
    );
    assert.equal(evilOrigin.status, 403);

    // 3. MCP initialize
    const init = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    assert.equal(init.status, 200);
    assert.equal(init.json.result.protocolVersion, '2024-11-05');
    assert.equal(init.json.result.serverInfo.name, 'obsidian-vaultbridge-ai');

    // 4. MCP tools/list
    const toolsList = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.equal(toolsList.status, 200);
    const toolNames = toolsList.json.result.tools.map((t) => t.name);
    assert.deepEqual(toolNames, [
      'vault_search',
      'vault_read_note',
      'vault_append_daily',
      'vault_backlinks',
    ]);

    // 5. tools/call -> vault_search (finds allowed notes, redacts secrets, hides Private/ and .obsidian/)
    const search = await rpc({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'vault_search', arguments: { query: 'MCP' } },
    });
    assert.equal(search.status, 200);
    assert.equal(search.json.result.isError, false);
    const searchData = search.json.result.structuredContent;
    const returnedPaths = searchData.results.map((r) => r.path);
    assert.ok(returnedPaths.includes('Projects/Architecture.md'));
    assert.ok(returnedPaths.includes('Projects/DeepSeek Notes.md'));
    assert.equal(returnedPaths.includes('Private/Diary.md'), false);
    // Verify secrets never appear in search snippets
    const searchSerialized = JSON.stringify(searchData);
    assert.equal(searchSerialized.includes(FAKE_OPENAI_KEY), false);
    assert.equal(searchSerialized.includes(FAKE_COMPOSITE_KEY), false);
    assert.equal(searchSerialized.includes(FAKE_GITHUB_TOKEN), false);
    assert.equal(searchSerialized.includes(FAKE_AWS_ACCESS), false);

    // 6. tools/call -> vault_read_note (allowed note redacted + blocks traversal / Private / .obsidian)
    const readOk = await rpc({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'vault_read_note', arguments: { path: 'Projects/Architecture.md' } },
    });
    assert.equal(readOk.json.result.isError, false);
    const noteData = readOk.json.result.structuredContent;
    assert.equal(noteData.title, 'VaultBridge Architecture');
    assert.equal(noteData.redactedSecretCount, 2);
    assert.equal(noteData.content.includes(FAKE_OPENAI_KEY), false);
    assert.equal(noteData.content.includes(FAKE_GITHUB_TOKEN), false);
    assert.ok(noteData.content.includes('[REDACTED_OPENAI_KEY_1]'));
    assert.ok(noteData.content.includes('[REDACTED_GITHUB_TOKEN_1]'));
    assert.deepEqual(noteData.outgoingLinks, ['DeepSeek Notes']);

    for (const badPath of ['../outside.md', '.obsidian/app.json', 'Private/Diary.md']) {
      const blocked = await rpc({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'vault_read_note', arguments: { path: badPath } },
      });
      assert.equal(blocked.json.result.isError, true, `Expected vault_read_note to block "${badPath}"`);
    }

    // 7. tools/call -> vault_append_daily (writes real daily note on disk & blocks traversal date)
    const append1 = await rpc({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'vault_append_daily',
        arguments: {
          date: '2026-12-23',
          heading: 'Cursor Agent Check-in',
          tags: ['mcp', 'shipped'],
          content: 'Verified VaultBridge AI localhost MCP bridge end-to-end.',
        },
      },
    });
    assert.equal(append1.json.result.isError, false);
    assert.equal(append1.json.result.structuredContent.path, 'Daily/2026-12-23.md');
    assert.equal(append1.json.result.structuredContent.created, true);

    const append2 = await rpc({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'vault_append_daily',
        arguments: {
          date: '2026-12-23',
          content: 'Second appended line linking [[Architecture]].',
        },
      },
    });
    assert.equal(append2.json.result.isError, false);
    assert.equal(append2.json.result.structuredContent.created, false);

    const dailyOnDisk = fs.readFileSync(path.join(tmpVault, 'Daily', '2026-12-23.md'), 'utf8');
    assert.ok(dailyOnDisk.includes('Cursor Agent Check-in'));
    assert.ok(dailyOnDisk.includes('#mcp #shipped'));
    assert.ok(dailyOnDisk.includes('Second appended line linking [[Architecture]].'));

    const maliciousDate = await rpc({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: {
        name: 'vault_append_daily',
        arguments: { date: '../../.obsidian/pwn', content: 'nope' },
      },
    });
    assert.equal(maliciousDate.json.result.isError, true);

    // 8. tools/call -> vault_backlinks (includes Projects/DeepSeek Notes.md & Daily/2026-12-23.md, excludes Private/Diary.md)
    const backlinks = await rpc({
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: { name: 'vault_backlinks', arguments: { target: 'Architecture' } },
    });
    assert.equal(backlinks.json.result.isError, false);
    const blPaths = backlinks.json.result.structuredContent.backlinks.map((b) => b.sourcePath);
    assert.ok(blPaths.includes('Projects/DeepSeek Notes.md'));
    assert.ok(blPaths.includes('Daily/2026-12-23.md'));
    assert.equal(blPaths.includes('Private/Diary.md'), false);

    // 9. MCP notifications/initialized -> 202 Accepted, resources/list & resources/read, tag filter & batch JSON-RPC
    const notifRes = await fetch(`http://127.0.0.1:${started.port}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    });
    assert.equal(notifRes.status, 202);

    const tagSearch = await rpc({
      jsonrpc: '2.0',
      id: 10,
      method: 'tools/call',
      params: { name: 'vault_search', arguments: { query: 'DeepSeek', tag: '#deepseek' } },
    });
    assert.equal(tagSearch.json.result.isError, false);
    assert.deepEqual(
      tagSearch.json.result.structuredContent.results.map((r) => r.path),
      ['Projects/DeepSeek Notes.md'],
    );

    const resourcesList = await rpc({ jsonrpc: '2.0', id: 11, method: 'resources/list' });
    const resourceUris = resourcesList.json.result.resources.map((r) => r.uri);
    assert.ok(resourceUris.includes('vault:///Projects/Architecture.md'));
    assert.equal(resourceUris.some((u) => u.includes('Private') || u.includes('.obsidian')), false);

    const resourceRead = await rpc({
      jsonrpc: '2.0',
      id: 12,
      method: 'resources/read',
      params: { uri: 'vault:///Projects/Architecture.md' },
    });
    assert.equal(resourceRead.json.result.contents[0].text.includes(FAKE_OPENAI_KEY), false);
    assert.ok(resourceRead.json.result.contents[0].text.includes('[REDACTED_OPENAI_KEY_1]'));

    const batchRes = await rpc([
      { jsonrpc: '2.0', id: 13, method: 'ping' },
      { jsonrpc: '2.0', id: 14, method: 'tools/list' },
    ]);
    assert.equal(batchRes.status, 200);
    assert.equal(Array.isArray(batchRes.json), true);
    assert.equal(batchRes.json.length, 2);

    // 10. Client snippet builder
    const snippets = buildMcpClientConfigs(started.port, authToken);
    assert.ok(snippets.cursorJson.includes(`http://127.0.0.1:${started.port}/mcp`));
    assert.ok(snippets.claudeDesktopJson.includes('mcp-remote'));
  } finally {
    await server.stop();
    assert.equal(server.isRunning(), false);
    fs.rmSync(tmpVault, { recursive: true, force: true });
  }
});

/* ========================================================================== */
/*  5. Frontmatter Structurer, Batch Auto-Linker & Semantic Index JSON        */
/* ========================================================================== */

test('Vault Ops: frontmatter merging, semantic index export, and safe batch auto-linker', () => {
  const original = [
    '---',
    'author: Dustin',
    'tags:',
    '  - existing',
    '---',
    '',
    '# Research Note',
    '',
    'We rely on VaultBridge Architecture for privacy.',
    '',
    '```ts',
    '// VaultBridge Architecture inside code block must stay untouched',
    '```',
  ].join('\n');

  const merged = mergeFrontmatter(original, {
    title: 'Research Note',
    summary: 'Evaluates local LLM bridge.',
    tags: ['mcp', 'existing', 'privacy'],
    updated: '2026-12-23',
    ai_structured: true,
  });

  const parsed = parseFrontmatter(merged);
  assert.equal(parsed.data.author, 'Dustin');
  assert.equal(parsed.data.summary, 'Evaluates local LLM bridge.');
  assert.equal(parsed.data.ai_structured, true);
  assert.deepEqual(parsed.data.tags, ['existing', 'mcp', 'privacy']);

  const autoLinked = applyAutoLinks(
    original,
    [{ basename: 'VaultBridge Architecture', path: 'Projects/VaultBridge Architecture.md' }],
    'Projects/Research.md',
  );
  assert.equal(autoLinked.linksAdded, 1);
  assert.ok(autoLinked.content.includes('We rely on [[VaultBridge Architecture]] for privacy.'));
  assert.ok(
    autoLinked.content.includes('// VaultBridge Architecture inside code block must stay untouched'),
  );

  const index = buildSemanticIndex([
    { path: 'Projects/Research.md', content: autoLinked.content },
    {
      path: 'Projects/VaultBridge Architecture.md',
      content: '# VaultBridge Architecture\nLocalhost MCP bridge specification.',
    },
  ]);
  assert.equal(index.noteCount, 2);
  const archEntry = index.notes.find((n) => n.path === 'Projects/VaultBridge Architecture.md');
  assert.deepEqual(archEntry?.backlinks, ['Projects/Research.md']);
});

/* ========================================================================== */
/*  6. Obsidian Release Artifacts, Bundle & Zip Integrity Verification        */
/* ========================================================================== */

test('Release Artifacts: manifest.json, versions.json, main.js CJS bundle & .zip archive integrity', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'manifest.json'), 'utf8'));
  const versions = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'versions.json'), 'utf8'));
  const mainJsPath = path.join(PROJECT_ROOT, 'main.js');
  const stylesPath = path.join(PROJECT_ROOT, 'styles.css');
  const zipPath = path.join(PROJECT_ROOT, 'dist', `obsidian-vaultbridge-ai-${manifest.version}.zip`);

  // Valid Obsidian Community Plugin manifest schema
  assert.equal(manifest.id, 'vaultbridge-ai');
  assert.equal(manifest.version, '1.0.0');
  assert.equal(manifest.minAppVersion, '1.5.0');
  assert.equal(manifest.isDesktopOnly, true);
  assert.equal(/obsidian/i.test(manifest.id), false);
  assert.equal(/obsidian/i.test(manifest.name), false);
  assert.ok(manifest.description.endsWith('.'));
  assert.equal(versions['1.0.0'], '1.5.0');

  assert.equal(fs.existsSync(mainJsPath), true);
  assert.equal(fs.existsSync(stylesPath), true);
  assert.ok(fs.statSync(stylesPath).size > 200);

  // Syntax check bundled main.js
  execFileSync(process.execPath, ['--check', mainJsPath]);

  // Verify bundled main.js references require("obsidian") and loads cleanly with an Obsidian mock
  const bundleSrc = fs.readFileSync(mainJsPath, 'utf8');
  assert.ok(bundleSrc.includes('require("obsidian")'), 'main.js must externalize require("obsidian")');

  const origLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'obsidian') {
      return {
        App: class {},
        FileSystemAdapter: class {},
        FuzzySuggestModal: class {},
        MarkdownView: class {},
        Modal: class {},
        Notice: class {},
        Plugin: class {},
        PluginSettingTab: class {},
        Setting: class {},
        TFile: class {},
        normalizePath: (p) => String(p).replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''),
        requestUrl: async () => ({ status: 200, text: '{}' }),
      };
    }
    return origLoad.call(this, request, parent, isMain);
  };
  try {
    const req = Module.createRequire(import.meta.url);
    delete req.cache[req.resolve(mainJsPath)];
    const loaded = req(mainJsPath);
    const PluginCtor = loaded?.default ?? loaded;
    assert.equal(typeof PluginCtor, 'function', 'main.js must export VaultBridgePlugin class');
    assert.equal(typeof PluginCtor.prototype.onload, 'function');
    assert.equal(typeof PluginCtor.prototype.onunload, 'function');
  } finally {
    Module._load = origLoad;
  }

  // Verify dist zip archive integrity and expected entries
  assert.equal(fs.existsSync(zipPath), true, `Expected release zip at ${zipPath}`);
  execFileSync('unzip', ['-t', '-q', zipPath]);
  const listing = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const expectedEntry of [
    'vaultbridge-ai/manifest.json',
    'vaultbridge-ai/versions.json',
    'vaultbridge-ai/main.js',
    'vaultbridge-ai/styles.css',
  ]) {
    assert.ok(listing.includes(expectedEntry), `Zip missing required entry: ${expectedEntry}`);
  }
});
