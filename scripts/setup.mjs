#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const envLocalPath = path.join(rootDir, '.env.local');
const envExamplePath = path.join(rootDir, '.env.example');
const checkOnly = process.argv.includes('--check');

function log(symbol, message) {
  console.log(`${symbol} ${message}`);
}

function parseEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  }
  return vars;
}

function isConfigured(value) {
  if (!value) return false;
  const lower = value.toLowerCase();
  return (
    !lower.includes('your-') &&
    !lower.includes('your_key_here') &&
    !lower.includes('change-this') &&
    lower !== '...'
  );
}

async function checkOllama(ollamaUrl, model) {
  const baseUrl = (ollamaUrl || 'http://localhost:11434').replace(/\/+$/, '');
  const targetModel = model || 'mistral';
  const baseModel = targetModel.split(':')[0];

  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      return { reachable: false, hasModel: false, baseUrl, targetModel };
    }
    const data = await res.json();
    const models = Array.isArray(data.models) ? data.models : [];
    const hasModel = models.some((m) => typeof m?.name === 'string' && m.name.includes(baseModel));
    return { reachable: true, hasModel, baseUrl, targetModel };
  } catch {
    return { reachable: false, hasModel: false, baseUrl, targetModel };
  }
}

async function main() {
  console.log('\nDream — Cross-Platform Setup & Environment Check\n');
  log('•', `Platform: ${process.platform} (${process.arch})`);
  log('•', `Node.js:  ${process.version}`);

  const major = Number(process.versions.node.split('.')[0]);
  if (Number.isNaN(major) || major < 20) {
    log('✗', 'Node.js 20 or newer is required. Download from https://nodejs.org/');
    process.exit(1);
  }
  log('✓', 'Node.js version is supported (>= 20)');

  // Step 1: Ensure .env.local exists
  if (!checkOnly) {
    if (!fs.existsSync(envLocalPath)) {
      if (fs.existsSync(envExamplePath)) {
        fs.copyFileSync(envExamplePath, envLocalPath);
        log('✓', 'Created .env.local from .env.example');
      } else {
        log('!', '.env.example not found — skipping .env.local creation');
      }
    } else {
      log('✓', '.env.local already exists (left unchanged)');
    }

    // Step 2: Install dependencies if missing
    const nodeModulesPath = path.join(rootDir, 'node_modules');
    if (!fs.existsSync(nodeModulesPath)) {
      log('•', 'Installing dependencies with npm...');
      const hasLock = fs.existsSync(path.join(rootDir, 'package-lock.json'));
      const args = hasLock ? ['ci'] : ['install'];
      const result = process.platform === 'win32'
        ? spawnSync(`npm ${args.join(' ')}`, { cwd: rootDir, stdio: 'inherit', shell: true })
        : spawnSync('npm', args, { cwd: rootDir, stdio: 'inherit' });
      if (result.status !== 0) {
        log('✗', `Dependency installation failed (exit code ${result.status ?? 'unknown'})`);
        process.exit(result.status || 1);
      }
      log('✓', 'Dependencies installed');
    } else {
      log('✓', 'node_modules already present');
    }
  }

  // Step 3: Validate .env.local values
  console.log('\nEnvironment Checklist:');
  const env = { ...parseEnvFile(envLocalPath), ...process.env };

  const firebaseOk =
    isConfigured(env.FIREBASE_PROJECT_ID) &&
    isConfigured(env.FIREBASE_CLIENT_EMAIL) &&
    isConfigured(env.FIREBASE_PRIVATE_KEY);
  log(
    '✓',
    firebaseOk
      ? 'Storage: Firebase Firestore configured'
      : 'Storage: Local JSON (./data/db.json) — zero-config ready! (Firebase is optional)'
  );

  const sheetsOk =
    isConfigured(env.GOOGLE_SHEETS_CLIENT_EMAIL) &&
    isConfigured(env.GOOGLE_SHEETS_PRIVATE_KEY) &&
    isConfigured(env.GOOGLE_SHEETS_SPREADSHEET_ID);
  log(
    sheetsOk ? '✓' : '•',
    sheetsOk
      ? 'Google Sheets fallback configured (optional)'
      : 'Google Sheets fallback not set (optional)'
  );

  const adzunaOk = isConfigured(env.ADZUNA_APP_ID) && isConfigured(env.ADZUNA_APP_KEY);
  log(
    adzunaOk ? '✓' : '•',
    adzunaOk
      ? 'Adzuna API configured (optional)'
      : 'Adzuna API not set (optional — LinkedIn, Career Pages, Remotive & Arbeitnow work without keys)'
  );

  // Step 4: Check Ollama reachability
  const ollama = await checkOllama(env.OLLAMA_URL, env.OLLAMA_MODEL);
  if (ollama.reachable && ollama.hasModel) {
    log('✓', `Ollama running at ${ollama.baseUrl} with model "${ollama.targetModel}"`);
  } else if (ollama.reachable && !ollama.hasModel) {
    log(
      '!',
      `Ollama is running at ${ollama.baseUrl}, but model "${ollama.targetModel}" is missing. Run: ollama pull ${ollama.targetModel}`
    );
  } else {
    log(
      '!',
      `Ollama not reachable at ${ollama.baseUrl} (optional for browsing jobs, required for AI scoring/resume/cover letter). Install from https://ollama.com/ or use Docker Compose.`
    );
  }

  console.log('\nNext Steps:');
  if (!ollama.reachable) {
    console.log(`  1. (Optional for AI CV parsing, scoring & PhD docs) Start Ollama and run: ollama pull ${ollama.targetModel}`);
  }
  console.log('  → Start dev server:   npm run dev');
  console.log('  → Or run via Docker:  docker compose up --build');
  console.log('  → Open in browser:    http://localhost:3000');
  console.log('  → Upload your CV on:  http://localhost:3000/profile');
  console.log('  → Track PhDs on:      http://localhost:3000/phd\n');
}

main().catch((err) => {
  console.error('Setup failed:', err);
  process.exit(1);
});
