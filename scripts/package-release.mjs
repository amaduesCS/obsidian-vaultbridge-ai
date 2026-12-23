import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const manifestPath = path.join(projectRoot, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const version = manifest.version;
const pluginId = manifest.id;

const requiredFiles = ['manifest.json', 'versions.json', 'main.js', 'styles.css'];
for (const file of requiredFiles) {
  const full = path.join(projectRoot, file);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing required Obsidian release artifact: ${file}. Run "npm run build" first.`);
  }
}

const distDir = path.join(projectRoot, 'dist');
const stageRoot = path.join(distDir, '.stage');
const stagePluginDir = path.join(stageRoot, pluginId);
const zipPath = path.join(distDir, `obsidian-vaultbridge-ai-${version}.zip`);

fs.rmSync(stageRoot, { recursive: true, force: true });
fs.mkdirSync(stagePluginDir, { recursive: true });
fs.rmSync(zipPath, { force: true });

const filesToPack = [
  ...requiredFiles,
  ...(fs.existsSync(path.join(projectRoot, 'README.md')) ? ['README.md'] : []),
  ...(fs.existsSync(path.join(projectRoot, 'LICENSE')) ? ['LICENSE'] : []),
];

for (const file of filesToPack) {
  fs.copyFileSync(path.join(projectRoot, file), path.join(stagePluginDir, file));
}

execFileSync('zip', ['-r', '-q', zipPath, pluginId], { cwd: stageRoot });
fs.rmSync(stageRoot, { recursive: true, force: true });

// Verify archive integrity immediately
execFileSync('unzip', ['-t', '-q', zipPath]);

const stat = fs.statSync(zipPath);
console.log(`Packaged ${zipPath} (${stat.size} bytes, ${filesToPack.length} files under ${pluginId}/)`);
