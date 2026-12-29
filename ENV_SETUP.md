# Environment Setup Guide

## Quick Start (macOS, Windows & Linux)

Run the cross-platform setup script:

```bash
npm run setup
```

This creates `.env.local` from `.env.example`, installs dependencies if needed, and checks your environment.

Then fill in the required values in `.env.local` and run:

```bash
npm run dev
```

You can re-run `npm run check` at any time to verify your configuration.

---

## Storage (Zero-Config Local JSON by Default)

No database setup is required to run Dream locally! All jobs, PhDs, profiles, notes, settings, and generated documents are automatically saved to `./data/db.json` (gitignored).

### Optional: Firebase Admin SDK (Cloud Firestore)

Only fill these in if you want cloud Firestore instead of local JSON storage:

1. Create a [Firebase project](https://console.firebase.google.com/)
2. Enable **Firestore Database**
3. Go to **Project Settings → Service Accounts**
4. Click **Generate new private key**
5. Copy the values from the downloaded JSON into `.env.local`:
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY` (wrap in double quotes, keeping `\n` line breaks)

> **Windows tip:** Both `\n` escapes and Windows CRLF line endings are normalized automatically, and surrounding quotes are handled cleanly.

---

## AI Configuration (Ollama — Local & Free)

All AI features (job match scoring, resume tailoring, cover letters, and refinement) run via **Ollama** — no paid API key required.

1. Install Ollama from [https://ollama.com/](https://ollama.com/) (macOS, Windows, or Linux).
2. Pull the default model:
   ```bash
   ollama pull mistral
   ```
3. Ensure these values are set in `.env.local` (these are the defaults):
   ```env
   OLLAMA_URL=http://localhost:11434
   OLLAMA_MODEL=mistral
   ```
4. If you prefer Docker, `docker compose up --build` starts Ollama and pulls the model automatically.

---

## Optional Configuration

### Job Portal Adapters

These adapters work **out of the box with no API keys**:
- **LinkedIn** (public Europe-wide guest API)
- **Career Pages** (Greenhouse & Lever)
- **Remotive** (remote tech jobs)
- **Arbeitnow** (European tech jobs with native visa sponsorship flag)

Optional API-backed adapter:
- **Adzuna** — sign up for a free key at [https://developer.adzuna.com/](https://developer.adzuna.com/) and set:
  ```env
  ADZUNA_APP_ID=your-app-id
  ADZUNA_APP_KEY=your-app-key
  ```

### Google Sheets Fallback

Used automatically only if Firestore quota is exceeded:

1. Create a [Google Cloud service account](https://console.cloud.google.com/)
2. Enable the **Google Sheets API**
3. Create a spreadsheet and share it with the service account email
4. Set `GOOGLE_SHEETS_CLIENT_EMAIL`, `GOOGLE_SHEETS_PRIVATE_KEY`, and `GOOGLE_SHEETS_SPREADSHEET_ID` in `.env.local`

### Firebase Client SDK (Optional)

If you add client-side Firebase Auth/Firestore usage, fill in the `NEXT_PUBLIC_FIREBASE_*` keys from **Project Settings → General → Your apps → Web app**.

---

## Security Notes

- Never commit `.env.local` to version control.
- Use platform secrets (Vercel, Docker secrets, etc.) in production.
- Rotate API keys and `CRON_SECRET` periodically.
