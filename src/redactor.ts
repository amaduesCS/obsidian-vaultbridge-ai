/**
 * Obsidian VaultBridge AI — Zero-Dependency Secret & PII Redaction Engine
 *
 * Strips live API keys, tokens, private keys, database credentials, and optional PII
 * before sending Markdown notes to remote LLMs or returning note excerpts over localhost MCP.
 * Deterministic placeholder indexing preserves semantic coherence for LLM reasoning.
 */

export type SecretSeverity = 'Critical' | 'High' | 'Medium';

export interface RedactOptions {
  includePii?: boolean;
  customPatterns?: CustomSecretRule[];
  respectIgnoreComments?: boolean;
}

export interface CustomSecretRule {
  id: string;
  name: string;
  pattern: string;
  flags?: string;
  severity?: SecretSeverity;
  placeholder?: string;
}

export interface SecretFinding {
  ruleId: string;
  name: string;
  severity: SecretSeverity;
  placeholder: string;
  start: number;
  end: number;
  line: number;
  preview: string;
}

export interface RedactionResult {
  redactedText: string;
  findings: SecretFinding[];
  redactionCount: number;
  summaryByCategory: Record<string, number>;
  restoreMap: Record<string, string>;
}

interface BuiltinRule {
  id: string;
  name: string;
  severity: SecretSeverity;
  isPii?: boolean;
  regex: RegExp;
  transformMatch?: (match: string) => string;
  classify: (match: string) => string;
  validate: (match: string, context: { text: string; startOffset: number }) => boolean;
}

const ASSET_EXTENSION_TLDS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico', 'bmp', 'tiff', 'avif',
  'css', 'scss', 'less', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'json',
  'md', 'mdx', 'lock', 'yml', 'yaml', 'xml', 'html', 'htm', 'pdf', 'zip',
  'gz', 'tar', 'tgz', 'map', 'wasm', 'min', 'txt', 'csv', 'log', 'env',
  'py', 'go', 'rs', 'java', 'rb', 'php', 'swift', 'kt', 'sh', 'bat',
]);

const DUMMY_SUBSTRINGS = [
  'your_api_key',
  'your-api-key',
  'your_key_here',
  'your-key-here',
  'placeholder',
  'replace_me',
  'replace-me',
  'insert_here',
  'insert-here',
  'dummy_secret',
  'dummy-secret',
  'changeme',
  'change_me',
  'test_key_only',
  'xxxxxxxx',
  '00000000',
  '11111111',
  'aaaaaaaa',
];

const EVM_NEGATIVE_CONTEXT =
  /\b(sha[-_]?256|sha[-_]?512|sha[-_]?1|md5|hash|tx[-_]?hash|transaction[-_]?hash|block[-_]?hash|parent[-_]?hash|state[-_]?root|merkle|keccak|commit|checksum|digest|integrity|fingerprint|content[-_]?id|cid|topic\d?|public[-_]?key|pubkey|pub[-_]?key|bytecode|init[-_]?code|signature|sig)\b/i;

const EVM_POSITIVE_CONTEXT =
  /\b(private[-_]?key|priv[-_]?key|privkey|private|secret[-_]?key|secret|wallet[-_]?key|signer[-_]?key|signer|deployer[-_]?key|owner[-_]?key|evm[-_]?key|eth[-_]?key|mnemonic|pk)\b|(?:\bkey\s*[:=])/i;

const AWS_SECRET_CONTEXT =
  /(?:aws[_-]?secret[_-]?(?:access[_-]?)?key|secret[_-]?access[_-]?key)\s*[:=]\s*['"`]?([A-Za-z0-9/+=]{40})['"`]?/gi;

const INLINE_IGNORE_MARKER = /vaultbridge-ignore(?:-line)?/i;

function shannonEntropy(value: string): number {
  if (!value) return 0;
  const counts = Object.create(null) as Record<string, number>;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    counts[ch] = (counts[ch] || 0) + 1;
  }
  let entropy = 0;
  const len = value.length;
  for (const ch in counts) {
    const p = counts[ch] / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

function isObviousPlaceholder(value: string): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  for (const marker of DUMMY_SUBSTRINGS) {
    if (lower.includes(marker)) {
      return true;
    }
  }
  const counts = Object.create(null) as Record<string, number>;
  let maxCount = 0;
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    const next = (counts[ch] || 0) + 1;
    counts[ch] = next;
    if (next > maxCount) maxCount = next;
  }
  if (lower.length >= 8 && maxCount / lower.length >= 0.7) {
    return true;
  }
  if (lower.length >= 12) {
    for (let unitLen = 1; unitLen <= 4; unitLen++) {
      const unit = lower.slice(0, unitLen);
      const repeated = unit.repeat(Math.ceil(lower.length / unitLen)).slice(0, lower.length);
      if (repeated === lower) {
        return true;
      }
    }
  }
  return false;
}

function decodeBase64Url(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    return Buffer.from(normalized + pad, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

function trimTrailingDelimiters(raw: string): string {
  let end = raw.length;
  while (end > 0) {
    const ch = raw[end - 1];
    if (ch === ',' || ch === ';' || ch === ')' || ch === ']' || ch === '}' || ch === '.') {
      end--;
    } else {
      break;
    }
  }
  return raw.slice(0, end);
}

function lastMatchIndex(regex: RegExp, str: string): number {
  if (!str) return -1;
  const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
  const gRegex = new RegExp(regex.source, flags);
  let lastIdx = -1;
  let m: RegExpExecArray | null;
  while ((m = gRegex.exec(str)) !== null) {
    lastIdx = m.index;
    if (m[0].length === 0) gRegex.lastIndex++;
  }
  return lastIdx;
}

function maskPreview(secret: string): string {
  if (secret.length <= 8) return '****';
  return `${secret.slice(0, 4)}...${secret.slice(-4)}`;
}

const BUILTIN_RULES: BuiltinRule[] = [
  {
    id: 'pem_private_key',
    name: 'PEM Private Key',
    severity: 'Critical',
    regex:
      /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----(?:(?:[\r\n]+|\\n)[\s\S]{0,8192}?-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----)?/g,
    classify: () => 'PRIVATE_KEY',
    validate: () => true,
  },
  {
    id: 'ai_provider_key',
    name: 'AI Provider API Key (OpenAI / Anthropic / DeepSeek / MiniMax)',
    severity: 'Critical',
    regex:
      /(?<![A-Za-z0-9_-])(sk-(?:proj|ant-api\d{2}|ant|cp|svcacct|or-v1|None)-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9]{20,})(?![A-Za-z0-9_-])/g,
    classify(match) {
      if (match.startsWith('sk-ant-')) return 'ANTHROPIC_KEY';
      if (match.startsWith('sk-cp-')) return 'MINIMAX_KEY';
      return 'OPENAI_KEY';
    },
    validate(match) {
      const suffix = match.replace(/^sk-(?:proj|ant-api\d{2}|ant|cp|svcacct|or-v1|None)-|^sk-/, '');
      if (suffix.length < 16) return false;
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 2.8;
    },
  },
  {
    id: 'composite_hex_api_key',
    name: 'Composite Hex API Key',
    severity: 'Critical',
    regex: /(?<![0-9a-fA-F])([0-9a-f]{32}\.[A-Za-z0-9]{12,24})(?![A-Za-z0-9_])/g,
    classify: () => 'COMPOSITE_API_KEY',
    validate(match) {
      const [idPart, secretPart] = match.split('.');
      if (!idPart || !secretPart) return false;
      if (isObviousPlaceholder(idPart) || isObviousPlaceholder(secretPart)) return false;
      return shannonEntropy(idPart) >= 2.5 && shannonEntropy(secretPart) >= 2.5;
    },
  },
  {
    id: 'github_token',
    name: 'GitHub Access Token',
    severity: 'Critical',
    regex: /(?<![A-Za-z0-9_])(gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{22,255})(?![A-Za-z0-9_])/g,
    classify: () => 'GITHUB_TOKEN',
    validate(match) {
      const suffix = match.replace(/^(?:gh[pousr]_|github_pat_)/, '');
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 2.8;
    },
  },
  {
    id: 'aws_access_key',
    name: 'AWS Access Key ID',
    severity: 'Critical',
    regex: /(?<![A-Za-z0-9_-])((?:AKIA|ASIA)[0-9A-Z]{16})(?![A-Za-z0-9_-])/g,
    classify: () => 'AWS_ACCESS_KEY',
    validate(match) {
      const suffix = match.slice(4);
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 2.5;
    },
  },
  {
    id: 'google_api_key',
    name: 'Google Cloud / Gemini API Key',
    severity: 'Critical',
    regex: /(?<![A-Za-z0-9_-])(AIza[0-9A-Za-z_-]{35})(?![A-Za-z0-9_-])/g,
    classify: () => 'GOOGLE_API_KEY',
    validate(match) {
      const suffix = match.slice(4);
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 3.0;
    },
  },
  {
    id: 'payment_chat_secret',
    name: 'Stripe / Slack / Webhook Secret',
    severity: 'Critical',
    regex:
      /(?<![A-Za-z0-9_-])((?:sk|rk)_live_[0-9A-Za-z]{16,}|xox[baprs]-[0-9A-Za-z-]{10,}|whsec_[0-9A-Za-z]{16,})(?![A-Za-z0-9_-])/g,
    classify(match) {
      if (match.startsWith('xox')) return 'SLACK_TOKEN';
      if (match.startsWith('whsec_')) return 'WEBHOOK_SECRET';
      return 'STRIPE_KEY';
    },
    validate(match) {
      const suffix = match.replace(/^(?:(?:sk|rk)_live_|xox[baprs]-|whsec_)/, '');
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 2.5;
    },
  },
  {
    id: 'jwt_token',
    name: 'JSON Web Token (JWT)',
    severity: 'High',
    regex: /(?<![A-Za-z0-9_-])(eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})(?![A-Za-z0-9_-])/g,
    classify: () => 'JWT_TOKEN',
    validate(match) {
      const parts = match.split('.');
      if (parts.length !== 3) return false;
      const headerStr = decodeBase64Url(parts[0]);
      const payloadStr = decodeBase64Url(parts[1]);
      if (!headerStr || !payloadStr) return false;
      try {
        const header: unknown = JSON.parse(headerStr);
        const payload: unknown = JSON.parse(payloadStr);
        return Boolean(header && typeof header === 'object' && payload && typeof payload === 'object');
      } catch {
        return false;
      }
    },
  },
  {
    id: 'database_uri',
    name: 'Database Connection URI with Credentials',
    severity: 'Critical',
    regex:
      /\b((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?|mssql):\/\/[^\s'"`<>]*:[^\s'"`<>@]+@[^\s'"`<>]+)/gi,
    transformMatch: (match) => trimTrailingDelimiters(match),
    classify: () => 'DATABASE_URI',
    validate(match) {
      const schemeEnd = match.indexOf('://');
      if (schemeEnd === -1) return false;
      const rest = match.slice(schemeEnd + 3);
      const atIdx = rest.lastIndexOf('@');
      if (atIdx === -1) return false;
      const creds = rest.slice(0, atIdx);
      const colonIdx = creds.indexOf(':');
      if (colonIdx === -1) return false;
      const password = creds.slice(colonIdx + 1);
      if (!password) return false;
      if (
        password.includes('${') ||
        password.includes('{{') ||
        (password.startsWith('<') && password.endsWith('>')) ||
        password.startsWith('$') ||
        password.includes('process.env') ||
        password.includes('os.environ')
      ) {
        return false;
      }
      return rest.slice(atIdx + 1).length > 0;
    },
  },
  {
    id: 'evm_private_key',
    name: 'EVM / Hex Private Key (Context-Aware)',
    severity: 'Critical',
    regex: /(?<![0-9a-fA-F])((?:0x)?[0-9a-fA-F]{64})(?![0-9a-fA-F])/g,
    classify: () => 'EVM_PRIVATE_KEY',
    validate(match, context) {
      const hexBody = match.startsWith('0x') || match.startsWith('0X') ? match.slice(2) : match;
      if (isObviousPlaceholder(hexBody)) return false;
      if (shannonEntropy(hexBody.toLowerCase()) < 3.0) return false;

      const lineStart = context.text.lastIndexOf('\n', Math.max(0, context.startOffset - 1)) + 1;
      const sameLineBefore = context.text.slice(lineStart, context.startOffset);
      const widerBefore = context.text.slice(Math.max(0, context.startOffset - 100), context.startOffset);

      const sameLineNeg = lastMatchIndex(EVM_NEGATIVE_CONTEXT, sameLineBefore);
      const sameLinePos = lastMatchIndex(EVM_POSITIVE_CONTEXT, sameLineBefore);

      if (sameLineNeg !== -1 && sameLineNeg >= sameLinePos) return false;
      if (sameLinePos !== -1) return true;

      const widerNeg = lastMatchIndex(EVM_NEGATIVE_CONTEXT, widerBefore);
      const widerPos = lastMatchIndex(EVM_POSITIVE_CONTEXT, widerBefore);
      if (widerNeg !== -1 && widerNeg >= widerPos) return false;
      return widerPos !== -1;
    },
  },
  {
    id: 'email_address',
    name: 'Email Address (PII)',
    severity: 'Medium',
    isPii: true,
    regex:
      /(?<![A-Za-z0-9._%+-])([a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,12})(?![A-Za-z0-9._%+-])/g,
    classify: () => 'EMAIL',
    validate(match) {
      const [local, domain] = match.split('@');
      if (!local || !domain) return false;
      if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
      const tld = domain.slice(domain.lastIndexOf('.') + 1).toLowerCase();
      return !ASSET_EXTENSION_TLDS.has(tld);
    },
  },
  {
    id: 'phone_number',
    name: 'Phone Number (CN +86 / International PII)',
    severity: 'Medium',
    isPii: true,
    regex:
      /(?<![0-9A-Za-z_.-])(\+86[\s-]?1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}|1[3-9]\d{9}|\+[1-9]\d{0,2}[\s.-](?:\(?\d{2,4}\)?[\s.-]){1,3}\d{3,4}|\(\d{3}\)\s?\d{3}[-.\s]\d{4}|[2-9]\d{2}-\d{3}-\d{4})(?![0-9A-Za-z_.-])/g,
    classify: () => 'PHONE',
    validate(match, context) {
      const digits = match.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) return false;
      if (/^(\d)\1{9,}$/.test(digits)) return false;
      if (/^1[3-9]\d{9}$/.test(match)) {
        const prev = context.startOffset > 0 ? context.text[context.startOffset - 1] : '';
        if (prev === '.') return false;
      }
      return true;
    },
  },
  {
    id: 'private_ipv4',
    name: 'Private IPv4 Address (PII)',
    severity: 'Medium',
    isPii: true,
    regex:
      /(?<![0-9A-Za-z._-])((?:10\.(?:25[0-5]|2[0-4]\d|1?\d?\d)|172\.(?:1[6-9]|2\d|3[01])|192\.168|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])|169\.254)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d))(?![0-9A-Za-z._-])/g,
    classify: () => 'PRIVATE_IP',
    validate: (match) => match !== '127.0.0.1' && match !== '0.0.0.0',
  },
];

function computeLineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

function offsetToLine(lineStarts: number[], offset: number): number {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= offset) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return Math.max(1, hi + 1);
}

function isLineSuppressed(text: string, lineStarts: number[], lineNumber: number): boolean {
  const idx = lineNumber - 1;
  const start = lineStarts[idx] ?? 0;
  const end = lineStarts[idx + 1] ?? text.length;
  const lineText = text.slice(start, end);
  return INLINE_IGNORE_MARKER.test(lineText);
}

interface RawMatch {
  ruleId: string;
  name: string;
  severity: SecretSeverity;
  category: string;
  value: string;
  start: number;
  end: number;
  line: number;
}

const SEVERITY_WEIGHT: Record<SecretSeverity, number> = {
  Critical: 3,
  High: 2,
  Medium: 1,
};

function collectRawMatches(text: string, options: RedactOptions = {}): RawMatch[] {
  if (!text) return [];
  const includePii = Boolean(options.includePii);
  const respectIgnore = options.respectIgnoreComments !== false;
  const lineStarts = computeLineStarts(text);
  const raw: RawMatch[] = [];

  for (const rule of BUILTIN_RULES) {
    if (rule.isPii && !includePii) continue;
    const re = new RegExp(rule.regex.source, rule.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const matched = rule.transformMatch ? rule.transformMatch(m[0]) : m[0];
      const start = m.index;
      const end = start + matched.length;
      if (matched.length === 0) {
        re.lastIndex++;
        continue;
      }
      const line = offsetToLine(lineStarts, start);
      if (respectIgnore && isLineSuppressed(text, lineStarts, line)) {
        continue;
      }
      if (!rule.validate(matched, { text, startOffset: start })) {
        continue;
      }
      raw.push({
        ruleId: rule.id,
        name: rule.name,
        severity: rule.severity,
        category: rule.classify(matched),
        value: matched,
        start,
        end,
        line,
      });
    }
  }

  // Context-aware AWS_SECRET_ACCESS_KEY value detection
  {
    const re = new RegExp(AWS_SECRET_CONTEXT.source, AWS_SECRET_CONTEXT.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const secretVal = m[1];
      if (!secretVal || isObviousPlaceholder(secretVal) || shannonEntropy(secretVal) < 3.2) {
        continue;
      }
      const relIdx = m[0].lastIndexOf(secretVal);
      const start = m.index + relIdx;
      const end = start + secretVal.length;
      const line = offsetToLine(lineStarts, start);
      if (respectIgnore && isLineSuppressed(text, lineStarts, line)) {
        continue;
      }
      raw.push({
        ruleId: 'aws_secret_access_key',
        name: 'AWS Secret Access Key',
        severity: 'Critical',
        category: 'AWS_SECRET_KEY',
        value: secretVal,
        start,
        end,
        line,
      });
    }
  }

  // Optional custom regex rules
  if (Array.isArray(options.customPatterns)) {
    for (const custom of options.customPatterns) {
      if (!custom || !custom.pattern) continue;
      let re: RegExp;
      try {
        const flags = custom.flags?.includes('g') ? custom.flags : `${custom.flags ?? ''}g`;
        re = new RegExp(custom.pattern, flags);
      } catch {
        continue;
      }
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        if (!m[0]) {
          re.lastIndex++;
          continue;
        }
        const start = m.index;
        const end = start + m[0].length;
        const line = offsetToLine(lineStarts, start);
        if (respectIgnore && isLineSuppressed(text, lineStarts, line)) {
          continue;
        }
        raw.push({
          ruleId: custom.id || 'custom_secret',
          name: custom.name || 'Custom Secret Rule',
          severity: custom.severity || 'High',
          category: (custom.placeholder || 'CUSTOM_SECRET').toUpperCase().replace(/[^A-Z0-9_]/g, '_'),
          value: m[0],
          start,
          end,
          line,
        });
      }
    }
  }

  // Deduplicate overlapping matches: prefer earlier start, then higher severity, then longer span
  raw.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (SEVERITY_WEIGHT[b.severity] !== SEVERITY_WEIGHT[a.severity]) {
      return SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity];
    }
    return b.end - a.end;
  });

  const nonOverlapping: RawMatch[] = [];
  let cursor = -1;
  for (const item of raw) {
    if (item.start >= cursor) {
      nonOverlapping.push(item);
      cursor = item.end;
    }
  }

  return nonOverlapping;
}

/**
 * Scan text for secrets (and optionally PII) without modifying it.
 */
export function detectSecrets(text: string, options: RedactOptions = {}): SecretFinding[] {
  const matches = collectRawMatches(text, options);
  const categoryCounters = Object.create(null) as Record<string, number>;
  const valueToPlaceholder = new Map<string, string>();

  return matches.map((m) => {
    const mapKey = `${m.category}::${m.value}`;
    let placeholder = valueToPlaceholder.get(mapKey);
    if (!placeholder) {
      const nextIdx = (categoryCounters[m.category] || 0) + 1;
      categoryCounters[m.category] = nextIdx;
      placeholder = `[REDACTED_${m.category}_${nextIdx}]`;
      valueToPlaceholder.set(mapKey, placeholder);
    }
    return {
      ruleId: m.ruleId,
      name: m.name,
      severity: m.severity,
      placeholder,
      start: m.start,
      end: m.end,
      line: m.line,
      preview: maskPreview(m.value),
    };
  });
}

/**
 * Redact all detected secrets in text with deterministic placeholders like `[REDACTED_OPENAI_KEY_1]`.
 */
export function redactText(text: string, options: RedactOptions = {}): RedactionResult {
  if (!text) {
    return {
      redactedText: text ?? '',
      findings: [],
      redactionCount: 0,
      summaryByCategory: {},
      restoreMap: {},
    };
  }

  const matches = collectRawMatches(text, options);
  if (matches.length === 0) {
    return {
      redactedText: text,
      findings: [],
      redactionCount: 0,
      summaryByCategory: {},
      restoreMap: {},
    };
  }

  const categoryCounters = Object.create(null) as Record<string, number>;
  const valueToPlaceholder = new Map<string, string>();
  const restoreMap: Record<string, string> = {};
  const summaryByCategory: Record<string, number> = {};
  const findings: SecretFinding[] = [];

  let out = '';
  let lastPos = 0;

  for (const m of matches) {
    const mapKey = `${m.category}::${m.value}`;
    let placeholder = valueToPlaceholder.get(mapKey);
    if (!placeholder) {
      const nextIdx = (categoryCounters[m.category] || 0) + 1;
      categoryCounters[m.category] = nextIdx;
      placeholder = `[REDACTED_${m.category}_${nextIdx}]`;
      valueToPlaceholder.set(mapKey, placeholder);
      restoreMap[placeholder] = m.value;
    }

    summaryByCategory[m.category] = (summaryByCategory[m.category] || 0) + 1;
    findings.push({
      ruleId: m.ruleId,
      name: m.name,
      severity: m.severity,
      placeholder,
      start: m.start,
      end: m.end,
      line: m.line,
      preview: maskPreview(m.value),
    });

    out += text.slice(lastPos, m.start) + placeholder;
    lastPos = m.end;
  }

  out += text.slice(lastPos);

  return {
    redactedText: out,
    findings,
    redactionCount: findings.length,
    summaryByCategory,
    restoreMap,
  };
}

/**
 * Strictly determine whether an HTTP(S) endpoint targets the local loopback interface.
 */
export function isLocalEndpoint(endpointUrl: string): boolean {
  if (!endpointUrl || typeof endpointUrl !== 'string') return false;
  try {
    const parsed = new URL(endpointUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}
