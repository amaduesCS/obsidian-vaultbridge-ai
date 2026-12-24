/**
 * Obsidian VaultBridge AI — Vault Path Security Guard, Markdown Frontmatter Structurer,
 * Link/Backlink Parser, Batch Auto-Linker & Semantic Index JSON Exporter.
 *
 * Pure Node + TypeScript (zero Obsidian runtime dependency) so it runs identically
 * inside Obsidian Electron and automated `node --test` suites.
 */

import fs from 'fs';
import path from 'path';

export const ALWAYS_BLOCKED_SEGMENTS = Object.freeze([
  '.git',
  '.trash',
  '.ds_store',
  'node_modules',
]);

export interface VaultAccessPolicy {
  /** If non-empty, ONLY relative paths inside one of these folders are permitted. */
  allowedFolders: string[];
  /** Relative folder prefixes that are always denied. */
  excludedFolders: string[];
  /** Optional custom Obsidian config directory name (blocked unconditionally). */
  configDir?: string;
}

export interface PathCheckResult {
  allowed: boolean;
  normalizedPath?: string;
  reason?: string;
}

export class VaultPathSecurityError extends Error {
  public readonly code = 'VAULT_PATH_DENIED';
  public readonly requestedPath: string;

  constructor(requestedPath: string, reason: string) {
    super(`Access denied for vault path "${requestedPath}": ${reason}`);
    this.name = 'VaultPathSecurityError';
    this.requestedPath = requestedPath;
  }
}

/**
 * Normalize a folder configuration entry into clean POSIX relative prefix (no leading/trailing slashes).
 */
export function normalizeFolderEntry(folder: string): string {
  return String(folder || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
}

/**
 * Validate and normalize a vault-relative path against traversal attacks, hidden system folders,
 * denylist exclusions, and explicit folder allowlists.
 */
export function checkVaultRelativePath(
  rawPath: string,
  policy: VaultAccessPolicy,
): PathCheckResult {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    return { allowed: false, reason: 'Path must be a non-empty relative string.' };
  }

  const trimmed = rawPath.trim();

  if (trimmed.includes('\0')) {
    return { allowed: false, reason: 'Null bytes are prohibited in vault paths.' };
  }

  // Reject encoded traversal attempts such as %2e%2e or %2f
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    // Keep raw trimmed string if malformed URI sequence
  }
  for (const candidate of [trimmed, decoded]) {
    if (
      candidate.startsWith('/') ||
      candidate.startsWith('\\') ||
      /^[A-Za-z]:/.test(candidate)
    ) {
      return { allowed: false, reason: 'Absolute paths are forbidden; use vault-relative paths.' };
    }
    const rawParts = candidate.replace(/\\/g, '/').split('/');
    for (const seg of rawParts) {
      if (seg === '..') {
        return { allowed: false, reason: 'Path traversal ("..") is strictly blocked.' };
      }
    }
  }

  const slashNormalized = trimmed.replace(/\\/g, '/');
  const rawSegments = slashNormalized.split('/').filter((s) => s.length > 0 && s !== '.');
  if (rawSegments.length === 0) {
    return { allowed: false, reason: 'Path resolves to empty vault root.' };
  }

  // Unconditionally block hidden dot-directories (config dir, .git, .trash, etc.) and custom configDir
  const customConfigDir = policy.configDir ? normalizeFolderEntry(policy.configDir).toLowerCase() : '';
  for (const seg of rawSegments) {
    const lower = seg.toLowerCase();
    if (ALWAYS_BLOCKED_SEGMENTS.includes(lower) || (customConfigDir && lower === customConfigDir)) {
      return { allowed: false, reason: `System directory "${seg}" is always blocked.` };
    }
    if (seg.startsWith('.')) {
      return { allowed: false, reason: `Hidden path segment "${seg}" is blocked by security policy.` };
    }
  }

  const normalized = rawSegments.join('/');
  const lowerNormalized = normalized.toLowerCase();

  // Check excluded folders (denylist always wins over allowlist)
  const excluded = (policy.excludedFolders || [])
    .map(normalizeFolderEntry)
    .filter(Boolean);
  for (const ex of excluded) {
    const exLower = ex.toLowerCase();
    if (lowerNormalized === exLower || lowerNormalized.startsWith(`${exLower}/`)) {
      return { allowed: false, reason: `Path is inside excluded folder "${ex}".` };
    }
  }

  // Check explicit allowlist (when configured / non-empty)
  const allowed = (policy.allowedFolders || [])
    .map(normalizeFolderEntry)
    .filter(Boolean);
  if (allowed.length > 0) {
    const isMatched = allowed.some((prefix) => {
      const prefixLower = prefix.toLowerCase();
      return lowerNormalized === prefixLower || lowerNormalized.startsWith(`${prefixLower}/`);
    });
    if (!isMatched) {
      return {
        allowed: false,
        reason: `Path is outside configured allowlist [${allowed.join(', ')}].`,
      };
    }
  }

  return { allowed: true, normalizedPath: normalized };
}

/**
 * Resolve a vault-relative path safely against a real filesystem vault root,
 * verifying both policy compliance and symlink containment.
 */
export function resolveSafeVaultFilePath(
  vaultRoot: string,
  rawPath: string,
  policy: VaultAccessPolicy,
): { relativePath: string; absolutePath: string } {
  const check = checkVaultRelativePath(rawPath, policy);
  if (!check.allowed || !check.normalizedPath) {
    throw new VaultPathSecurityError(rawPath, check.reason ?? 'Blocked by policy.');
  }

  const resolvedRoot = path.resolve(vaultRoot);
  const realRoot = fs.existsSync(resolvedRoot) ? fs.realpathSync(resolvedRoot) : resolvedRoot;
  const candidateAbs = path.resolve(resolvedRoot, check.normalizedPath);

  if (candidateAbs !== resolvedRoot && !candidateAbs.startsWith(resolvedRoot + path.sep)) {
    throw new VaultPathSecurityError(rawPath, 'Resolved path escapes vault root.');
  }

  // Walk up to nearest existing parent to prevent symlink escape even for not-yet-created files
  let probe = candidateAbs;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  if (fs.existsSync(probe)) {
    const realProbe = fs.realpathSync(probe);
    if (realProbe !== realRoot && !realProbe.startsWith(realRoot + path.sep)) {
      throw new VaultPathSecurityError(rawPath, 'Symlink target escapes vault root.');
    }
  }

  return { relativePath: check.normalizedPath, absolutePath: candidateAbs };
}

/**
 * Recursively list all allowed Markdown (.md) notes in a vault directory on disk.
 */
export function listAllowedMarkdownFiles(
  vaultRoot: string,
  policy: VaultAccessPolicy,
): string[] {
  const results: string[] = [];
  const resolvedRoot = path.resolve(vaultRoot);
  if (!fs.existsSync(resolvedRoot)) return results;

  const realRoot = fs.realpathSync(resolvedRoot);

  const walk = (currentDir: string, relPrefix: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      if (ALWAYS_BLOCKED_SEGMENTS.includes(entry.name.toLowerCase())) continue;

      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const fullPath = path.join(currentDir, entry.name);

      // Guard against symlinks escaping vault root
      let realEntry: string;
      try {
        realEntry = fs.realpathSync(fullPath);
      } catch {
        continue;
      }
      if (realEntry !== realRoot && !realEntry.startsWith(realRoot + path.sep)) {
        continue;
      }

      if (entry.isDirectory()) {
        // Prune explicitly excluded directories early
        const excluded = (policy.excludedFolders || []).map(normalizeFolderEntry).filter(Boolean);
        const relLower = relPath.toLowerCase();
        const isExcluded = excluded.some((ex) => {
          const exLower = ex.toLowerCase();
          return relLower === exLower || relLower.startsWith(`${exLower}/`);
        });
        if (isExcluded) continue;

        walk(fullPath, relPath);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        const check = checkVaultRelativePath(relPath, policy);
        if (check.allowed && check.normalizedPath) {
          results.push(check.normalizedPath);
        }
      }
    }
  };

  walk(resolvedRoot, '');
  return results;
}

/* -------------------------------------------------------------------------- */
/*  Markdown Parsing, Frontmatter Structuring & Wikilink Extraction           */
/* -------------------------------------------------------------------------- */

export interface ParsedFrontmatter {
  hasFrontmatter: boolean;
  data: Record<string, string | string[] | boolean | number>;
  body: string;
  rawFrontmatter: string;
}

export interface FrontmatterUpdate {
  title?: string;
  summary?: string;
  tags?: string[];
  category?: string;
  updated?: string;
  ai_structured?: boolean;
}

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"');
  }
  return trimmed;
}

function formatYamlScalar(value: string | number | boolean): string {
  if (typeof value === 'boolean' || typeof value === 'number') {
    return String(value);
  }
  const clean = value.replace(/\r?\n/g, ' ').trim();
  if (/[:#[\]{},&*!|>'"%@`]|^\s|\s$/.test(clean) || clean === '') {
    return `"${clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return clean;
}

export function parseFrontmatter(markdown: string): ParsedFrontmatter {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const fmMatch = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized);
  if (!fmMatch) {
    return {
      hasFrontmatter: false,
      data: {},
      body: normalized,
      rawFrontmatter: '',
    };
  }

  const rawFrontmatter = fmMatch[1];
  const body = normalized.slice(fmMatch[0].length);
  const data: Record<string, string | string[] | boolean | number> = {};

  const lines = rawFrontmatter.split('\n');
  let activeListKey: string | null = null;

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;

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

    if (trimmedVal.startsWith('[') && trimmedVal.endsWith(']')) {
      const inner = trimmedVal.slice(1, -1).trim();
      data[key] = inner
        ? inner
            .split(',')
            .map((part) => unquoteYamlScalar(part))
            .filter(Boolean)
        : [];
    } else if (trimmedVal === 'true' || trimmedVal === 'false') {
      data[key] = trimmedVal === 'true';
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
    rawFrontmatter,
  };
}

/**
 * Safely merge structured metadata into a Markdown note's YAML frontmatter
 * while preserving user-defined properties and note body verbatim.
 */
export function mergeFrontmatter(markdown: string, update: FrontmatterUpdate): string {
  const parsed = parseFrontmatter(markdown);
  const merged: Record<string, string | string[] | boolean | number> = { ...parsed.data };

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
    const existingTags = Array.isArray(merged.tags)
      ? merged.tags
      : typeof merged.tags === 'string' && merged.tags.trim()
        ? merged.tags.split(/[,\s]+/).filter(Boolean)
        : [];
    const seen = new Set<string>();
    const combined: string[] = [];
    for (const t of [...existingTags, ...update.tags]) {
      const clean = String(t).trim().replace(/^#/, '').toLowerCase();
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

  if (typeof update.ai_structured === 'boolean') {
    merged.ai_structured = update.ai_structured;
  }

  const lines: string[] = ['---'];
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
  lines.push('---');

  const body = parsed.body.replace(/^\n+/, '');
  return `${lines.join('\n')}\n\n${body}`;
}

function stripFencedCodeBlocks(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]+`/g, '');
}

export function extractTags(markdown: string): string[] {
  const parsed = parseFrontmatter(markdown);
  const found = new Set<string>();

  const fmTags = parsed.data.tags;
  if (Array.isArray(fmTags)) {
    for (const t of fmTags) {
      const clean = String(t).trim().replace(/^#/, '').toLowerCase();
      if (clean) found.add(clean);
    }
  } else if (typeof fmTags === 'string') {
    for (const t of fmTags.split(/[,\s]+/)) {
      const clean = t.trim().replace(/^#/, '').toLowerCase();
      if (clean) found.add(clean);
    }
  }

  const bodyClean = stripFencedCodeBlocks(parsed.body);
  const inlineTagRe = /(?:^|[\s([（])#([A-Za-z0-9_\u4e00-\u9fff][A-Za-z0-9_\-/\u4e00-\u9fff]*)/g;
  let m: RegExpExecArray | null;
  while ((m = inlineTagRe.exec(bodyClean)) !== null) {
    found.add(m[1].toLowerCase());
  }

  return Array.from(found);
}

export function extractHeadings(markdown: string): string[] {
  const parsed = parseFrontmatter(markdown);
  const bodyClean = parsed.body.replace(/```[\s\S]*?```/g, '');
  const headings: string[] = [];
  for (const line of bodyClean.split('\n')) {
    const m = /^#{1,6}\s+(.+?)\s*#*$/.exec(line.trim());
    if (m) headings.push(m[1].trim());
  }
  return headings;
}

export function extractLinks(markdown: string): string[] {
  const parsed = parseFrontmatter(markdown);
  const bodyClean = stripFencedCodeBlocks(parsed.body);
  const links = new Set<string>();

  // Wikilinks: [[Target]], [[Target|Alias]], [[Target#Heading|Alias]], ![[Embed]]
  const wikiRe = /!?\[\[([^\]|#\n]+)(?:#[^\]|\n]+)?(?:\|[^\]\n]+)?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = wikiRe.exec(bodyClean)) !== null) {
    const target = m[1].trim();
    if (target) links.add(target);
  }

  // Local Markdown links: [Label](relative/note.md)
  const mdLinkRe = /\[[^\]]+\]\(([^)\s]+)\)/g;
  while ((m = mdLinkRe.exec(bodyClean)) !== null) {
    const rawTarget = m[1].trim();
    if (/^[a-z]+:\/\//i.test(rawTarget) || rawTarget.startsWith('#') || rawTarget.startsWith('mailto:')) {
      continue;
    }
    const withoutAnchor = rawTarget.split('#')[0];
    if (withoutAnchor.toLowerCase().endsWith('.md')) {
      links.add(withoutAnchor);
    }
  }

  return Array.from(links);
}

export function deriveNoteTitle(relPath: string, markdown: string): string {
  const parsed = parseFrontmatter(markdown);
  if (typeof parsed.data.title === 'string' && parsed.data.title.trim()) {
    return parsed.data.title.trim();
  }
  const headings = extractHeadings(markdown);
  if (headings.length > 0) {
    return headings[0];
  }
  return path.posix.basename(relPath.replace(/\\/g, '/'), '.md');
}

/* -------------------------------------------------------------------------- */
/*  Pro Feature: Semantic Index Builder & Batch Auto-Linker                   */
/* -------------------------------------------------------------------------- */

export interface VaultNoteRecord {
  path: string;
  content: string;
}

export interface SemanticNoteEntry {
  path: string;
  basename: string;
  title: string;
  aliases: string[];
  tags: string[];
  headings: string[];
  wordCount: number;
  outgoingLinks: string[];
  backlinks: string[];
  keywords: string[];
  suggestedLinks: string[];
}

export interface SemanticVaultIndex {
  schemaVersion: '1.0.0';
  generator: 'obsidian-vaultbridge-ai';
  generatedAt: string;
  noteCount: number;
  totalWords: number;
  notes: SemanticNoteEntry[];
}

export interface AutoLinkTarget {
  basename: string;
  path: string;
  aliases?: string[];
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'are', 'was', 'were',
  'will', 'your', 'about', 'into', 'over', 'after', 'before', 'when', 'where', 'what',
  'which', 'their', 'there', 'they', 'been', 'being', 'also', 'more', 'some', 'such',
  'than', 'then', 'them', 'only', 'just', 'like', 'note', 'notes', 'using', 'used',
]);

function tokenizeKeywords(text: string): string[] {
  const cleaned = stripFencedCodeBlocks(parseFrontmatter(text).body).toLowerCase();
  const matches = cleaned.match(/[a-z][a-z0-9_-]{2,}|[\u4e00-\u9fff]{2,}/g) ?? [];
  return matches.filter((tok) => !STOPWORDS.has(tok));
}

function normalizeLinkKey(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/\.md$/i, '')
    .toLowerCase();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a deterministic Semantic Index JSON payload for local search, embeddings pipelines,
 * and batch auto-link suggestions.
 */
export function buildSemanticIndex(records: VaultNoteRecord[]): SemanticVaultIndex {
  const docFreq = new Map<string, number>();
  const noteTokens = new Map<string, Map<string, number>>();
  const backlinkMap = new Map<string, Set<string>>();

  const parsedMeta = records.map((rec) => {
    const normPath = rec.path.replace(/\\/g, '/');
    const basename = path.posix.basename(normPath, '.md');
    const fm = parseFrontmatter(rec.content);
    const aliases = Array.isArray(fm.data.aliases)
      ? fm.data.aliases.map(String)
      : typeof fm.data.aliases === 'string'
        ? [fm.data.aliases]
        : [];
    const title = deriveNoteTitle(normPath, rec.content);
    const tags = extractTags(rec.content);
    const headings = extractHeadings(rec.content);
    const outgoingLinks = extractLinks(rec.content);
    const tokens = tokenizeKeywords(rec.content);

    const tf = new Map<string, number>();
    for (const tok of tokens) {
      tf.set(tok, (tf.get(tok) || 0) + 1);
    }
    for (const uniqueTok of tf.keys()) {
      docFreq.set(uniqueTok, (docFreq.get(uniqueTok) || 0) + 1);
    }
    noteTokens.set(normPath, tf);
    backlinkMap.set(normPath, new Set());

    return {
      path: normPath,
      basename,
      title,
      aliases,
      tags,
      headings,
      outgoingLinks,
      wordCount: tokens.length,
      content: rec.content,
    };
  });

  // Lookup table from basename or path-without-ext -> canonical note path
  const targetLookup = new Map<string, string>();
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

  const entries: SemanticNoteEntry[] = parsedMeta.map((note) => {
    totalWords += note.wordCount;
    const tf = noteTokens.get(note.path) ?? new Map<string, number>();
    const scoredKeywords = Array.from(tf.entries())
      .map(([word, count]) => {
        const df = docFreq.get(word) || 1;
        const idf = Math.log((totalDocs + 1) / (df + 0.5)) + 1;
        return { word, score: count * idf };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)
      .map((item) => item.word);

    const alreadyLinked = new Set(note.outgoingLinks.map(normalizeLinkKey));
    const plainBody = stripFencedCodeBlocks(parseFrontmatter(note.content).body).toLowerCase();
    const suggestedLinks: string[] = [];

    for (const other of parsedMeta) {
      if (other.path === note.path) continue;
      if (
        alreadyLinked.has(normalizeLinkKey(other.basename)) ||
        alreadyLinked.has(normalizeLinkKey(other.path))
      ) {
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
      suggestedLinks: suggestedLinks.slice(0, 12),
    };
  });

  return {
    schemaVersion: '1.0.0',
    generator: 'obsidian-vaultbridge-ai',
    generatedAt: new Date().toISOString(),
    noteCount: entries.length,
    totalWords,
    notes: entries,
  };
}

/**
 * Safely auto-link unlinked mentions of known vault note names/aliases in a note body.
 * Never mutates YAML frontmatter, fenced code blocks, inline code, headings, URLs, or existing links.
 */
export function applyAutoLinks(
  markdown: string,
  candidates: AutoLinkTarget[],
  selfPath?: string,
): { content: string; linksAdded: number; appliedTargets: string[] } {
  const parsed = parseFrontmatter(markdown);
  const fmPrefix = parsed.hasFrontmatter ? `---\n${parsed.rawFrontmatter}\n---\n` : '';
  const body = parsed.body;

  // Build candidate terms sorted longest-first to avoid partial shadowing
  const terms: Array<{ term: string; targetBasename: string }> = [];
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

  const lines = body.split('\n');
  let inFence = false;
  let linksAdded = 0;
  const appliedSet = new Set<string>();
  const alreadyLinked = new Set(extractLinks(markdown).map(normalizeLinkKey));

  const processedLines = lines.map((line) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;
    if (/^\s*#{1,6}\s/.test(line)) return line;

    // Mask protected inline spans (wikilinks, markdown links, inline code, URLs)
    const tokens: string[] = [];
    let masked = line.replace(
      /(!?\[\[[^\]]+\]\]|\[[^\]]+\]\([^)]+\)|`[^`]+`|https?:\/\/\S+)/g,
      (match) => {
        const idx = tokens.push(match) - 1;
        return `\u0000VBTOK_${idx}\u0000`;
      },
    );

    for (const { term, targetBasename } of terms) {
      const targetKey = normalizeLinkKey(targetBasename);
      if (alreadyLinked.has(targetKey)) continue;

      const isAsciiWord = /^[A-Za-z0-9_-]+$/.test(term);
      const pattern = isAsciiWord
        ? new RegExp(`(?<![A-Za-z0-9_-])(${escapeRegExp(term)})(?![A-Za-z0-9_-])`, 'i')
        : new RegExp(`(${escapeRegExp(term)})`, 'i');

      const match = pattern.exec(masked);
      if (!match) continue;

      const matchedText = match[1];
      const replacement =
        matchedText.toLowerCase() === targetBasename.toLowerCase()
          ? `[[${targetBasename}]]`
          : `[[${targetBasename}|${matchedText}]]`;

      const idx = tokens.push(replacement) - 1;
      masked =
        masked.slice(0, match.index) +
        `\uE000VBTOK_${idx}\uE000` +
        masked.slice(match.index + matchedText.length);

      alreadyLinked.add(targetKey);
      appliedSet.add(targetBasename);
      linksAdded++;
    }

    return masked.replace(/\uE000VBTOK_(\d+)\uE000/g, (_, idxStr) => tokens[Number(idxStr)] ?? '');
  });

  return {
    content: fmPrefix + processedLines.join('\n'),
    linksAdded,
    appliedTargets: Array.from(appliedSet),
  };
}
