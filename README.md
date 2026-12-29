# Dream — AI Job Discovery Platform

An intelligent **generic** job and PhD discovery platform built with **Next.js 16**, **zero-config local JSON storage** (or optional Firebase Firestore), **Ollama (local AI)**, and **Tailwind CSS v4**. Upload your CV (PDF/TXT/MD), automatically discover matching **jobs**, **Industrial PhDs**, and **University/College PhDs** globally, generate tailored application materials (Resumes, Cover Letters, SOPs, Research Proposals, PI Cold Emails), and track your pipelines.

---

## Tech Stack

| Layer       | Technology                                                |
| ----------- | --------------------------------------------------------- |
| Framework   | Next.js 16 (App Router, React 19)                         |
| Language    | TypeScript                                                |
| Styling     | Tailwind CSS v4                                           |
| Database    | Zero-config local JSON (`data/db.json`) · optional Firebase Firestore / Google Sheets |
| AI          | Ollama (local, free — default model: `mistral`)           |
| Job Sources | LinkedIn, Greenhouse/Lever, Remotive, Arbeitnow, Adzuna   |
| PhD Sources | EURAXESS, jobs.ac.uk, AcademicPositions, FindAPhD, LinkedIn, Arbeitnow, Remotive |
| CV Parsing  | `unpdf` (PDF/TXT/MD) + Ollama AI extraction               |
| PDF/LaTeX   | jsPDF + remote LaTeX compilation (`latex.ytotech.com`)    |
| Deployment  | Vercel · Docker Compose                                   |

---

## Prerequisites (macOS, Windows, or Linux)

- **Node.js** ≥ 20 — [Download](https://nodejs.org/) (ships with `npm` ≥ 10)
- **Git** — [Download](https://git-scm.com/)
- **Ollama** *(optional for browsing jobs, required for AI features)* — [Download](https://ollama.com/)
- **Docker Desktop** *(optional, if you want to run everything in containers)* — [Download](https://www.docker.com/)

---

## Quick Setup (Any Laptop — Mac or Windows)

```bash
git clone git@github.com:NamanJaiswal7/dream.git
cd dream
npm run setup
```

`npm run setup` works identically in **macOS Terminal**, **Linux shell**, and **Windows PowerShell / CMD**. It:
1. Checks your Node.js version (≥ 20).
2. Creates `.env.local` from `.env.example` (if missing).
3. Installs dependencies with `npm ci`.
4. Checks whether Firebase, optional APIs, and Ollama are configured/running.

Next:
1. *(Optional for AI CV parsing, scoring, SOPs, proposals & resumes)* Pull the Ollama model:
   ```bash
   ollama pull mistral
   ```
2. Start the app (**no database setup needed!**):
   ```bash
   npm run dev
   ```
3. Open **[http://localhost:3000](http://localhost:3000)**:
   - Upload your CV on **`/profile`** (or fill in manually, including research interests, publications, theses & references).
   - Fetch and track jobs on **`/jobs`**.
   - Discover and track **Industrial PhDs** & **University PhDs** on **`/phd`**.

---

## Environment Variables

### Required

| Variable                | Where to get it                                                                   |
| ----------------------- | --------------------------------------------------------------------------------- |
| `FIREBASE_PROJECT_ID`   | [Firebase Console](https://console.firebase.google.com/) → Project Settings       |
| `FIREBASE_CLIENT_EMAIL` | Firebase Console → Project Settings → Service Accounts                            |
| `FIREBASE_PRIVATE_KEY`  | Service Account JSON → `private_key` (double-quoted with `\n` line breaks)        |

### Optional

| Variable                     | Purpose                                                               |
| ---------------------------- | --------------------------------------------------------------------- |
| `OLLAMA_URL`                 | Ollama server URL (default: `http://localhost:11434`)                 |
| `OLLAMA_MODEL`               | Ollama model name (default: `mistral`)                                |
| `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` | Enable Adzuna EU job aggregator (free key from developer.adzuna.com) |
| `GOOGLE_SHEETS_*`            | Fallback storage if Firestore quota is exceeded                       |
| `NEXT_PUBLIC_FIREBASE_*`     | Client-side Firebase SDK config (only needed if using client SDK)     |
| `CRON_SECRET`                | Bearer token protecting `POST /api/cron/fetch-jobs`                   |
| `DEFAULT_JOB_TITLES`         | Comma-separated default search titles                                 |
| `DEFAULT_LOCATIONS`          | Comma-separated default search locations                              |

> See [`ENV_SETUP.md`](./ENV_SETUP.md) for detailed instructions.

---

## Running with Docker (Mac & Windows)

Docker Compose starts both the Next.js app and Ollama automatically (and works on Apple Silicon, Intel Mac, and Windows Docker Desktop):

```bash
# Optional: create .env.local first with your Firebase credentials
npm run setup

# Build and start all services
docker compose up --build
```

Services started:

| Service       | Port    | Description                                         |
| ------------- | ------- | --------------------------------------------------- |
| `app`         | `3000`  | Next.js application (talks to `http://ollama:11434`) |
| `ollama`      | `11434` | Ollama LLM server                                   |
| `ollama-init` | —       | One-time model pull (`OLLAMA_MODEL`, default `mistral`) |

Stop services with:

```bash
docker compose down
```

---

## Available Scripts

| Command             | Description                                          |
| ------------------- | ---------------------------------------------------- |
| `npm run setup`     | Cross-platform setup (`.env.local`, deps, env check) |
| `npm run check`     | Check Node version, `.env.local`, and Ollama status  |
| `npm run dev`       | Start dev server with hot reload                     |
| `npm run build`     | Create production build                              |
| `npm run start`     | Start production server                              |
| `npm run lint`      | Run ESLint                                           |
| `npm run typecheck` | Run TypeScript type check (`tsc --noEmit`)           |

---

## Project Structure

```
dream/
├── scripts/
│   └── setup.mjs        # Cross-platform setup & health check script
├── src/
│   ├── adapters/        # Job scrapers (LinkedIn, Career Pages, Remotive, Arbeitnow, Adzuna)
│   ├── app/             # Next.js App Router pages & API routes
│   ├── components/      # React UI, job table/filters, resume builder/editor
│   ├── lib/             # Shared utilities, server utils, Firebase, Sheets, visa detector
│   ├── prompts/         # AI prompt templates
│   ├── services/        # AI (Ollama), scraper orchestration, storage, description scraper
│   ├── templates/       # LaTeX resume template
│   └── types/           # TypeScript type definitions
├── public/              # Static assets
├── .env.example         # Clean environment variable template
├── .gitattributes       # Consistent LF/CRLF line endings across Mac & Windows
├── Dockerfile           # Multi-stage production Docker build
├── docker-compose.yml   # Docker Compose (app + Ollama)
└── vercel.json          # Vercel cron job configuration
```

---

## Troubleshooting

| Issue                                | Fix                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `FIREBASE_PRIVATE_KEY` parse error   | Wrap the key in double quotes with `\n` line breaks (normalized automatically)|
| Port 3000 already in use (macOS/Linux)| `lsof -ti:3000 \| xargs kill -9`                                             |
| Port 3000 already in use (Windows)   | `netstat -ano \| findstr :3000` then `taskkill /PID <pid> /F`                 |
| AI features fail / Ollama unreachable| Run `npm run check` to verify Ollama is running and the model is pulled       |
| Docker build fails or app can't reach Ollama | Check logs: `docker compose logs ollama` and `docker compose logs app` |

---

## License

This project is private and not licensed for public distribution.
