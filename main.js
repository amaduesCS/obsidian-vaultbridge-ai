/*
 * Obsidian VaultBridge AI v1.0.0
 * Bundled CommonJS release artifact for Obsidian Desktop (Electron).
 * Source: https://github.com/Shah-Limon/obsidian-vaultbridge-ai
 */
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => VaultBridgePlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian2 = require("obsidian");

// src/license.ts
var import_crypto = require("crypto");
var LICENSE_PREFIX = "VBPRO";
var LICENSE_SALT = "Obsidian-VaultBridge-AI::OfflinePro::v1::LocalFirst";
var LICENSE_REGEX = /^VBPRO-([A-Z0-9]{4})-([A-F0-9]{8})-([A-F0-9]{8})$/;
var STOREFRONT_URLS = Object.freeze({
  afdian: "https://afdian.com/a/vaultbridge",
  mianbaoduo: "https://mbd.pub/o/vaultbridge",
  global: "https://github.com/Shah-Limon/obsidian-vaultbridge-ai#pro-tier-offline-license"
});
var ProLicenseRequiredError = class extends Error {
  code = "PRO_LICENSE_REQUIRED";
  feature;
  validation;
  constructor(feature, validation) {
    super(
      `VaultBridge AI Pro license required for ${feature}. ${validation.reason ?? "Activate an offline VBPRO key in plugin settings."}`
    );
    this.name = "ProLicenseRequiredError";
    this.feature = feature;
    this.validation = validation;
  }
};
function computeLicenseChecksum(edition, payload) {
  return (0, import_crypto.createHash)("sha256").update(`${LICENSE_SALT}:${LICENSE_PREFIX}-${edition}-${payload}`).digest("hex").slice(0, 8).toUpperCase();
}
function validateProLicenseKey(rawKey) {
  if (typeof rawKey !== "string" || !rawKey.trim()) {
    return {
      valid: false,
      tier: "Free",
      reason: "No Pro license key configured."
    };
  }
  const normalized = rawKey.trim().toUpperCase();
  const match = LICENSE_REGEX.exec(normalized);
  if (!match) {
    return {
      valid: false,
      tier: "Free",
      reason: "Invalid license key format. Expected VBPRO-XXXX-XXXXXXXX-XXXXXXXX."
    };
  }
  const [, edition, payload, providedChecksum] = match;
  const expectedChecksum = computeLicenseChecksum(edition, payload);
  const providedBuf = Buffer.from(providedChecksum, "utf8");
  const expectedBuf = Buffer.from(expectedChecksum, "utf8");
  if (providedBuf.length !== expectedBuf.length || !(0, import_crypto.timingSafeEqual)(providedBuf, expectedBuf)) {
    return {
      valid: false,
      tier: "Free",
      reason: "License key checksum verification failed (key may be mistyped or tampered)."
    };
  }
  return {
    valid: true,
    tier: "Pro",
    edition,
    payload,
    normalizedKey: normalized
  };
}
function isProUnlocked(rawKey) {
  return validateProLicenseKey(rawKey).valid;
}
function assertProLicense(rawKey, featureLabel) {
  const result = validateProLicenseKey(rawKey);
  if (!result.valid) {
    throw new ProLicenseRequiredError(featureLabel, result);
  }
  return result;
}

// src/redactor.ts
var ASSET_EXTENSION_TLDS = /* @__PURE__ */ new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "svg",
  "webp",
  "ico",
  "bmp",
  "tiff",
  "avif",
  "css",
  "scss",
  "less",
  "js",
  "mjs",
  "cjs",
  "ts",
  "tsx",
  "jsx",
  "json",
  "md",
  "mdx",
  "lock",
  "yml",
  "yaml",
  "xml",
  "html",
  "htm",
  "pdf",
  "zip",
  "gz",
  "tar",
  "tgz",
  "map",
  "wasm",
  "min",
  "txt",
  "csv",
  "log",
  "env",
  "py",
  "go",
  "rs",
  "java",
  "rb",
  "php",
  "swift",
  "kt",
  "sh",
  "bat"
]);
var DUMMY_SUBSTRINGS = [
  "your_api_key",
  "your-api-key",
  "your_key_here",
  "your-key-here",
  "placeholder",
  "replace_me",
  "replace-me",
  "insert_here",
  "insert-here",
  "dummy_secret",
  "dummy-secret",
  "changeme",
  "change_me",
  "test_key_only",
  "xxxxxxxx",
  "00000000",
  "11111111",
  "aaaaaaaa"
];
var EVM_NEGATIVE_CONTEXT = /\b(sha[-_]?256|sha[-_]?512|sha[-_]?1|md5|hash|tx[-_]?hash|transaction[-_]?hash|block[-_]?hash|parent[-_]?hash|state[-_]?root|merkle|keccak|commit|checksum|digest|integrity|fingerprint|content[-_]?id|cid|topic\d?|public[-_]?key|pubkey|pub[-_]?key|bytecode|init[-_]?code|signature|sig)\b/i;
var EVM_POSITIVE_CONTEXT = /\b(private[-_]?key|priv[-_]?key|privkey|private|secret[-_]?key|secret|wallet[-_]?key|signer[-_]?key|signer|deployer[-_]?key|owner[-_]?key|evm[-_]?key|eth[-_]?key|mnemonic|pk)\b|(?:\bkey\s*[:=])/i;
var AWS_SECRET_CONTEXT = /(?:aws[_-]?secret[_-]?(?:access[_-]?)?key|secret[_-]?access[_-]?key)\s*[:=]\s*['"`]?([A-Za-z0-9/+=]{40})['"`]?/gi;
var INLINE_IGNORE_MARKER = /vaultbridge-ignore(?:-line)?/i;
function shannonEntropy(value) {
  if (!value) return 0;
  const counts = /* @__PURE__ */ Object.create(null);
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
function isObviousPlaceholder(value) {
  if (!value) return true;
  const lower = value.toLowerCase();
  for (const marker of DUMMY_SUBSTRINGS) {
    if (lower.includes(marker)) {
      return true;
    }
  }
  const counts = /* @__PURE__ */ Object.create(null);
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
function decodeBase64Url(segment) {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - normalized.length % 4);
    return Buffer.from(normalized + pad, "base64").toString("utf8");
  } catch {
    return null;
  }
}
function trimTrailingDelimiters(raw) {
  let end = raw.length;
  while (end > 0) {
    const ch = raw[end - 1];
    if (ch === "," || ch === ";" || ch === ")" || ch === "]" || ch === "}" || ch === ".") {
      end--;
    } else {
      break;
    }
  }
  return raw.slice(0, end);
}
function lastMatchIndex(regex, str) {
  if (!str) return -1;
  const flags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  const gRegex = new RegExp(regex.source, flags);
  let lastIdx = -1;
  let m;
  while ((m = gRegex.exec(str)) !== null) {
    lastIdx = m.index;
    if (m[0].length === 0) gRegex.lastIndex++;
  }
  return lastIdx;
}
function maskPreview(secret) {
  if (secret.length <= 8) return "****";
  return `${secret.slice(0, 4)}...${secret.slice(-4)}`;
}
var BUILTIN_RULES = [
  {
    id: "pem_private_key",
    name: "PEM Private Key",
    severity: "Critical",
    regex: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----(?:(?:[\r\n]+|\\n)[\s\S]{0,8192}?-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----)?/g,
    classify: () => "PRIVATE_KEY",
    validate: () => true
  },
  {
    id: "ai_provider_key",
    name: "AI Provider API Key (OpenAI / Anthropic / DeepSeek / MiniMax)",
    severity: "Critical",
    regex: /(?<![A-Za-z0-9_-])(sk-(?:proj|ant-api\d{2}|ant|cp|svcacct|or-v1|None)-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9]{20,})(?![A-Za-z0-9_-])/g,
    classify(match) {
      if (match.startsWith("sk-ant-")) return "ANTHROPIC_KEY";
      if (match.startsWith("sk-cp-")) return "MINIMAX_KEY";
      return "OPENAI_KEY";
    },
    validate(match) {
      const suffix = match.replace(/^sk-(?:proj|ant-api\d{2}|ant|cp|svcacct|or-v1|None)-|^sk-/, "");
      if (suffix.length < 16) return false;
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 2.8;
    }
  },
  {
    id: "composite_hex_api_key",
    name: "Composite Hex API Key",
    severity: "Critical",
    regex: /(?<![0-9a-fA-F])([0-9a-f]{32}\.[A-Za-z0-9]{12,24})(?![A-Za-z0-9_])/g,
    classify: () => "COMPOSITE_API_KEY",
    validate(match) {
      const [idPart, secretPart] = match.split(".");
      if (!idPart || !secretPart) return false;
      if (isObviousPlaceholder(idPart) || isObviousPlaceholder(secretPart)) return false;
      return shannonEntropy(idPart) >= 2.5 && shannonEntropy(secretPart) >= 2.5;
    }
  },
  {
    id: "github_token",
    name: "GitHub Access Token",
    severity: "Critical",
    regex: /(?<![A-Za-z0-9_])(gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{22,255})(?![A-Za-z0-9_])/g,
    classify: () => "GITHUB_TOKEN",
    validate(match) {
      const suffix = match.replace(/^(?:gh[pousr]_|github_pat_)/, "");
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 2.8;
    }
  },
  {
    id: "aws_access_key",
    name: "AWS Access Key ID",
    severity: "Critical",
    regex: /(?<![A-Za-z0-9_-])((?:AKIA|ASIA)[0-9A-Z]{16})(?![A-Za-z0-9_-])/g,
    classify: () => "AWS_ACCESS_KEY",
    validate(match) {
      const suffix = match.slice(4);
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 2.5;
    }
  },
  {
    id: "google_api_key",
    name: "Google Cloud / Gemini API Key",
    severity: "Critical",
    regex: /(?<![A-Za-z0-9_-])(AIza[0-9A-Za-z_-]{35})(?![A-Za-z0-9_-])/g,
    classify: () => "GOOGLE_API_KEY",
    validate(match) {
      const suffix = match.slice(4);
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 3;
    }
  },
  {
    id: "payment_chat_secret",
    name: "Stripe / Slack / Webhook Secret",
    severity: "Critical",
    regex: /(?<![A-Za-z0-9_-])((?:sk|rk)_live_[0-9A-Za-z]{16,}|xox[baprs]-[0-9A-Za-z-]{10,}|whsec_[0-9A-Za-z]{16,})(?![A-Za-z0-9_-])/g,
    classify(match) {
      if (match.startsWith("xox")) return "SLACK_TOKEN";
      if (match.startsWith("whsec_")) return "WEBHOOK_SECRET";
      return "STRIPE_KEY";
    },
    validate(match) {
      const suffix = match.replace(/^(?:(?:sk|rk)_live_|xox[baprs]-|whsec_)/, "");
      if (isObviousPlaceholder(suffix)) return false;
      return shannonEntropy(suffix) >= 2.5;
    }
  },
  {
    id: "jwt_token",
    name: "JSON Web Token (JWT)",
    severity: "High",
    regex: /(?<![A-Za-z0-9_-])(eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})(?![A-Za-z0-9_-])/g,
    classify: () => "JWT_TOKEN",
    validate(match) {
      const parts = match.split(".");
      if (parts.length !== 3) return false;
      const headerStr = decodeBase64Url(parts[0]);
      const payloadStr = decodeBase64Url(parts[1]);
      if (!headerStr || !payloadStr) return false;
      try {
        const header = JSON.parse(headerStr);
        const payload = JSON.parse(payloadStr);
        return Boolean(header && typeof header === "object" && payload && typeof payload === "object");
      } catch {
        return false;
      }
    }
  },
  {
    id: "database_uri",
    name: "Database Connection URI with Credentials",
    severity: "Critical",
    regex: /\b((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?|mssql):\/\/[^\s'"`<>]*:[^\s'"`<>@]+@[^\s'"`<>]+)/gi,
    transformMatch: (match) => trimTrailingDelimiters(match),
    classify: () => "DATABASE_URI",
    validate(match) {
      const schemeEnd = match.indexOf("://");
      if (schemeEnd === -1) return false;
      const rest = match.slice(schemeEnd + 3);
      const atIdx = rest.lastIndexOf("@");
      if (atIdx === -1) return false;
      const creds = rest.slice(0, atIdx);
      const colonIdx = creds.indexOf(":");
      if (colonIdx === -1) return false;
      const password = creds.slice(colonIdx + 1);
      if (!password) return false;
      if (password.includes("${") || password.includes("{{") || password.startsWith("<") && password.endsWith(">") || password.startsWith("$") || password.includes("process.env") || password.includes("os.environ")) {
        return false;
      }
      return rest.slice(atIdx + 1).length > 0;
    }
  },
  {
    id: "evm_private_key",
    name: "EVM / Hex Private Key (Context-Aware)",
    severity: "Critical",
    regex: /(?<![0-9a-fA-F])((?:0x)?[0-9a-fA-F]{64})(?![0-9a-fA-F])/g,
    classify: () => "EVM_PRIVATE_KEY",
    validate(match, context) {
      const hexBody = match.startsWith("0x") || match.startsWith("0X") ? match.slice(2) : match;
      if (isObviousPlaceholder(hexBody)) return false;
      if (shannonEntropy(hexBody.toLowerCase()) < 3) return false;
      const lineStart = context.text.lastIndexOf("\n", Math.max(0, context.startOffset - 1)) + 1;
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
    }
  },
  {
    id: "email_address",
    name: "Email Address (PII)",
    severity: "Medium",
    isPii: true,
    regex: /(?<![A-Za-z0-9._%+-])([a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,12})(?![A-Za-z0-9._%+-])/g,
    classify: () => "EMAIL",
    validate(match) {
      const [local, domain] = match.split("@");
      if (!local || !domain) return false;
      if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
      const tld = domain.slice(domain.lastIndexOf(".") + 1).toLowerCase();
      return !ASSET_EXTENSION_TLDS.has(tld);
    }
  },
  {
    id: "phone_number",
    name: "Phone Number (CN +86 / International PII)",
    severity: "Medium",
    isPii: true,
    regex: /(?<![0-9A-Za-z_.-])(\+86[\s-]?1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}|1[3-9]\d{9}|\+[1-9]\d{0,2}[\s.-](?:\(?\d{2,4}\)?[\s.-]){1,3}\d{3,4}|\(\d{3}\)\s?\d{3}[-.\s]\d{4}|[2-9]\d{2}-\d{3}-\d{4})(?![0-9A-Za-z_.-])/g,
    classify: () => "PHONE",
    validate(match, context) {
      const digits = match.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 15) return false;
      if (/^(\d)\1{9,}$/.test(digits)) return false;
      if (/^1[3-9]\d{9}$/.test(match)) {
        const prev = context.startOffset > 0 ? context.text[context.startOffset - 1] : "";
        if (prev === ".") return false;
      }
      return true;
    }
  },
  {
    id: "private_ipv4",
    name: "Private IPv4 Address (PII)",
    severity: "Medium",
    isPii: true,
    regex: /(?<![0-9A-Za-z._-])((?:10\.(?:25[0-5]|2[0-4]\d|1?\d?\d)|172\.(?:1[6-9]|2\d|3[01])|192\.168|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])|169\.254)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d))(?![0-9A-Za-z._-])/g,
    classify: () => "PRIVATE_IP",
    validate: (match) => match !== "127.0.0.1" && match !== "0.0.0.0"
  }
];
function computeLineStarts(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}
function offsetToLine(lineStarts, offset) {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = lo + hi >> 1;
    if (lineStarts[mid] <= offset) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return Math.max(1, hi + 1);
}
function isLineSuppressed(text, lineStarts, lineNumber) {
  const idx = lineNumber - 1;
  const start = lineStarts[idx] ?? 0;
  const end = lineStarts[idx + 1] ?? text.length;
  const lineText = text.slice(start, end);
  return INLINE_IGNORE_MARKER.test(lineText);
}
var SEVERITY_WEIGHT = {
  Critical: 3,
  High: 2,
  Medium: 1
};
function collectRawMatches(text, options = {}) {
  if (!text) return [];
  const includePii = Boolean(options.includePii);
  const respectIgnore = options.respectIgnoreComments !== false;
  const lineStarts = computeLineStarts(text);
  const raw = [];
  for (const rule of BUILTIN_RULES) {
    if (rule.isPii && !includePii) continue;
    const re = new RegExp(rule.regex.source, rule.regex.flags);
    let m;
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
        line
      });
    }
  }
  {
    const re = new RegExp(AWS_SECRET_CONTEXT.source, AWS_SECRET_CONTEXT.flags);
    let m;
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
        ruleId: "aws_secret_access_key",
        name: "AWS Secret Access Key",
        severity: "Critical",
        category: "AWS_SECRET_KEY",
        value: secretVal,
        start,
        end,
        line
      });
    }
  }
  if (Array.isArray(options.customPatterns)) {
    for (const custom of options.customPatterns) {
      if (!custom || !custom.pattern) continue;
      let re;
      try {
        const flags = custom.flags?.includes("g") ? custom.flags : `${custom.flags ?? ""}g`;
        re = new RegExp(custom.pattern, flags);
      } catch {
        continue;
      }
      let m;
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
          ruleId: custom.id || "custom_secret",
          name: custom.name || "Custom Secret Rule",
          severity: custom.severity || "High",
          category: (custom.placeholder || "CUSTOM_SECRET").toUpperCase().replace(/[^A-Z0-9_]/g, "_"),
          value: m[0],
          start,
          end,
          line
        });
      }
    }
  }
  raw.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (SEVERITY_WEIGHT[b.severity] !== SEVERITY_WEIGHT[a.severity]) {
      return SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity];
    }
    return b.end - a.end;
  });
  const nonOverlapping = [];
  let cursor = -1;
  for (const item of raw) {
    if (item.start >= cursor) {
      nonOverlapping.push(item);
      cursor = item.end;
    }
  }
  return nonOverlapping;
}
function detectSecrets(text, options = {}) {
  const matches = collectRawMatches(text, options);
  const categoryCounters = /* @__PURE__ */ Object.create(null);
  const valueToPlaceholder = /* @__PURE__ */ new Map();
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
      preview: maskPreview(m.value)
    };
  });
}
function redactText(text, options = {}) {
  if (!text) {
    return {
      redactedText: text ?? "",
      findings: [],
      redactionCount: 0,
      summaryByCategory: {},
      restoreMap: {}
    };
  }
  const matches = collectRawMatches(text, options);
  if (matches.length === 0) {
    return {
      redactedText: text,
      findings: [],
      redactionCount: 0,
      summaryByCategory: {},
      restoreMap: {}
    };
  }
  const categoryCounters = /* @__PURE__ */ Object.create(null);
  const valueToPlaceholder = /* @__PURE__ */ new Map();
  const restoreMap = {};
  const summaryByCategory = {};
  const findings = [];
  let out = "";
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
      preview: maskPreview(m.value)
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
    restoreMap
  };
}
function isLocalEndpoint(endpointUrl) {
  if (!endpointUrl || typeof endpointUrl !== "string") return false;
  try {
    const parsed = new URL(endpointUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

// src/vault-ops.ts
var import_fs = __toESM(require("fs"));
var import_path = __toESM(require("path"));
var ALWAYS_BLOCKED_SEGMENTS = Object.freeze([
  ".git",
  ".trash",
  ".ds_store",
  "node_modules"
]);
var VaultPathSecurityError = class extends Error {
  code = "VAULT_PATH_DENIED";
  requestedPath;
  constructor(requestedPath, reason) {
    super(`Access denied for vault path "${requestedPath}": ${reason}`);
    this.name = "VaultPathSecurityError";
    this.requestedPath = requestedPath;
  }
};
function normalizeFolderEntry(folder) {
  return String(folder || "").trim().replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
}
function checkVaultRelativePath(rawPath, policy) {
  if (typeof rawPath !== "string" || !rawPath.trim()) {
    return { allowed: false, reason: "Path must be a non-empty relative string." };
  }
  const trimmed = rawPath.trim();
  if (trimmed.includes("\0")) {
    return { allowed: false, reason: "Null bytes are prohibited in vault paths." };
  }
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
  }
  for (const candidate of [trimmed, decoded]) {
    if (candidate.startsWith("/") || candidate.startsWith("\\") || /^[A-Za-z]:/.test(candidate)) {
      return { allowed: false, reason: "Absolute paths are forbidden; use vault-relative paths." };
    }
    const rawParts = candidate.replace(/\\/g, "/").split("/");
    for (const seg of rawParts) {
      if (seg === "..") {
        return { allowed: false, reason: 'Path traversal ("..") is strictly blocked.' };
      }
    }
  }
  const slashNormalized = trimmed.replace(/\\/g, "/");
  const rawSegments = slashNormalized.split("/").filter((s) => s.length > 0 && s !== ".");
  if (rawSegments.length === 0) {
    return { allowed: false, reason: "Path resolves to empty vault root." };
  }
  const customConfigDir = policy.configDir ? normalizeFolderEntry(policy.configDir).toLowerCase() : "";
  for (const seg of rawSegments) {
    const lower = seg.toLowerCase();
    if (ALWAYS_BLOCKED_SEGMENTS.includes(lower) || customConfigDir && lower === customConfigDir) {
      return { allowed: false, reason: `System directory "${seg}" is always blocked.` };
    }
    if (seg.startsWith(".")) {
      return { allowed: false, reason: `Hidden path segment "${seg}" is blocked by security policy.` };
    }
  }
  const normalized = rawSegments.join("/");
  const lowerNormalized = normalized.toLowerCase();
  const excluded = (policy.excludedFolders || []).map(normalizeFolderEntry).filter(Boolean);
  for (const ex of excluded) {
    const exLower = ex.toLowerCase();
    if (lowerNormalized === exLower || lowerNormalized.startsWith(`${exLower}/`)) {
      return { allowed: false, reason: `Path is inside excluded folder "${ex}".` };
    }
  }
  const allowed = (policy.allowedFolders || []).map(normalizeFolderEntry).filter(Boolean);
  if (allowed.length > 0) {
    const isMatched = allowed.some((prefix) => {
      const prefixLower = prefix.toLowerCase();
      return lowerNormalized === prefixLower || lowerNormalized.startsWith(`${prefixLower}/`);
    });
    if (!isMatched) {
      return {
        allowed: false,
        reason: `Path is outside configured allowlist [${allowed.join(", ")}].`
      };
    }
  }
  return { allowed: true, normalizedPath: normalized };
}
function resolveSafeVaultFilePath(vaultRoot, rawPath, policy) {
  const check = checkVaultRelativePath(rawPath, policy);
  if (!check.allowed || !check.normalizedPath) {
    throw new VaultPathSecurityError(rawPath, check.reason ?? "Blocked by policy.");
  }
  const resolvedRoot = import_path.default.resolve(vaultRoot);
  const realRoot = import_fs.default.existsSync(resolvedRoot) ? import_fs.default.realpathSync(resolvedRoot) : resolvedRoot;
  const candidateAbs = import_path.default.resolve(resolvedRoot, check.normalizedPath);
  if (candidateAbs !== resolvedRoot && !candidateAbs.startsWith(resolvedRoot + import_path.default.sep)) {
    throw new VaultPathSecurityError(rawPath, "Resolved path escapes vault root.");
  }
  let probe = candidateAbs;
  while (!import_fs.default.existsSync(probe)) {
    const parent = import_path.default.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  if (import_fs.default.existsSync(probe)) {
    const realProbe = import_fs.default.realpathSync(probe);
    if (realProbe !== realRoot && !realProbe.startsWith(realRoot + import_path.default.sep)) {
      throw new VaultPathSecurityError(rawPath, "Symlink target escapes vault root.");
    }
  }
  return { relativePath: check.normalizedPath, absolutePath: candidateAbs };
}
function listAllowedMarkdownFiles(vaultRoot, policy) {
  const results = [];
  const resolvedRoot = import_path.default.resolve(vaultRoot);
  if (!import_fs.default.existsSync(resolvedRoot)) return results;
  const realRoot = import_fs.default.realpathSync(resolvedRoot);
  const walk = (currentDir, relPrefix) => {
    let entries;
    try {
      entries = import_fs.default.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      if (ALWAYS_BLOCKED_SEGMENTS.includes(entry.name.toLowerCase())) continue;
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const fullPath = import_path.default.join(currentDir, entry.name);
      let realEntry;
      try {
        realEntry = import_fs.default.realpathSync(fullPath);
      } catch {
        continue;
      }
      if (realEntry !== realRoot && !realEntry.startsWith(realRoot + import_path.default.sep)) {
        continue;
      }
      if (entry.isDirectory()) {
        const excluded = (policy.excludedFolders || []).map(normalizeFolderEntry).filter(Boolean);
        const relLower = relPath.toLowerCase();
        const isExcluded = excluded.some((ex) => {
          const exLower = ex.toLowerCase();
          return relLower === exLower || relLower.startsWith(`${exLower}/`);
        });
        if (isExcluded) continue;
        walk(fullPath, relPath);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        const check = checkVaultRelativePath(relPath, policy);
        if (check.allowed && check.normalizedPath) {
          results.push(check.normalizedPath);
        }
      }
    }
  };
  walk(resolvedRoot, "");
  return results;
}
function unquoteYamlScalar(raw) {
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"');
  }
  return trimmed;
}
function formatYamlScalar(value) {
  if (typeof value === "boolean" || typeof value === "number") {
    return String(value);
  }
  const clean = value.replace(/\r?\n/g, " ").trim();
  if (/[:#[\]{},&*!|>'"%@`]|^\s|\s$/.test(clean) || clean === "") {
    return `"${clean.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }
  return clean;
}
function parseFrontmatter(markdown) {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const fmMatch = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized);
  if (!fmMatch) {
    return {
      hasFrontmatter: false,
      data: {},
      body: normalized,
      rawFrontmatter: ""
    };
  }
  const rawFrontmatter = fmMatch[1];
  const body = normalized.slice(fmMatch[0].length);
  const data = {};
  const lines = rawFrontmatter.split("\n");
  let activeListKey = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const listItemMatch = /^\s+-\s+(.*)$/.exec(line);
    if (listItemMatch && activeListKey) {
      const existing = data[activeListKey];
      const item = unquoteYamlScalar(listItemMatch[1]);
      if (Array.isArray(existing)) {
        existing.push(item);
      } else {
        data[activeListKey] = [item];
      }
      continue;
    }
    const kvMatch = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (!kvMatch) {
      activeListKey = null;
      continue;
    }
    const [, key, rawVal] = kvMatch;
    const trimmedVal = rawVal.trim();
    if (!trimmedVal) {
      data[key] = [];
      activeListKey = key;
      continue;
    }
    activeListKey = null;
    if (trimmedVal.startsWith("[") && trimmedVal.endsWith("]")) {
      const inner = trimmedVal.slice(1, -1).trim();
      data[key] = inner ? inner.split(",").map((part) => unquoteYamlScalar(part)).filter(Boolean) : [];
    } else if (trimmedVal === "true" || trimmedVal === "false") {
      data[key] = trimmedVal === "true";
    } else if (/^-?\d+(?:\.\d+)?$/.test(trimmedVal)) {
      data[key] = Number(trimmedVal);
    } else {
      data[key] = unquoteYamlScalar(trimmedVal);
    }
  }
  return {
    hasFrontmatter: true,
    data,
    body,
    rawFrontmatter
  };
}
function mergeFrontmatter(markdown, update) {
  const parsed = parseFrontmatter(markdown);
  const merged = { ...parsed.data };
  if (update.title && !merged.title) {
    merged.title = update.title.trim();
  } else if (update.title && update.title.trim()) {
    merged.title = update.title.trim();
  }
  if (update.summary && update.summary.trim()) {
    merged.summary = update.summary.trim();
  }
  if (update.category && update.category.trim()) {
    merged.category = update.category.trim();
  }
  if (Array.isArray(update.tags) && update.tags.length > 0) {
    const existingTags = Array.isArray(merged.tags) ? merged.tags : typeof merged.tags === "string" && merged.tags.trim() ? merged.tags.split(/[,\s]+/).filter(Boolean) : [];
    const seen = /* @__PURE__ */ new Set();
    const combined = [];
    for (const t of [...existingTags, ...update.tags]) {
      const clean = String(t).trim().replace(/^#/, "").toLowerCase();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        combined.push(clean);
      }
    }
    merged.tags = combined;
  }
  if (update.updated) {
    merged.updated = update.updated;
  }
  if (typeof update.ai_structured === "boolean") {
    merged.ai_structured = update.ai_structured;
  }
  const lines = ["---"];
  for (const [key, val] of Object.entries(merged)) {
    if (Array.isArray(val)) {
      if (val.length === 0) {
        lines.push(`${key}: []`);
      } else {
        lines.push(`${key}:`);
        for (const item of val) {
          lines.push(`  - ${formatYamlScalar(item)}`);
        }
      }
    } else {
      lines.push(`${key}: ${formatYamlScalar(val)}`);
    }
  }
  lines.push("---");
  const body = parsed.body.replace(/^\n+/, "");
  return `${lines.join("\n")}

${body}`;
}
function stripFencedCodeBlocks(markdown) {
  return markdown.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]+`/g, "");
}
function extractTags(markdown) {
  const parsed = parseFrontmatter(markdown);
  const found = /* @__PURE__ */ new Set();
  const fmTags = parsed.data.tags;
  if (Array.isArray(fmTags)) {
    for (const t of fmTags) {
      const clean = String(t).trim().replace(/^#/, "").toLowerCase();
      if (clean) found.add(clean);
    }
  } else if (typeof fmTags === "string") {
    for (const t of fmTags.split(/[,\s]+/)) {
      const clean = t.trim().replace(/^#/, "").toLowerCase();
      if (clean) found.add(clean);
    }
  }
  const bodyClean = stripFencedCodeBlocks(parsed.body);
  const inlineTagRe = /(?:^|[\s([（])#([A-Za-z0-9_\u4e00-\u9fff][A-Za-z0-9_\-/\u4e00-\u9fff]*)/g;
  let m;
  while ((m = inlineTagRe.exec(bodyClean)) !== null) {
    found.add(m[1].toLowerCase());
  }
  return Array.from(found);
}
function extractHeadings(markdown) {
  const parsed = parseFrontmatter(markdown);
  const bodyClean = parsed.body.replace(/```[\s\S]*?```/g, "");
  const headings = [];
  for (const line of bodyClean.split("\n")) {
    const m = /^#{1,6}\s+(.+?)\s*#*$/.exec(line.trim());
    if (m) headings.push(m[1].trim());
  }
  return headings;
}
function extractLinks(markdown) {
  const parsed = parseFrontmatter(markdown);
  const bodyClean = stripFencedCodeBlocks(parsed.body);
  const links = /* @__PURE__ */ new Set();
  const wikiRe = /!?\[\[([^\]|#\n]+)(?:#[^\]|\n]+)?(?:\|[^\]\n]+)?\]\]/g;
  let m;
  while ((m = wikiRe.exec(bodyClean)) !== null) {
    const target = m[1].trim();
    if (target) links.add(target);
  }
  const mdLinkRe = /\[[^\]]+\]\(([^)\s]+)\)/g;
  while ((m = mdLinkRe.exec(bodyClean)) !== null) {
    const rawTarget = m[1].trim();
    if (/^[a-z]+:\/\//i.test(rawTarget) || rawTarget.startsWith("#") || rawTarget.startsWith("mailto:")) {
      continue;
    }
    const withoutAnchor = rawTarget.split("#")[0];
    if (withoutAnchor.toLowerCase().endsWith(".md")) {
      links.add(withoutAnchor);
    }
  }
  return Array.from(links);
}
function deriveNoteTitle(relPath, markdown) {
  const parsed = parseFrontmatter(markdown);
  if (typeof parsed.data.title === "string" && parsed.data.title.trim()) {
    return parsed.data.title.trim();
  }
  const headings = extractHeadings(markdown);
  if (headings.length > 0) {
    return headings[0];
  }
  return import_path.default.posix.basename(relPath.replace(/\\/g, "/"), ".md");
}
var STOPWORDS = /* @__PURE__ */ new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "have",
  "are",
  "was",
  "were",
  "will",
  "your",
  "about",
  "into",
  "over",
  "after",
  "before",
  "when",
  "where",
  "what",
  "which",
  "their",
  "there",
  "they",
  "been",
  "being",
  "also",
  "more",
  "some",
  "such",
  "than",
  "then",
  "them",
  "only",
  "just",
  "like",
  "note",
  "notes",
  "using",
  "used"
]);
function tokenizeKeywords(text) {
  const cleaned = stripFencedCodeBlocks(parseFrontmatter(text).body).toLowerCase();
  const matches = cleaned.match(/[a-z][a-z0-9_-]{2,}|[\u4e00-\u9fff]{2,}/g) ?? [];
  return matches.filter((tok) => !STOPWORDS.has(tok));
}
function normalizeLinkKey(raw) {
  return raw.trim().replace(/\\/g, "/").replace(/\.md$/i, "").toLowerCase();
}
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function buildSemanticIndex(records) {
  const docFreq = /* @__PURE__ */ new Map();
  const noteTokens = /* @__PURE__ */ new Map();
  const backlinkMap = /* @__PURE__ */ new Map();
  const parsedMeta = records.map((rec) => {
    const normPath = rec.path.replace(/\\/g, "/");
    const basename = import_path.default.posix.basename(normPath, ".md");
    const fm = parseFrontmatter(rec.content);
    const aliases = Array.isArray(fm.data.aliases) ? fm.data.aliases.map(String) : typeof fm.data.aliases === "string" ? [fm.data.aliases] : [];
    const title = deriveNoteTitle(normPath, rec.content);
    const tags = extractTags(rec.content);
    const headings = extractHeadings(rec.content);
    const outgoingLinks = extractLinks(rec.content);
    const tokens = tokenizeKeywords(rec.content);
    const tf = /* @__PURE__ */ new Map();
    for (const tok of tokens) {
      tf.set(tok, (tf.get(tok) || 0) + 1);
    }
    for (const uniqueTok of tf.keys()) {
      docFreq.set(uniqueTok, (docFreq.get(uniqueTok) || 0) + 1);
    }
    noteTokens.set(normPath, tf);
    backlinkMap.set(normPath, /* @__PURE__ */ new Set());
    return {
      path: normPath,
      basename,
      title,
      aliases,
      tags,
      headings,
      outgoingLinks,
      wordCount: tokens.length,
      content: rec.content
    };
  });
  const targetLookup = /* @__PURE__ */ new Map();
  for (const note of parsedMeta) {
    targetLookup.set(normalizeLinkKey(note.path), note.path);
    targetLookup.set(normalizeLinkKey(note.basename), note.path);
  }
  for (const note of parsedMeta) {
    for (const link of note.outgoingLinks) {
      const resolved = targetLookup.get(normalizeLinkKey(link));
      if (resolved && resolved !== note.path) {
        backlinkMap.get(resolved)?.add(note.path);
      }
    }
  }
  const totalDocs = Math.max(1, parsedMeta.length);
  let totalWords = 0;
  const entries = parsedMeta.map((note) => {
    totalWords += note.wordCount;
    const tf = noteTokens.get(note.path) ?? /* @__PURE__ */ new Map();
    const scoredKeywords = Array.from(tf.entries()).map(([word, count]) => {
      const df = docFreq.get(word) || 1;
      const idf = Math.log((totalDocs + 1) / (df + 0.5)) + 1;
      return { word, score: count * idf };
    }).sort((a, b) => b.score - a.score).slice(0, 10).map((item) => item.word);
    const alreadyLinked = new Set(note.outgoingLinks.map(normalizeLinkKey));
    const plainBody = stripFencedCodeBlocks(parseFrontmatter(note.content).body).toLowerCase();
    const suggestedLinks = [];
    for (const other of parsedMeta) {
      if (other.path === note.path) continue;
      if (alreadyLinked.has(normalizeLinkKey(other.basename)) || alreadyLinked.has(normalizeLinkKey(other.path))) {
        continue;
      }
      if (other.basename.length < 3) continue;
      if (plainBody.includes(other.basename.toLowerCase())) {
        suggestedLinks.push(other.basename);
      }
    }
    return {
      path: note.path,
      basename: note.basename,
      title: note.title,
      aliases: note.aliases,
      tags: note.tags,
      headings: note.headings,
      wordCount: note.wordCount,
      outgoingLinks: note.outgoingLinks,
      backlinks: Array.from(backlinkMap.get(note.path) ?? []).sort(),
      keywords: scoredKeywords,
      suggestedLinks: suggestedLinks.slice(0, 12)
    };
  });
  return {
    schemaVersion: "1.0.0",
    generator: "obsidian-vaultbridge-ai",
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    noteCount: entries.length,
    totalWords,
    notes: entries
  };
}
function applyAutoLinks(markdown, candidates, selfPath) {
  const parsed = parseFrontmatter(markdown);
  const fmPrefix = parsed.hasFrontmatter ? `---
${parsed.rawFrontmatter}
---
` : "";
  const body = parsed.body;
  const terms = [];
  for (const c of candidates) {
    if (selfPath && normalizeLinkKey(c.path) === normalizeLinkKey(selfPath)) continue;
    if (c.basename.trim().length >= 3) {
      terms.push({ term: c.basename.trim(), targetBasename: c.basename.trim() });
    }
    for (const alias of c.aliases ?? []) {
      if (alias.trim().length >= 3) {
        terms.push({ term: alias.trim(), targetBasename: c.basename.trim() });
      }
    }
  }
  terms.sort((a, b) => b.term.length - a.term.length);
  if (terms.length === 0) {
    return { content: markdown, linksAdded: 0, appliedTargets: [] };
  }
  const lines = body.split("\n");
  let inFence = false;
  let linksAdded = 0;
  const appliedSet = /* @__PURE__ */ new Set();
  const alreadyLinked = new Set(extractLinks(markdown).map(normalizeLinkKey));
  const processedLines = lines.map((line) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;
    if (/^\s*#{1,6}\s/.test(line)) return line;
    const tokens = [];
    let masked = line.replace(
      /(!?\[\[[^\]]+\]\]|\[[^\]]+\]\([^)]+\)|`[^`]+`|https?:\/\/\S+)/g,
      (match) => {
        const idx = tokens.push(match) - 1;
        return `\0VBTOK_${idx}\0`;
      }
    );
    for (const { term, targetBasename } of terms) {
      const targetKey = normalizeLinkKey(targetBasename);
      if (alreadyLinked.has(targetKey)) continue;
      const isAsciiWord = /^[A-Za-z0-9_-]+$/.test(term);
      const pattern = isAsciiWord ? new RegExp(`(?<![A-Za-z0-9_-])(${escapeRegExp(term)})(?![A-Za-z0-9_-])`, "i") : new RegExp(`(${escapeRegExp(term)})`, "i");
      const match = pattern.exec(masked);
      if (!match) continue;
      const matchedText = match[1];
      const replacement = matchedText.toLowerCase() === targetBasename.toLowerCase() ? `[[${targetBasename}]]` : `[[${targetBasename}|${matchedText}]]`;
      const idx = tokens.push(replacement) - 1;
      masked = masked.slice(0, match.index) + `\uE000VBTOK_${idx}\uE000` + masked.slice(match.index + matchedText.length);
      alreadyLinked.add(targetKey);
      appliedSet.add(targetBasename);
      linksAdded++;
    }
    return masked.replace(/\uE000VBTOK_(\d+)\uE000/g, (_, idxStr) => tokens[Number(idxStr)] ?? "");
  });
  return {
    content: fmPrefix + processedLines.join("\n"),
    linksAdded,
    appliedTargets: Array.from(appliedSet)
  };
}

// src/llm.ts
var PROVIDER_PRESETS = {
  ollama: {
    id: "ollama",
    label: "Ollama (Local 127.0.0.1)",
    endpointUrl: "http://127.0.0.1:11434/v1/chat/completions",
    defaultModel: "qwen2.5:14b",
    requiresApiKey: false,
    isLocalDefault: true,
    notes: "100% local & offline via Ollama OpenAI-compatible API."
  },
  lmstudio: {
    id: "lmstudio",
    label: "LM Studio (Local 127.0.0.1)",
    endpointUrl: "http://127.0.0.1:1234/v1/chat/completions",
    defaultModel: "local-model",
    requiresApiKey: false,
    isLocalDefault: true,
    notes: "100% local & offline via LM Studio Local Server."
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek API",
    endpointUrl: "https://api.deepseek.com/v1/chat/completions",
    defaultModel: "deepseek-chat",
    requiresApiKey: true,
    isLocalDefault: false,
    notes: "DeepSeek V3/R1 OpenAI-compatible endpoint (secret redaction active before egress)."
  },
  "openai-compatible": {
    id: "openai-compatible",
    label: "OpenAI-Compatible Custom Endpoint",
    endpointUrl: "https://api.openai.com/v1/chat/completions",
    defaultModel: "gpt-4o-mini",
    requiresApiKey: true,
    isLocalDefault: false,
    notes: "Any OpenAI-compatible /v1/chat/completions gateway (vLLM, OpenRouter, OneAPI, etc.)."
  }
};
var BUILTIN_PROMPT_TEMPLATES = [
  {
    id: "builtin-summary",
    name: "Executive Summary (Active + Linked)",
    description: "Distill the active note and linked notes into concise takeaways and open questions.",
    systemPrompt: "You are VaultBridge AI, a concise personal knowledge management assistant for Markdown vaults. Produce clear Markdown with bullet points and preserve [[wikilinks]] when referencing related notes.",
    userPromptTemplate: 'Summarize the active note "{{title}}" using any linked notes as supporting context.\n\nOutput:\n1. TL;DR (2-3 sentences)\n2. Key Insights (bulleted)\n3. Suggested Next Actions or Questions\n\n--- ACTIVE NOTE ({{path}}) ---\n{{note}}\n\n--- LINKED NOTES ---\n{{linked_notes}}'
  },
  {
    id: "builtin-atomic-zettelkasten",
    name: "Atomic Zettelkasten Note",
    description: "Refactor rough notes into a permanent atomic note with thesis, evidence, and links.",
    systemPrompt: "You transform raw research notes into clean Zettelkasten permanent notes in Markdown.",
    userPromptTemplate: 'Convert "{{title}}" into a crisp Zettelkasten note with Core Thesis, Supporting Points, and Related Concepts.\n\n{{note}}',
    isProCustom: true
  },
  {
    id: "builtin-bilingual-digest",
    name: "Bilingual Digest (\u4E2D\u6587 + English)",
    description: "Generate a bilingual Chinese/English summary with terminology glossary.",
    systemPrompt: "You are a bilingual technical editor fluent in Chinese and English. Preserve Markdown structure.",
    userPromptTemplate: 'Create a concise bilingual (\u4E2D\u6587 + English) digest of "{{title}}" with key terms.\n\n{{note}}',
    isProCustom: true
  }
];
var ZeroTelemetryViolationError = class extends Error {
  code = "ZERO_TELEMETRY_BLOCKED";
  endpointUrl;
  constructor(endpointUrl) {
    super(
      `Zero-Telemetry Local-Only Mode blocked outbound request to "${endpointUrl}". Switch to Ollama (127.0.0.1:11434) / LM Studio (127.0.0.1:1234) or disable Zero-Telemetry Local-Only Lock in settings.`
    );
    this.name = "ZeroTelemetryViolationError";
    this.endpointUrl = endpointUrl;
  }
};
function prepareMessagesForLlm(messages, config) {
  const preset = PROVIDER_PRESETS[config.provider] ?? PROVIDER_PRESETS.ollama;
  const endpointUrl = (config.endpointUrl || preset.endpointUrl).trim();
  const isLocal = isLocalEndpoint(endpointUrl);
  if (config.zeroTelemetryMode && !isLocal) {
    throw new ZeroTelemetryViolationError(endpointUrl);
  }
  const shouldRedact = !isLocal && config.redactSecretsBeforeSend !== false || Boolean(config.redactLocalRequests);
  const redactOpts = {
    includePii: Boolean(config.redactPii)
  };
  let totalRedacted = 0;
  const summary = {};
  const redactions = [];
  const sanitizedMessages = messages.map((msg) => {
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
      content: res.redactedText
    };
  });
  return {
    endpointUrl,
    isLocal,
    messages: sanitizedMessages,
    redactedSecretCount: totalRedacted,
    redactionSummary: summary,
    redactions
  };
}
function renderPromptTemplate(template, variables) {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    return Object.prototype.hasOwnProperty.call(variables, key) ? variables[key] : "";
  });
}
function parseStructuredFrontmatterResponse(rawResponse, fallbackPath, fallbackMarkdown) {
  const defaultTitle = deriveNoteTitle(fallbackPath, fallbackMarkdown);
  const existingTags = extractTags(fallbackMarkdown);
  const fencedMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(rawResponse);
  const candidate = fencedMatch ? fencedMatch[1].trim() : rawResponse.trim();
  const jsonStart = candidate.indexOf("{");
  const jsonEnd = candidate.lastIndexOf("}");
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(candidate.slice(jsonStart, jsonEnd + 1));
      const title = typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : defaultTitle;
      const summary = typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary.trim().slice(0, 280) : "";
      const category = typeof parsed.category === "string" && parsed.category.trim() ? parsed.category.trim().toLowerCase() : "knowledge";
      const rawTags = Array.isArray(parsed.tags) ? parsed.tags.map((t) => String(t).trim().replace(/^#/, "").toLowerCase()).filter(Boolean) : existingTags;
      return {
        title,
        summary,
        tags: Array.from(new Set(rawTags)).slice(0, 10),
        category
      };
    } catch {
    }
  }
  const firstSentence = rawResponse.replace(/\s+/g, " ").trim().slice(0, 200) || `Notes on ${defaultTitle}`;
  return {
    title: defaultTitle,
    summary: firstSentence,
    tags: existingTags.length > 0 ? existingTags : ["untagged"],
    category: "knowledge"
  };
}
var VaultBridgeLlmClient = class {
  config;
  fetchFn;
  constructor(config, fetchFn) {
    this.config = config;
    this.fetchFn = fetchFn ?? (() => Promise.reject(new Error("HTTP transport (Obsidian requestUrl) is required for LLM requests.")));
  }
  async chat(messages) {
    const prepared = prepareMessagesForLlm(messages, this.config);
    const preset = PROVIDER_PRESETS[this.config.provider] ?? PROVIDER_PRESETS.ollama;
    const model = (this.config.model || preset.defaultModel).trim();
    const headers = {
      "Content-Type": "application/json"
    };
    if (this.config.apiKey && this.config.apiKey.trim()) {
      headers.Authorization = `Bearer ${this.config.apiKey.trim()}`;
    }
    const controller = new AbortController();
    const timeoutMs = this.config.timeoutMs ?? 6e4;
    const timer = typeof window !== "undefined" ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await this.fetchFn(prepared.endpointUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          messages: prepared.messages,
          temperature: this.config.temperature ?? 0.3,
          max_tokens: this.config.maxTokens ?? 1400,
          stream: false
        }),
        signal: controller.signal
      });
      const bodyText = await response.text();
      if (!response.ok) {
        throw new Error(
          `LLM endpoint returned HTTP ${response.status} (${response.statusText}): ${bodyText.slice(0, 300)}`
        );
      }
      const parsed = JSON.parse(bodyText);
      const content = parsed.choices?.[0]?.message?.content ?? parsed.choices?.[0]?.text ?? parsed.message?.content ?? "";
      return {
        content: content.trim(),
        model: parsed.model || model,
        endpointUrl: prepared.endpointUrl,
        isLocal: prepared.isLocal,
        redactedSecretCount: prepared.redactedSecretCount,
        redactionSummary: prepared.redactionSummary,
        usage: parsed.usage
      };
    } finally {
      if (timer !== null && typeof window !== "undefined") {
        window.clearTimeout(timer);
      }
    }
  }
  async summarizeActiveNote(activeNote, linkedNotes = []) {
    const linkedBlock = linkedNotes.length > 0 ? linkedNotes.map((n) => `### [[${n.title}]] (${n.path})
${n.content.slice(0, 2500)}`).join("\n\n") : "(No linked notes included)";
    const tpl = BUILTIN_PROMPT_TEMPLATES[0];
    const userPrompt = renderPromptTemplate(tpl.userPromptTemplate, {
      title: activeNote.title,
      path: activeNote.path,
      note: activeNote.content.slice(0, 12e3),
      linked_notes: linkedBlock,
      tags: extractTags(activeNote.content).join(", "),
      date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    });
    return this.chat([
      { role: "system", content: tpl.systemPrompt },
      { role: "user", content: userPrompt }
    ]);
  }
  async askOverNoteContext(question, activeNote, linkedNotes = []) {
    const linkedBlock = linkedNotes.length > 0 ? linkedNotes.map((n) => `### [[${n.title}]] (${n.path})
${n.content.slice(0, 2500)}`).join("\n\n") : "(None)";
    return this.chat([
      {
        role: "system",
        content: "You are VaultBridge AI inside a private Markdown knowledge vault. Answer strictly using the provided active note and linked context, citing [[Note Title]] references where helpful. Be concise and accurate."
      },
      {
        role: "user",
        content: `Question: ${question}

--- ACTIVE NOTE: ${activeNote.title} (${activeNote.path}) ---
${activeNote.content.slice(0, 12e3)}

--- LINKED NOTES ---
${linkedBlock}`
      }
    ]);
  }
  async suggestFrontmatter(activeNote) {
    const res = await this.chat([
      {
        role: "system",
        content: 'You structure Markdown YAML frontmatter. Return ONLY valid JSON with keys: "title" (string), "summary" (1-2 concise sentences), "tags" (array of 3-7 lowercase kebab-case tags without #), and "category" (single lowercase word like project, research, meeting, reference, daily, idea).'
      },
      {
        role: "user",
        content: `Analyze this note (${activeNote.path}) and return strict JSON:

${activeNote.content.slice(0, 1e4)}`
      }
    ]);
    const structured = parseStructuredFrontmatterResponse(
      res.content,
      activeNote.path,
      activeNote.content
    );
    return {
      ...structured,
      redactedSecretCount: res.redactedSecretCount
    };
  }
  async runPromptTemplate(template, activeNote, linkedNotes = [], selection = "") {
    if (template.isProCustom) {
      assertProLicense(this.config.licenseKey, `Custom Prompt Template "${template.name}"`);
    }
    const linkedBlock = linkedNotes.length > 0 ? linkedNotes.map((n) => `### [[${n.title}]] (${n.path})
${n.content.slice(0, 2500)}`).join("\n\n") : "(None)";
    const userPrompt = renderPromptTemplate(template.userPromptTemplate, {
      title: activeNote.title,
      path: activeNote.path,
      note: activeNote.content.slice(0, 12e3),
      linked_notes: linkedBlock,
      tags: extractTags(activeNote.content).join(", "),
      date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
      selection
    });
    return this.chat([
      { role: "system", content: template.systemPrompt },
      { role: "user", content: userPrompt }
    ]);
  }
};

// src/mcp-bridge.ts
var import_http = __toESM(require("http"));
var import_fs2 = __toESM(require("fs"));
var import_path2 = __toESM(require("path"));
var import_crypto2 = require("crypto");
var MCP_PROTOCOL_VERSION = "2024-11-05";
var MCP_SERVER_NAME = "obsidian-vaultbridge-ai";
var MCP_SERVER_VERSION = "1.0.0";
var DEFAULT_MCP_HOST = "127.0.0.1";
var DEFAULT_MCP_PORT = 27124;
var MAX_BODY_BYTES = 1024 * 1024;
var STRICT_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
var McpSecurityError = class extends Error {
  code = "MCP_SECURITY_VIOLATION";
  constructor(message) {
    super(message);
    this.name = "McpSecurityError";
  }
};
var MCP_TOOLS = [
  {
    name: "vault_search",
    description: "Search allowed Markdown notes in the Obsidian vault by keyword, tag, or folder. Secret values are automatically redacted.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query matched against note title, headings, tags, and body."
        },
        tag: {
          type: "string",
          description: "Optional tag filter (with or without leading #)."
        },
        folder: {
          type: "string",
          description: "Optional relative folder prefix to scope the search."
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          default: 10,
          description: "Maximum number of matching notes to return."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "vault_read_note",
    description: "Read a single Markdown note by vault-relative path, enforcing folder allowlists/denylists and automatic secret redaction.",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: 'Vault-relative path to a Markdown file (e.g. "Projects/Architecture.md").'
        },
        includeFrontmatter: {
          type: "boolean",
          default: true,
          description: "Include parsed frontmatter metadata alongside note content."
        },
        includeLinks: {
          type: "boolean",
          default: true,
          description: "Include extracted outgoing wikilinks and markdown links."
        }
      },
      required: ["path"]
    }
  },
  {
    name: "vault_append_daily",
    description: "Safely append a timestamped note entry to the daily Markdown note inside the configured daily notes folder.",
    inputSchema: {
      type: "object",
      properties: {
        content: {
          type: "string",
          description: "Markdown content to append to the daily note."
        },
        date: {
          type: "string",
          description: "Optional date in YYYY-MM-DD format (defaults to today)."
        },
        heading: {
          type: "string",
          description: "Optional subheading label for the appended block."
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Optional inline tags to attach to the appended entry."
        }
      },
      required: ["content"]
    }
  },
  {
    name: "vault_backlinks",
    description: "Find all allowed notes linking to a target note via [[wikilinks]] or Markdown links, returning redacted context snippets.",
    inputSchema: {
      type: "object",
      properties: {
        target: {
          type: "string",
          description: 'Target note path (e.g. "Projects/Roadmap.md") or basename ("Roadmap").'
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          default: 25,
          description: "Maximum number of backlinks to return."
        }
      },
      required: ["target"]
    }
  }
];
function isAllowedLocalOrigin(originHeader) {
  if (!originHeader) return true;
  const trimmed = originHeader.trim();
  if (trimmed === "app://obsidian.md" || trimmed === "capacitor://localhost") return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}
function constantTimeEquals(a, b) {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return (0, import_crypto2.timingSafeEqual)(bufA, bufB);
}
function formatLocalDate(now = /* @__PURE__ */ new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function formatLocalTime(now = /* @__PURE__ */ new Date()) {
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
function makeSnippet(content, query, maxLen = 240) {
  const clean = content.replace(/\s+/g, " ").trim();
  if (!query.trim()) return clean.slice(0, maxLen);
  const idx = clean.toLowerCase().indexOf(query.trim().toLowerCase());
  if (idx === -1) return clean.slice(0, maxLen);
  const start = Math.max(0, idx - 80);
  const end = Math.min(clean.length, start + maxLen);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < clean.length ? "..." : "";
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}
var VaultBridgeMcpServer = class {
  vaultRoot;
  licenseKey;
  host;
  requestedPort;
  policy;
  dailyNotesFolder;
  redactSecrets;
  redactPii;
  authToken;
  server = null;
  boundPort = 0;
  constructor(config) {
    const requestedHost = (config.host ?? DEFAULT_MCP_HOST).trim();
    if (requestedHost !== "127.0.0.1") {
      throw new McpSecurityError(
        `VaultBridge MCP Server strictly binds to 127.0.0.1 only; refused unsafe host "${requestedHost}".`
      );
    }
    this.vaultRoot = import_path2.default.resolve(config.vaultRoot);
    this.licenseKey = config.licenseKey ?? "";
    this.host = "127.0.0.1";
    this.requestedPort = config.port ?? DEFAULT_MCP_PORT;
    this.policy = {
      allowedFolders: (config.allowedFolders ?? []).map(normalizeFolderEntry).filter(Boolean),
      excludedFolders: (config.excludedFolders ?? []).map(normalizeFolderEntry).filter(Boolean)
    };
    this.dailyNotesFolder = normalizeFolderEntry(config.dailyNotesFolder ?? "Daily") || "Daily";
    this.redactSecrets = config.redactSecrets !== false;
    this.redactPii = Boolean(config.redactPii);
    this.authToken = (config.authToken ?? "").trim();
  }
  isRunning() {
    return this.server !== null && this.server.listening;
  }
  getUrl() {
    return `http://${this.host}:${this.boundPort || this.requestedPort}/mcp`;
  }
  getPort() {
    return this.boundPort || this.requestedPort;
  }
  async start() {
    assertProLicense(this.licenseKey, "Localhost 127.0.0.1 MCP Server");
    if (this.server && this.server.listening) {
      return { host: this.host, port: this.boundPort, url: this.getUrl() };
    }
    const srv = import_http.default.createServer((req, res) => {
      void this.handleHttpRequest(req, res);
    });
    await new Promise((resolve, reject) => {
      const onError = (err) => {
        srv.removeListener("listening", onListening);
        reject(err);
      };
      const onListening = () => {
        srv.removeListener("error", onError);
        const addr = srv.address();
        this.boundPort = addr?.port ?? this.requestedPort;
        resolve();
      };
      srv.once("error", onError);
      srv.once("listening", onListening);
      srv.listen(this.requestedPort, "127.0.0.1");
    });
    this.server = srv;
    return {
      host: this.host,
      port: this.boundPort,
      url: this.getUrl()
    };
  }
  async stop() {
    const srv = this.server;
    this.server = null;
    this.boundPort = 0;
    if (!srv) return;
    await new Promise((resolve) => {
      srv.close(() => resolve());
    });
  }
  redactIfEnabled(text) {
    if (!this.redactSecrets) {
      return { text, redactedCount: 0 };
    }
    const result = redactText(text, { includePii: this.redactPii });
    return { text: result.redactedText, redactedCount: result.redactionCount };
  }
  sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(body);
  }
  async readRequestBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      req.on("data", (chunk) => {
        total += chunk.length;
        if (total > MAX_BODY_BYTES) {
          reject(new Error("Request body exceeds 1 MiB limit."));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      req.on("error", reject);
    });
  }
  async handleHttpRequest(req, res) {
    if (!isAllowedLocalOrigin(req.headers.origin)) {
      this.sendJson(res, 403, {
        error: "Forbidden non-localhost Origin header (DNS rebinding protection)."
      });
      return;
    }
    const parsedUrl = new URL(req.url || "/", `http://${this.host}:${this.getPort()}`);
    const pathname = parsedUrl.pathname;
    if (req.method === "GET" && pathname === "/health") {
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
        authRequired: Boolean(this.authToken)
      });
      return;
    }
    if (req.method !== "POST" || pathname !== "/mcp" && pathname !== "/rpc" && pathname !== "/") {
      this.sendJson(res, 404, {
        error: "Not Found. Use GET /health or POST /mcp (JSON-RPC 2.0)."
      });
      return;
    }
    if (this.authToken) {
      const authHeader = req.headers.authorization ?? "";
      const expected = `Bearer ${this.authToken}`;
      if (!constantTimeEquals(authHeader, expected)) {
        this.sendJson(res, 401, {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32001, message: "Unauthorized: invalid or missing Bearer token." }
        });
        return;
      }
    }
    let rawBody;
    try {
      rawBody = await this.readRequestBody(req);
    } catch (err) {
      this.sendJson(res, 413, {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: err instanceof Error ? err.message : "Payload too large." }
      });
      return;
    }
    let parsedBody;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      this.sendJson(res, 400, {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error: invalid JSON payload." }
      });
      return;
    }
    if (Array.isArray(parsedBody)) {
      const responses = [];
      for (const item of parsedBody) {
        const resp = await this.handleJsonRpcMessage(item);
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
    const response = await this.handleJsonRpcMessage(parsedBody);
    if (!response) {
      res.writeHead(202);
      res.end();
      return;
    }
    this.sendJson(res, 200, response);
  }
  async handleJsonRpcMessage(req) {
    if (!req || typeof req !== "object" || req.jsonrpc !== "2.0" || typeof req.method !== "string") {
      return {
        jsonrpc: "2.0",
        id: req?.id ?? null,
        error: { code: -32600, message: "Invalid Request: expected JSON-RPC 2.0 object." }
      };
    }
    const isNotification = req.id === void 0;
    const id = req.id ?? null;
    if (req.method === "notifications/initialized" || req.method === "notifications/cancelled") {
      return isNotification ? null : { jsonrpc: "2.0", id, result: {} };
    }
    try {
      let result;
      switch (req.method) {
        case "initialize":
          result = {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
              resources: { listChanged: false }
            },
            serverInfo: {
              name: MCP_SERVER_NAME,
              version: MCP_SERVER_VERSION
            }
          };
          break;
        case "ping":
          result = {};
          break;
        case "tools/list":
          result = { tools: MCP_TOOLS };
          break;
        case "tools/call":
          result = this.handleToolCall(req.params ?? {});
          break;
        case "resources/list":
          result = this.handleResourcesList();
          break;
        case "resources/read":
          result = this.handleResourcesRead(req.params ?? {});
          break;
        default:
          return isNotification ? null : {
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: `Method not found: ${req.method}` }
          };
      }
      return isNotification ? null : { jsonrpc: "2.0", id, result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const code = err instanceof VaultPathSecurityError ? -32003 : -32603;
      return isNotification ? null : {
        jsonrpc: "2.0",
        id,
        error: { code, message }
      };
    }
  }
  handleResourcesList() {
    const files = listAllowedMarkdownFiles(this.vaultRoot, this.policy).slice(0, 200);
    return {
      resources: files.map((relPath) => ({
        uri: `vault:///${encodeURI(relPath)}`,
        name: relPath,
        mimeType: "text/markdown"
      }))
    };
  }
  handleResourcesRead(params) {
    const uri = typeof params.uri === "string" ? params.uri : "";
    if (!uri.startsWith("vault:///")) {
      throw new VaultPathSecurityError(uri, "Resource URI must start with vault:///");
    }
    const relPath = decodeURI(uri.slice("vault:///".length));
    const read = this.toolReadNote({ path: relPath });
    return {
      contents: [
        {
          uri,
          mimeType: "text/markdown",
          text: read.content
        }
      ]
    };
  }
  handleToolCall(params) {
    const toolName = typeof params.name === "string" ? params.name : "";
    const args = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
    try {
      let data;
      switch (toolName) {
        case "vault_search":
          data = this.toolSearch(args);
          break;
        case "vault_read_note":
          data = this.toolReadNote(args);
          break;
        case "vault_append_daily":
          data = this.toolAppendDaily(args);
          break;
        case "vault_backlinks":
          data = this.toolBacklinks(args);
          break;
        default:
          return {
            content: [{ type: "text", text: JSON.stringify({ error: `Unknown tool: ${toolName}` }) }],
            structuredContent: { error: `Unknown tool: ${toolName}` },
            isError: true
          };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        structuredContent: data,
        isError: false
      };
    } catch (err) {
      const errorObj = {
        error: err instanceof Error ? err.message : String(err),
        code: err instanceof VaultPathSecurityError ? err.code : "TOOL_ERROR"
      };
      return {
        content: [{ type: "text", text: JSON.stringify(errorObj, null, 2) }],
        structuredContent: errorObj,
        isError: true
      };
    }
  }
  toolSearch(args) {
    const query = typeof args.query === "string" ? args.query.trim() : "";
    if (!query) {
      throw new Error('vault_search requires a non-empty "query" string.');
    }
    const tagFilter = typeof args.tag === "string" ? args.tag.trim().replace(/^#/, "").toLowerCase() : "";
    const folderFilter = typeof args.folder === "string" ? normalizeFolderEntry(args.folder) : "";
    const limit = Math.min(50, Math.max(1, Number(args.limit ?? 10) || 10));
    if (folderFilter) {
      const check = checkVaultRelativePath(`${folderFilter}/_probe.md`, this.policy);
      if (!check.allowed) {
        throw new VaultPathSecurityError(folderFilter, check.reason ?? "Folder not allowed.");
      }
    }
    const queryTokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    const files = listAllowedMarkdownFiles(this.vaultRoot, this.policy);
    const hits = [];
    for (const relPath of files) {
      if (folderFilter) {
        const lowerRel = relPath.toLowerCase();
        const lowerFolder = folderFilter.toLowerCase();
        if (!lowerRel.startsWith(`${lowerFolder}/`)) continue;
      }
      const absPath = import_path2.default.join(this.vaultRoot, relPath);
      let raw;
      try {
        raw = import_fs2.default.readFileSync(absPath, "utf8");
      } catch {
        continue;
      }
      const tags = extractTags(raw);
      if (tagFilter && !tags.includes(tagFilter)) continue;
      const title = deriveNoteTitle(relPath, raw);
      const headings = extractHeadings(raw);
      const lowerTitle = title.toLowerCase();
      const lowerBody = raw.toLowerCase();
      const lowerHeadings = headings.join(" ").toLowerCase();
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
        redactedSecretCount: redacted.redactedCount
      });
    }
    hits.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
    return {
      query,
      totalMatches: hits.length,
      results: hits.slice(0, limit)
    };
  }
  toolReadNote(args) {
    const requestedPath = typeof args.path === "string" ? args.path.trim() : "";
    if (!requestedPath) {
      throw new Error('vault_read_note requires a non-empty "path" string.');
    }
    const { relativePath, absolutePath } = resolveSafeVaultFilePath(
      this.vaultRoot,
      requestedPath,
      this.policy
    );
    if (!relativePath.toLowerCase().endsWith(".md")) {
      throw new VaultPathSecurityError(
        requestedPath,
        "Only Markdown (.md) notes may be read through VaultBridge MCP."
      );
    }
    if (!import_fs2.default.existsSync(absolutePath) || !import_fs2.default.statSync(absolutePath).isFile()) {
      throw new Error(`Note not found: ${relativePath}`);
    }
    const raw = import_fs2.default.readFileSync(absolutePath, "utf8");
    const redacted = this.redactIfEnabled(raw);
    const parsed = parseFrontmatter(redacted.text);
    const includeFrontmatter = args.includeFrontmatter !== false;
    const includeLinks = args.includeLinks !== false;
    const response = {
      path: relativePath,
      title: deriveNoteTitle(relativePath, redacted.text),
      content: redacted.text,
      tags: extractTags(redacted.text),
      redactedSecretCount: redacted.redactedCount
    };
    if (includeFrontmatter) {
      response.frontmatter = parsed.data;
    }
    if (includeLinks) {
      response.outgoingLinks = extractLinks(redacted.text);
    }
    return response;
  }
  toolAppendDaily(args) {
    const content = typeof args.content === "string" ? args.content.trim() : "";
    if (!content) {
      throw new Error('vault_append_daily requires a non-empty "content" string.');
    }
    const date = typeof args.date === "string" && args.date.trim() ? args.date.trim() : formatLocalDate();
    if (!STRICT_DATE_REGEX.test(date)) {
      throw new VaultPathSecurityError(
        date,
        "Invalid date format; expected strict YYYY-MM-DD."
      );
    }
    const heading = typeof args.heading === "string" ? args.heading.trim() : "";
    const rawTags = Array.isArray(args.tags) ? args.tags : [];
    const tagLine = rawTags.map((t) => String(t).trim().replace(/^#/, "")).filter(Boolean).map((t) => `#${t}`).join(" ");
    const relTarget = `${this.dailyNotesFolder}/${date}.md`;
    const { relativePath, absolutePath } = resolveSafeVaultFilePath(
      this.vaultRoot,
      relTarget,
      this.policy
    );
    const parentDir = import_path2.default.dirname(absolutePath);
    import_fs2.default.mkdirSync(parentDir, { recursive: true });
    const created = !import_fs2.default.existsSync(absolutePath);
    const timeLabel = formatLocalTime();
    const blockHeader = heading ? `## ${timeLabel} \u2014 ${heading}` : `## ${timeLabel}`;
    const entryLines = [blockHeader];
    if (tagLine) entryLines.push(tagLine);
    entryLines.push(content);
    const entryBlock = `${entryLines.join("\n")}
`;
    if (created) {
      const initial = `---
date: ${date}
tags:
  - daily
---

# ${date}

${entryBlock}`;
      import_fs2.default.writeFileSync(absolutePath, initial, "utf8");
      return {
        path: relativePath,
        date,
        created: true,
        appendedBytes: Buffer.byteLength(entryBlock, "utf8")
      };
    }
    const existing = import_fs2.default.readFileSync(absolutePath, "utf8");
    const separator = existing.endsWith("\n\n") ? "" : existing.endsWith("\n") ? "\n" : "\n\n";
    import_fs2.default.appendFileSync(absolutePath, `${separator}${entryBlock}`, "utf8");
    return {
      path: relativePath,
      date,
      created: false,
      appendedBytes: Buffer.byteLength(entryBlock, "utf8")
    };
  }
  toolBacklinks(args) {
    const rawTarget = typeof args.target === "string" ? args.target.trim() : "";
    if (!rawTarget) {
      throw new Error('vault_backlinks requires a non-empty "target" string.');
    }
    const probeTarget = rawTarget.endsWith(".md") ? rawTarget : `${rawTarget}.md`;
    if (rawTarget.includes("/") || rawTarget.includes("\\") || rawTarget.includes("..")) {
      const check = checkVaultRelativePath(probeTarget, this.policy);
      if (!check.allowed) {
        throw new VaultPathSecurityError(rawTarget, check.reason ?? "Target blocked by policy.");
      }
    }
    const limit = Math.min(50, Math.max(1, Number(args.limit ?? 25) || 25));
    const normTargetNoExt = rawTarget.replace(/\\/g, "/").replace(/\.md$/i, "").toLowerCase();
    const targetBasename = import_path2.default.posix.basename(normTargetNoExt);
    const files = listAllowedMarkdownFiles(this.vaultRoot, this.policy);
    const matches = [];
    for (const relPath of files) {
      const relNoExt = relPath.replace(/\.md$/i, "").toLowerCase();
      if (relNoExt === normTargetNoExt) continue;
      const absPath = import_path2.default.join(this.vaultRoot, relPath);
      let raw;
      try {
        raw = import_fs2.default.readFileSync(absPath, "utf8");
      } catch {
        continue;
      }
      const links = extractLinks(raw);
      const isLinked = links.some((lnk) => {
        const normLink = lnk.replace(/\\/g, "/").replace(/\.md$/i, "").toLowerCase();
        return normLink === normTargetNoExt || normLink === targetBasename || import_path2.default.posix.basename(normLink) === targetBasename;
      });
      if (!isLinked) continue;
      const redacted = this.redactIfEnabled(raw);
      const snippets = redacted.text.split("\n").filter((line) => line.toLowerCase().includes(targetBasename)).map((line) => line.trim().slice(0, 220)).slice(0, 3);
      matches.push({
        sourcePath: relPath,
        sourceTitle: deriveNoteTitle(relPath, redacted.text),
        snippets
      });
    }
    return {
      target: rawTarget,
      totalBacklinks: matches.length,
      backlinks: matches.slice(0, limit)
    };
  }
};
function buildMcpClientConfigs(port = DEFAULT_MCP_PORT, authToken = "") {
  const endpoint = `http://127.0.0.1:${port}/mcp`;
  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : void 0;
  const cursorConfig = {
    mcpServers: {
      "obsidian-vaultbridge": {
        url: endpoint,
        ...headers ? { headers } : {}
      }
    }
  };
  const claudeConfig = {
    mcpServers: {
      "obsidian-vaultbridge": {
        command: "npx",
        args: ["-y", "mcp-remote", endpoint]
      }
    }
  };
  const authFlag = authToken ? ` -H "Authorization: Bearer ${authToken}"` : "";
  const curlExample = `curl -sS -X POST ${endpoint} -H "Content-Type: application/json"${authFlag} -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;
  return {
    endpoint,
    cursorJson: JSON.stringify(cursorConfig, null, 2),
    claudeDesktopJson: JSON.stringify(claudeConfig, null, 2),
    curlExample
  };
}

// src/settings.ts
var import_obsidian = require("obsidian");
var DEFAULT_SETTINGS = {
  provider: "ollama",
  endpointUrl: PROVIDER_PRESETS.ollama.endpointUrl,
  model: PROVIDER_PRESETS.ollama.defaultModel,
  apiKey: "",
  temperature: 0.3,
  maxTokens: 1400,
  maxLinkedNotes: 5,
  zeroTelemetryMode: true,
  redactSecretsBeforeSend: true,
  redactLocalRequests: false,
  redactPii: false,
  allowedFolders: [],
  excludedFolders: ["Private", "Secrets", "Templates"],
  proLicenseKey: "",
  mcpEnabled: false,
  mcpAutoStart: false,
  mcpPort: DEFAULT_MCP_PORT,
  mcpDailyNotesFolder: "Daily",
  mcpRedactSecrets: true,
  mcpAuthToken: "",
  semanticIndexOutputPath: "vaultbridge-index.json",
  customPromptTemplates: BUILTIN_PROMPT_TEMPLATES.filter((t) => t.isProCustom).map((t) => ({
    ...t
  }))
};
function parseFolderLines(raw) {
  return raw.split(/[\n,]/).map((s) => s.trim().replace(/^\/+|\/+$/g, "")).filter(Boolean);
}
var VaultBridgeSettingTab = class extends import_obsidian.PluginSettingTab {
  host;
  constructor(app, plugin) {
    super(app, plugin);
    this.host = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("vaultbridge-settings");
    const license = validateProLicenseKey(this.host.settings.proLicenseKey);
    const configDir = this.app.vault.configDir;
    const banner = containerEl.createDiv({ cls: "vaultbridge-tier-banner" });
    banner.createEl("strong", {
      text: license.valid ? `Pro unlocked (Edition ${license.edition}) \u2014 offline verified` : "Free core active \u2014 100% local-first & zero telemetry"
    });
    banner.createEl("p", {
      text: license.valid ? "Localhost 127.0.0.1 MCP server, batch auto-linker & semantic index JSON export, and custom prompt templates are unlocked." : "Free core includes local/remote LLM chat & summarizer, frontmatter auto-structurer, secret redaction, and folder exclusions. Unlock Pro ($29 / \xA599 one-time offline key) for the 127.0.0.1 MCP server, batch auto-linker, and custom prompt library."
    });
    new import_obsidian.Setting(containerEl).setName("LLM provider").setHeading();
    new import_obsidian.Setting(containerEl).setName("Provider preset").setDesc("Choose Ollama or LM Studio for 100% offline local inference, or DeepSeek / OpenAI-compatible APIs.").addDropdown((dd) => {
      for (const preset of Object.values(PROVIDER_PRESETS)) {
        dd.addOption(preset.id, preset.label);
      }
      dd.setValue(this.host.settings.provider);
      dd.onChange(async (value) => {
        const id = value;
        const preset = PROVIDER_PRESETS[id];
        this.host.settings.provider = id;
        this.host.settings.endpointUrl = preset.endpointUrl;
        this.host.settings.model = preset.defaultModel;
        if (!preset.isLocalDefault && this.host.settings.zeroTelemetryMode) {
          new import_obsidian.Notice(
            "Note: Zero-Telemetry Local-Only Lock is currently enabled. Disable it below to call remote APIs like DeepSeek or OpenAI-compatible endpoints."
          );
        }
        await this.host.saveSettings();
        this.host.updateStatusBar();
        this.display();
      });
    });
    new import_obsidian.Setting(containerEl).setName("Chat completions endpoint URL").setDesc("OpenAI-compatible /v1/chat/completions URL (e.g. http://127.0.0.1:11434/v1/chat/completions or https://api.deepseek.com/v1/chat/completions).").addText(
      (text) => text.setPlaceholder(PROVIDER_PRESETS.ollama.endpointUrl).setValue(this.host.settings.endpointUrl).onChange(async (value) => {
        this.host.settings.endpointUrl = value.trim();
        await this.host.saveSettings();
        this.host.updateStatusBar();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Model name").setDesc("Examples: qwen2.5:14b, llama3.2, deepseek-chat, gpt-4o-mini.").addText(
      (text) => text.setPlaceholder("qwen2.5:14b").setValue(this.host.settings.model).onChange(async (value) => {
        this.host.settings.model = value.trim();
        await this.host.saveSettings();
        this.host.updateStatusBar();
      })
    );
    new import_obsidian.Setting(containerEl).setName("API key (optional for Ollama / LM Studio)").setDesc("Stored locally in your vault plugin data.json. Never logged or transmitted outside your configured provider.").addText((text) => {
      text.inputEl.type = "password";
      text.setPlaceholder("Leave blank for local Ollama / LM Studio").setValue(this.host.settings.apiKey).onChange(async (value) => {
        this.host.settings.apiKey = value.trim();
        await this.host.saveSettings();
      });
    });
    new import_obsidian.Setting(containerEl).setName("Max linked notes context").setDesc("Number of [[wikilinked]] notes attached when summarizing or chatting over the active note.").addSlider(
      (slider) => slider.setLimits(0, 15, 1).setValue(this.host.settings.maxLinkedNotes).onChange(async (value) => {
        this.host.settings.maxLinkedNotes = value;
        await this.host.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Privacy, secret redaction & folder guard").setHeading();
    new import_obsidian.Setting(containerEl).setName("Zero-telemetry local-only lock").setDesc("Hard-block any outbound LLM call to non-loopback endpoints. Keep on for air-gapped Ollama/LM Studio workflows; turn off to use DeepSeek or custom remote APIs.").addToggle(
      (toggle) => toggle.setValue(this.host.settings.zeroTelemetryMode).onChange(async (value) => {
        this.host.settings.zeroTelemetryMode = value;
        await this.host.saveSettings();
        this.host.updateStatusBar();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Auto-redact secrets before remote LLM calls").setDesc("Automatically strips OpenAI, Anthropic, GitHub, AWS, Stripe, JWT, PEM private keys & DB URIs before sending note text to remote endpoints.").addToggle(
      (toggle) => toggle.setValue(this.host.settings.redactSecretsBeforeSend).onChange(async (value) => {
        this.host.settings.redactSecretsBeforeSend = value;
        await this.host.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Also redact PII (emails, phone numbers, private IPs)").setDesc("Optional stricter redaction mode for personal journals or client meeting notes.").addToggle(
      (toggle) => toggle.setValue(this.host.settings.redactPii).onChange(async (value) => {
        this.host.settings.redactPii = value;
        await this.host.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Allowed folders allowlist (optional)").setDesc("One folder per line. When non-empty, only notes inside these folders are accessible to AI context, semantic index, and the MCP bridge.").addTextArea((area) => {
      area.setPlaceholder("Projects\nKnowledge\nDaily").setValue(this.host.settings.allowedFolders.join("\n")).onChange(async (value) => {
        this.host.settings.allowedFolders = parseFolderLines(value);
        await this.host.saveSettings();
        await this.host.restartMcpIfRunning();
      });
      area.inputEl.rows = 3;
    });
    new import_obsidian.Setting(containerEl).setName("Excluded folders denylist").setDesc(`One folder per line. Always denied (denylist overrides allowlist). ${configDir}/, .git/, and .trash/ are unconditionally blocked.`).addTextArea((area) => {
      area.setPlaceholder("Private\nSecrets\nTemplates").setValue(this.host.settings.excludedFolders.join("\n")).onChange(async (value) => {
        this.host.settings.excludedFolders = parseFolderLines(value);
        await this.host.saveSettings();
        await this.host.restartMcpIfRunning();
      });
      area.inputEl.rows = 3;
    });
    new import_obsidian.Setting(containerEl).setName("Pro offline license ($29 / \xA599 one-time)").setHeading();
    new import_obsidian.Setting(containerEl).setName("Offline Pro license key").setDesc(
      license.valid ? `Active Pro key (${license.edition}). Verified 100% offline via SHA-256 checksum.` : "Enter your VBPRO-XXXX-XXXXXXXX-XXXXXXXX key (zero license server, 100% offline verification)."
    ).addText(
      (text) => text.setPlaceholder("VBPRO-2026-XXXXXXXX-XXXXXXXX").setValue(this.host.settings.proLicenseKey).onChange(async (value) => {
        this.host.settings.proLicenseKey = value.trim();
        await this.host.saveSettings();
        this.host.updateStatusBar();
      })
    ).addButton(
      (btn) => btn.setButtonText("Verify offline").onClick(async () => {
        const check = validateProLicenseKey(this.host.settings.proLicenseKey);
        if (check.valid) {
          this.host.settings.proLicenseKey = check.normalizedKey ?? this.host.settings.proLicenseKey;
          await this.host.saveSettings();
          new import_obsidian.Notice(`VaultBridge AI Pro unlocked! (Edition ${check.edition})`);
          this.display();
        } else {
          new import_obsidian.Notice(`Invalid Pro key: ${check.reason ?? "Check formatting."}`);
        }
      })
    );
    if (!license.valid) {
      const linksDiv = containerEl.createDiv({ cls: "vaultbridge-storefront-links" });
      linksDiv.createSpan({ text: "Get a lifetime offline Pro key: " });
      const a1 = linksDiv.createEl("a", { text: "\u7231\u53D1\u7535 Afdian (\xA599)", href: STOREFRONT_URLS.afdian });
      a1.setAttr("target", "_blank");
      linksDiv.createSpan({ text: " \xB7 " });
      const a2 = linksDiv.createEl("a", { text: "\u9762\u5305\u591A MBD (\xA599)", href: STOREFRONT_URLS.mianbaoduo });
      a2.setAttr("target", "_blank");
      linksDiv.createSpan({ text: " \xB7 " });
      const a3 = linksDiv.createEl("a", { text: "Global checkout ($29)", href: STOREFRONT_URLS.global });
      a3.setAttr("target", "_blank");
    }
    new import_obsidian.Setting(containerEl).setName("Localhost 127.0.0.1 MCP / JSON-RPC bridge (Pro)").setHeading();
    new import_obsidian.Setting(containerEl).setName("MCP server status").setDesc(
      this.host.isMcpRunning() ? `Running strictly on http://127.0.0.1:${this.host.settings.mcpPort}/mcp` : "Stopped. Exposes vault_search, vault_read_note, vault_append_daily, and vault_backlinks exclusively on 127.0.0.1."
    ).addButton(
      (btn) => btn.setButtonText(this.host.isMcpRunning() ? "Stop MCP server" : "Start MCP server").setCta().onClick(async () => {
        if (this.host.isMcpRunning()) {
          await this.host.stopMcpServer();
        } else {
          await this.host.startMcpServer();
        }
        this.display();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Auto-start 127.0.0.1 MCP bridge on vault open (Pro)").setDesc("Automatically start the localhost MCP server when Obsidian opens this vault.").addToggle(
      (toggle) => toggle.setValue(this.host.settings.mcpAutoStart).onChange(async (value) => {
        this.host.settings.mcpAutoStart = value;
        await this.host.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Localhost port (bound strictly to 127.0.0.1)").setDesc("Default: 27124. Never exposed to 0.0.0.0 or LAN.").addText(
      (text) => text.setPlaceholder(String(DEFAULT_MCP_PORT)).setValue(String(this.host.settings.mcpPort)).onChange(async (value) => {
        const parsed = Number.parseInt(value, 10);
        if (!Number.isNaN(parsed) && parsed >= 1024 && parsed <= 65535) {
          this.host.settings.mcpPort = parsed;
          await this.host.saveSettings();
          await this.host.restartMcpIfRunning();
        }
      })
    );
    new import_obsidian.Setting(containerEl).setName("Daily notes folder for vault_append_daily").setDesc("Relative vault folder where MCP agents append YYYY-MM-DD.md daily entries.").addText(
      (text) => text.setPlaceholder("Daily").setValue(this.host.settings.mcpDailyNotesFolder).onChange(async (value) => {
        this.host.settings.mcpDailyNotesFolder = value.trim() || "Daily";
        await this.host.saveSettings();
        await this.host.restartMcpIfRunning();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Optional local bearer auth token").setDesc("If set, Cursor / Claude Desktop / local scripts must pass Authorization: Bearer <token>.").addText((text) => {
      text.inputEl.type = "password";
      text.setPlaceholder("Optional shared secret for local clients").setValue(this.host.settings.mcpAuthToken).onChange(async (value) => {
        this.host.settings.mcpAuthToken = value.trim();
        await this.host.saveSettings();
        await this.host.restartMcpIfRunning();
      });
    });
    new import_obsidian.Setting(containerEl).setName("Redact secrets in MCP tool responses").setDesc("Recommended on: strips API keys, private keys, and DB passwords before returning vault excerpts to external MCP agents.").addToggle(
      (toggle) => toggle.setValue(this.host.settings.mcpRedactSecrets).onChange(async (value) => {
        this.host.settings.mcpRedactSecrets = value;
        await this.host.saveSettings();
        await this.host.restartMcpIfRunning();
      })
    );
    const snippets = buildMcpClientConfigs(
      this.host.settings.mcpPort,
      this.host.settings.mcpAuthToken
    );
    new import_obsidian.Setting(containerEl).setName("Copy client MCP config").setDesc(`Endpoint: ${snippets.endpoint}`).addButton(
      (btn) => btn.setButtonText("Copy Cursor config").onClick(async () => {
        await navigator.clipboard.writeText(snippets.cursorJson);
        new import_obsidian.Notice("Copied Cursor MCP JSON config to clipboard.");
      })
    ).addButton(
      (btn) => btn.setButtonText("Copy Claude Desktop config").onClick(async () => {
        await navigator.clipboard.writeText(snippets.claudeDesktopJson);
        new import_obsidian.Notice("Copied Claude Desktop MCP JSON config to clipboard.");
      })
    );
    new import_obsidian.Setting(containerEl).setName("Batch semantic index & custom prompt templates (Pro)").setHeading();
    new import_obsidian.Setting(containerEl).setName("Semantic index export path").setDesc('Vault-relative JSON filename exported by "Export semantic vault index JSON (Pro)".').addText(
      (text) => text.setPlaceholder("vaultbridge-index.json").setValue(this.host.settings.semanticIndexOutputPath).onChange(async (value) => {
        this.host.settings.semanticIndexOutputPath = value.trim() || "vaultbridge-index.json";
        await this.host.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Custom prompt templates (JSON)").setDesc("Pro library of reusable templates supporting {{title}}, {{path}}, {{note}}, {{linked_notes}}, {{tags}}, {{date}}, and {{selection}}.").addTextArea((area) => {
      area.setValue(JSON.stringify(this.host.settings.customPromptTemplates, null, 2)).onChange(async (value) => {
        try {
          const parsed = JSON.parse(value);
          if (Array.isArray(parsed)) {
            this.host.settings.customPromptTemplates = parsed.map((tpl) => ({
              ...tpl,
              isProCustom: true
            }));
            await this.host.saveSettings();
          }
        } catch {
        }
      });
      area.inputEl.rows = 8;
      area.inputEl.addClass("vaultbridge-mono-textarea");
    });
  }
};

// src/main.ts
var VaultBridgeChatModal = class extends import_obsidian2.Modal {
  plugin;
  activeFile;
  activeContent;
  linkedNotes;
  constructor(app, plugin, activeFile, activeContent, linkedNotes) {
    super(app);
    this.plugin = plugin;
    this.activeFile = activeFile;
    this.activeContent = activeContent;
    this.linkedNotes = linkedNotes;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("vaultbridge-modal");
    const title = deriveNoteTitle(this.activeFile.path, this.activeContent);
    const isLocal = isLocalEndpoint(this.plugin.settings.endpointUrl);
    const secretCount = detectSecrets(this.activeContent, {
      includePii: this.plugin.settings.redactPii
    }).length;
    contentEl.createEl("h3", { text: `VaultBridge AI \u2014 ${title}` });
    const metaBar = contentEl.createDiv({ cls: "vaultbridge-meta-bar" });
    metaBar.createSpan({
      cls: "vaultbridge-badge",
      text: `${this.plugin.settings.provider.toUpperCase()} \xB7 ${this.plugin.settings.model}`
    });
    metaBar.createSpan({
      cls: "vaultbridge-badge",
      text: `Linked notes: ${this.linkedNotes.length}`
    });
    metaBar.createSpan({
      cls: isLocal ? "vaultbridge-badge vaultbridge-badge-local" : "vaultbridge-badge vaultbridge-badge-shield",
      text: isLocal ? "100% Local Loopback" : secretCount > 0 ? `Secret Shield: ${secretCount} finding(s) will redact` : "Secret Shield: Clean"
    });
    const promptInput = contentEl.createEl("textarea", {
      cls: "vaultbridge-prompt-input",
      attr: {
        rows: "4",
        placeholder: 'Ask a question over this note + linked notes (e.g. "Synthesize key risks and open action items")...'
      }
    });
    const controls = contentEl.createDiv({ cls: "vaultbridge-actions" });
    const askBtn = controls.createEl("button", { text: "Ask LLM", cls: "mod-cta" });
    const summarizeBtn = controls.createEl("button", { text: "Summarize note + links" });
    const copyBtn = controls.createEl("button", { text: "Copy output" });
    const insertBtn = controls.createEl("button", { text: "Insert callout into note" });
    copyBtn.disabled = true;
    insertBtn.disabled = true;
    const statusEl = contentEl.createDiv({ cls: "vaultbridge-status-text" });
    const outputEl = contentEl.createEl("pre", { cls: "vaultbridge-output" });
    let lastResult = null;
    const runAction = async (fn) => {
      askBtn.disabled = true;
      summarizeBtn.disabled = true;
      statusEl.setText("Contacting configured LLM endpoint...");
      outputEl.setText("");
      try {
        lastResult = await fn();
        outputEl.setText(lastResult.content);
        const shieldNote = lastResult.redactedSecretCount > 0 ? ` \xB7 Shielded ${lastResult.redactedSecretCount} secret(s)` : "";
        statusEl.setText(
          `Done (${lastResult.model} \xB7 ${lastResult.isLocal ? "Local" : "Remote"}${shieldNote})`
        );
        copyBtn.disabled = false;
        insertBtn.disabled = false;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        statusEl.setText(`Error: ${msg}`);
        new import_obsidian2.Notice(`VaultBridge AI: ${msg}`);
      } finally {
        askBtn.disabled = false;
        summarizeBtn.disabled = false;
      }
    };
    const activeCtx = {
      path: this.activeFile.path,
      title,
      content: this.activeContent
    };
    askBtn.addEventListener("click", () => {
      const q = promptInput.value.trim();
      if (!q) {
        new import_obsidian2.Notice("Enter a question first.");
        return;
      }
      void runAction(
        () => this.plugin.createLlmClient().askOverNoteContext(q, activeCtx, this.linkedNotes)
      );
    });
    summarizeBtn.addEventListener("click", () => {
      void runAction(
        () => this.plugin.createLlmClient().summarizeActiveNote(activeCtx, this.linkedNotes)
      );
    });
    copyBtn.addEventListener("click", () => {
      if (!lastResult) return;
      void navigator.clipboard.writeText(lastResult.content).then(() => {
        new import_obsidian2.Notice("Copied VaultBridge AI output to clipboard.");
      });
    });
    insertBtn.addEventListener("click", () => {
      if (!lastResult) return;
      const resultSnapshot = lastResult;
      const calloutLines = resultSnapshot.content.split("\n").map((line) => `> ${line}`).join("\n");
      const block = `

> [!summary] VaultBridge AI (${resultSnapshot.model})
${calloutLines}
`;
      void this.app.vault.append(this.activeFile, block).then(() => {
        new import_obsidian2.Notice(`Inserted VaultBridge summary into ${this.activeFile.basename}.`);
        this.close();
      });
    });
  }
  onClose() {
    this.contentEl.empty();
  }
};
var ProUpgradeModal = class extends import_obsidian2.Modal {
  plugin;
  featureName;
  constructor(app, plugin, featureName) {
    super(app);
    this.plugin = plugin;
    this.featureName = featureName;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("vaultbridge-modal");
    contentEl.createEl("h3", { text: "Unlock VaultBridge AI Pro (Offline Key)" });
    contentEl.createEl("p", {
      text: `"${this.featureName}" is part of VaultBridge AI Pro ($29 / \xA599 one-time, verified 100% offline with zero telemetry):`
    });
    const list = contentEl.createEl("ul");
    list.createEl("li", {
      text: "Strictly 127.0.0.1 Localhost MCP Server (vault_search, vault_read_note, vault_append_daily, vault_backlinks) for Cursor, Claude Desktop & Antigravity"
    });
    list.createEl("li", {
      text: "Batch Vault Auto-Linker & Semantic Index JSON Export (vaultbridge-index.json)"
    });
    list.createEl("li", {
      text: "Custom Prompt Templates Library with {{note}}, {{linked_notes}}, {{tags}}, {{selection}}"
    });
    const links = contentEl.createDiv({ cls: "vaultbridge-storefront-links" });
    const a1 = links.createEl("a", { text: "\u7231\u53D1\u7535 Afdian (\xA599)", href: STOREFRONT_URLS.afdian });
    a1.setAttr("target", "_blank");
    links.createSpan({ text: " \xB7 " });
    const a2 = links.createEl("a", { text: "\u9762\u5305\u591A MBD (\xA599)", href: STOREFRONT_URLS.mianbaoduo });
    a2.setAttr("target", "_blank");
    links.createSpan({ text: " \xB7 " });
    const a3 = links.createEl("a", { text: "Global Pro ($29)", href: STOREFRONT_URLS.global });
    a3.setAttr("target", "_blank");
    const inputRow = contentEl.createDiv({ cls: "vaultbridge-license-row" });
    const input = inputRow.createEl("input", {
      type: "text",
      placeholder: "VBPRO-2026-XXXXXXXX-XXXXXXXX",
      value: this.plugin.settings.proLicenseKey
    });
    const activateBtn = inputRow.createEl("button", {
      text: "Activate offline key",
      cls: "mod-cta"
    });
    activateBtn.addEventListener("click", () => {
      const result = validateProLicenseKey(input.value);
      if (!result.valid) {
        new import_obsidian2.Notice(`Invalid key: ${result.reason ?? "Check key format."}`);
        return;
      }
      this.plugin.settings.proLicenseKey = result.normalizedKey ?? input.value.trim().toUpperCase();
      void this.plugin.saveSettings().then(() => {
        this.plugin.updateStatusBar();
        new import_obsidian2.Notice(`VaultBridge AI Pro activated! (Edition ${result.edition})`);
        this.close();
      });
    });
  }
  onClose() {
    this.contentEl.empty();
  }
};
var PromptTemplatePickerModal = class extends import_obsidian2.FuzzySuggestModal {
  templates;
  onChoose;
  constructor(app, templates, onChoose) {
    super(app);
    this.templates = templates;
    this.onChoose = onChoose;
    this.setPlaceholder("Select a VaultBridge AI prompt template...");
  }
  getItems() {
    return this.templates;
  }
  getItemText(item) {
    return `${item.name} \u2014 ${item.description}`;
  }
  onChooseItem(item) {
    this.onChoose(item);
  }
};
var VaultBridgePlugin = class extends import_obsidian2.Plugin {
  settings = { ...DEFAULT_SETTINGS };
  mcpServer = null;
  statusBarEl = null;
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new VaultBridgeSettingTab(this.app, this));
    this.addRibbonIcon("brain-circuit", "VaultBridge AI assistant", () => {
      void this.openAssistantForActiveNote();
    });
    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass("vaultbridge-status-bar");
    this.updateStatusBar();
    this.addCommand({
      id: "open-assistant",
      name: "Open AI chat over active note and linked notes",
      callback: () => {
        void this.openAssistantForActiveNote();
      }
    });
    this.addCommand({
      id: "summarize-active-note",
      name: "Summarize active note and linked context",
      callback: () => {
        void this.summarizeActiveNoteCommand();
      }
    });
    this.addCommand({
      id: "auto-tag-and-frontmatter",
      name: "Auto-structure YAML frontmatter and tags for active note",
      callback: () => {
        void this.autoStructureFrontmatterCommand();
      }
    });
    this.addCommand({
      id: "preview-secret-redaction",
      name: "Scan active note for secrets",
      callback: () => {
        void this.scanActiveNoteForSecretsCommand();
      }
    });
    this.addCommand({
      id: "toggle-zero-telemetry",
      name: "Toggle zero-telemetry local-only privacy mode",
      callback: async () => {
        this.settings.zeroTelemetryMode = !this.settings.zeroTelemetryMode;
        await this.saveSettings();
        this.updateStatusBar();
        new import_obsidian2.Notice(
          this.settings.zeroTelemetryMode ? "Zero-telemetry local-only lock enabled (remote endpoints blocked)." : "Zero-telemetry local-only lock disabled (remote endpoints allowed with secret redaction)."
        );
      }
    });
    this.addCommand({
      id: "toggle-mcp-server",
      name: "Start or stop localhost 127.0.0.1 MCP server (Pro)",
      callback: () => {
        if (this.isMcpRunning()) {
          void this.stopMcpServer();
        } else {
          void this.startMcpServer();
        }
      }
    });
    this.addCommand({
      id: "copy-mcp-config",
      name: "Copy Cursor / Claude Desktop MCP config JSON (Pro)",
      callback: async () => {
        if (!this.ensureProOrPrompt("Localhost 127.0.0.1 MCP Server Config")) return;
        const configs = buildMcpClientConfigs(this.settings.mcpPort, this.settings.mcpAuthToken);
        await navigator.clipboard.writeText(configs.cursorJson);
        new import_obsidian2.Notice(`Copied Cursor MCP config for ${configs.endpoint}`);
      }
    });
    this.addCommand({
      id: "run-custom-prompt",
      name: "Run custom prompt template on active note (Pro)",
      callback: () => {
        void this.runCustomPromptTemplateCommand();
      }
    });
    this.addCommand({
      id: "export-semantic-index",
      name: "Export semantic vault index JSON (Pro)",
      callback: () => {
        void this.exportSemanticIndexCommand();
      }
    });
    this.addCommand({
      id: "batch-auto-link",
      name: "Batch auto-link unlinked note mentions across vault (Pro)",
      callback: () => {
        void this.batchAutoLinkVaultCommand();
      }
    });
    if (this.settings.mcpAutoStart && isProUnlocked(this.settings.proLicenseKey)) {
      this.app.workspace.onLayoutReady(() => {
        void this.startMcpServer();
      });
    }
  }
  onunload() {
    if (this.mcpServer) {
      void this.mcpServer.stop();
      this.mcpServer = null;
    }
  }
  async loadSettings() {
    const saved = await this.loadData();
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...saved ?? {},
      allowedFolders: Array.isArray(saved?.allowedFolders) ? saved.allowedFolders : [...DEFAULT_SETTINGS.allowedFolders],
      excludedFolders: Array.isArray(saved?.excludedFolders) ? saved.excludedFolders : [...DEFAULT_SETTINGS.excludedFolders],
      customPromptTemplates: Array.isArray(saved?.customPromptTemplates) ? saved.customPromptTemplates : [...DEFAULT_SETTINGS.customPromptTemplates]
    };
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  getAccessPolicy() {
    return {
      allowedFolders: this.settings.allowedFolders,
      excludedFolders: this.settings.excludedFolders,
      configDir: this.app.vault.configDir
    };
  }
  createLlmClient() {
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
        licenseKey: this.settings.proLicenseKey
      },
      async (input, init) => {
        const rawHeaders = init?.headers;
        const res = await (0, import_obsidian2.requestUrl)({
          url: String(input),
          method: init?.method ?? "POST",
          headers: rawHeaders,
          body: typeof init?.body === "string" ? init.body : void 0,
          throw: false
        });
        return {
          ok: res.status >= 200 && res.status < 300,
          status: res.status,
          statusText: String(res.status),
          text: () => Promise.resolve(res.text)
        };
      }
    );
  }
  isMcpRunning() {
    return this.mcpServer !== null && this.mcpServer.isRunning();
  }
  updateStatusBar() {
    if (!this.statusBarEl) return;
    const providerLabel = PROVIDER_PRESETS[this.settings.provider]?.id ?? this.settings.provider;
    const localTag = this.settings.zeroTelemetryMode ? "Local-Lock" : "Shield";
    const mcpTag = this.isMcpRunning() ? ` \xB7 MCP 127.0.0.1:${this.mcpServer?.getPort()}` : "";
    this.statusBarEl.setText(`VaultBridge [${providerLabel} \xB7 ${localTag}${mcpTag}]`);
  }
  getVaultBasePath() {
    const adapter = this.app.vault.adapter;
    if (adapter instanceof import_obsidian2.FileSystemAdapter) {
      return adapter.getBasePath();
    }
    throw new Error("Localhost MCP Server requires Obsidian Desktop FileSystemAdapter.");
  }
  ensureProOrPrompt(featureLabel) {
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
  async startMcpServer() {
    if (!this.ensureProOrPrompt("Localhost 127.0.0.1 MCP Server")) return;
    try {
      const vaultRoot = this.getVaultBasePath();
      if (this.mcpServer) {
        await this.mcpServer.stop();
      }
      this.mcpServer = new VaultBridgeMcpServer({
        vaultRoot,
        licenseKey: this.settings.proLicenseKey,
        host: "127.0.0.1",
        port: this.settings.mcpPort,
        allowedFolders: this.settings.allowedFolders,
        excludedFolders: this.settings.excludedFolders,
        dailyNotesFolder: this.settings.mcpDailyNotesFolder,
        redactSecrets: this.settings.mcpRedactSecrets,
        redactPii: this.settings.redactPii,
        authToken: this.settings.mcpAuthToken
      });
      const started = await this.mcpServer.start();
      this.settings.mcpEnabled = true;
      await this.saveSettings();
      this.updateStatusBar();
      new import_obsidian2.Notice(`VaultBridge MCP Server running strictly on ${started.url}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      new import_obsidian2.Notice(`Failed to start VaultBridge MCP Server: ${msg}`);
    }
  }
  async stopMcpServer() {
    if (this.mcpServer) {
      await this.mcpServer.stop();
      this.mcpServer = null;
    }
    this.settings.mcpEnabled = false;
    await this.saveSettings();
    this.updateStatusBar();
    new import_obsidian2.Notice("VaultBridge MCP server stopped.");
  }
  async restartMcpIfRunning() {
    if (this.isMcpRunning()) {
      await this.stopMcpServer();
      await this.startMcpServer();
    }
  }
  async gatherActiveAndLinkedNotes() {
    const view = this.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView);
    const file = view?.file ?? this.app.workspace.getActiveFile();
    if (!file) {
      new import_obsidian2.Notice("Open a Markdown note first.");
      return null;
    }
    const policy = this.getAccessPolicy();
    const check = checkVaultRelativePath(file.path, policy);
    if (!check.allowed) {
      new import_obsidian2.Notice(`VaultBridge blocked "${file.path}": ${check.reason}`);
      return null;
    }
    const content = await this.app.vault.read(file);
    const linkNames = extractLinks(content).slice(0, this.settings.maxLinkedNotes);
    const linked = [];
    const seen = /* @__PURE__ */ new Set([file.path]);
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
        content: targetContent
      });
    }
    return { file, content, linked };
  }
  async openAssistantForActiveNote() {
    const gathered = await this.gatherActiveAndLinkedNotes();
    if (!gathered) return;
    new VaultBridgeChatModal(
      this.app,
      this,
      gathered.file,
      gathered.content,
      gathered.linked
    ).open();
  }
  async summarizeActiveNoteCommand() {
    const gathered = await this.gatherActiveAndLinkedNotes();
    if (!gathered) return;
    new import_obsidian2.Notice(`VaultBridge AI: Summarizing ${gathered.file.basename} + ${gathered.linked.length} linked note(s)...`);
    try {
      const res = await this.createLlmClient().summarizeActiveNote(
        {
          path: gathered.file.path,
          title: deriveNoteTitle(gathered.file.path, gathered.content),
          content: gathered.content
        },
        gathered.linked
      );
      const calloutBody = res.content.split("\n").map((line) => `> ${line}`).join("\n");
      await this.app.vault.append(
        gathered.file,
        `

> [!summary] VaultBridge AI (${res.model})
${calloutBody}
`
      );
      const shieldMsg = res.redactedSecretCount > 0 ? ` (redacted ${res.redactedSecretCount} secret(s))` : "";
      new import_obsidian2.Notice(`Inserted summary into ${gathered.file.basename}${shieldMsg}.`);
    } catch (err) {
      new import_obsidian2.Notice(`VaultBridge AI error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  async autoStructureFrontmatterCommand() {
    const gathered = await this.gatherActiveAndLinkedNotes();
    if (!gathered) return;
    new import_obsidian2.Notice(`VaultBridge AI: Structuring YAML frontmatter for ${gathered.file.basename}...`);
    try {
      const suggestion = await this.createLlmClient().suggestFrontmatter({
        path: gathered.file.path,
        title: deriveNoteTitle(gathered.file.path, gathered.content),
        content: gathered.content
      });
      const updatedContent = mergeFrontmatter(gathered.content, {
        title: suggestion.title,
        summary: suggestion.summary,
        tags: suggestion.tags,
        category: suggestion.category,
        updated: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
        ai_structured: true
      });
      await this.app.vault.modify(gathered.file, updatedContent);
      const shieldMsg = suggestion.redactedSecretCount > 0 ? ` (shielded ${suggestion.redactedSecretCount} secret(s))` : "";
      new import_obsidian2.Notice(
        `Frontmatter updated with ${suggestion.tags.length} tag(s)${shieldMsg}.`
      );
    } catch (err) {
      new import_obsidian2.Notice(`Frontmatter error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  async scanActiveNoteForSecretsCommand() {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new import_obsidian2.Notice("Open a Markdown note to scan.");
      return;
    }
    const content = await this.app.vault.read(file);
    const findings = detectSecrets(content, { includePii: this.settings.redactPii });
    if (findings.length === 0) {
      new import_obsidian2.Notice(`Secret Shield: No secrets detected in ${file.basename}.`);
      return;
    }
    const summary = findings.slice(0, 5).map((f) => `L${f.line} ${f.placeholder} (${f.preview})`).join(", ");
    new import_obsidian2.Notice(
      `Secret Shield found ${findings.length} secret(s) in ${file.basename}: ${summary}. They will be auto-redacted before remote LLM or MCP transfer.`,
      8e3
    );
  }
  async runCustomPromptTemplateCommand() {
    if (!this.ensureProOrPrompt("Custom Prompt Templates Library")) return;
    const gathered = await this.gatherActiveAndLinkedNotes();
    if (!gathered) return;
    const allTemplates = [
      ...BUILTIN_PROMPT_TEMPLATES,
      ...this.settings.customPromptTemplates.filter(
        (custom) => !BUILTIN_PROMPT_TEMPLATES.some((b) => b.id === custom.id)
      )
    ];
    const view = this.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView);
    const selection = view?.editor?.getSelection() ?? "";
    new PromptTemplatePickerModal(this.app, allTemplates, (tpl) => {
      new import_obsidian2.Notice(`Running template "${tpl.name}"...`);
      void this.createLlmClient().runPromptTemplate(
        tpl,
        {
          path: gathered.file.path,
          title: deriveNoteTitle(gathered.file.path, gathered.content),
          content: gathered.content
        },
        gathered.linked,
        selection
      ).then(async (res) => {
        await navigator.clipboard.writeText(res.content);
        new import_obsidian2.Notice(`Template "${tpl.name}" complete \u2014 copied output to clipboard!`);
      }).catch((err) => {
        new import_obsidian2.Notice(`Template error: ${err instanceof Error ? err.message : String(err)}`);
      });
    }).open();
  }
  async collectAllowedVaultNotes() {
    const policy = this.getAccessPolicy();
    const mdFiles = this.app.vault.getMarkdownFiles();
    const allowed = [];
    for (const file of mdFiles) {
      const check = checkVaultRelativePath(file.path, policy);
      if (!check.allowed) continue;
      const content = await this.app.vault.cachedRead(file);
      allowed.push({ file, record: { path: file.path, content } });
    }
    return allowed;
  }
  async exportSemanticIndexCommand() {
    if (!this.ensureProOrPrompt("Semantic Vault Index JSON Export")) return;
    const outPath = (0, import_obsidian2.normalizePath)(
      this.settings.semanticIndexOutputPath.trim() || "vaultbridge-index.json"
    );
    const allowed = await this.collectAllowedVaultNotes();
    const index = buildSemanticIndex(allowed.map((item) => item.record));
    const jsonPayload = JSON.stringify(index, null, 2);
    const existing = this.app.vault.getAbstractFileByPath(outPath);
    if (existing instanceof import_obsidian2.TFile) {
      await this.app.vault.process(existing, () => jsonPayload);
    } else {
      await this.app.vault.create(outPath, jsonPayload);
    }
    new import_obsidian2.Notice(
      `Exported semantic index (${index.noteCount} notes, ${index.totalWords} words) -> ${outPath}`
    );
  }
  async batchAutoLinkVaultCommand() {
    if (!this.ensureProOrPrompt("Batch Vault Auto-Linker")) return;
    const allowed = await this.collectAllowedVaultNotes();
    const candidates = allowed.map(({ file, record }) => {
      const fm = parseFrontmatter(record.content);
      const aliases = Array.isArray(fm.data.aliases) ? fm.data.aliases.map(String) : typeof fm.data.aliases === "string" ? [fm.data.aliases] : [];
      return {
        basename: file.basename,
        path: file.path,
        aliases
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
    new import_obsidian2.Notice(
      `Batch Auto-Linker complete: added ${totalLinksAdded} [[wikilink(s)]] across ${modifiedNotes} note(s).`
    );
  }
};
