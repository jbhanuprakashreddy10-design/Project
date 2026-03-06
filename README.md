# BrandForge AI

> Generative Branding Automation Platform — 10 AI modules, one pipeline, zero npm dependencies.

---

## File Structure

```
brandforge/
│
├── server.js                 ← Node.js backend (zero dependencies, pure stdlib)
├── package.json              ← Project metadata + npm scripts
├── .env.example              ← Copy to .env and add your API key
├── .env                      ← YOUR secrets (git-ignored, you create this)
├── .gitignore
│
└── public/                   ← All frontend files served as static assets
    ├── index.html            ← Main HTML — structure & markup only
    ├── css/
    │   └── styles.css        ← All styles (variables, layout, components, animations)
    └── js/
        └── app.js            ← All frontend logic (modules, pipeline, chat, UI)
```

---

## Prerequisites

| Tool | Version | Check |
|------|---------|-------|
| Node.js | 18 or higher | `node --version` |
| A Google AI Studio API key | — | [aistudio.google.com](https://aistudio.google.com/app/apikey) |

> **No npm install needed.** The backend uses only Node.js built-in modules (`http`, `https`, `fs`, `path`, `url`).

---

## Setup & Run — Step by Step

### Step 1 — Get the project open in VS Code

Open VS Code, then open the `brandforge/` folder:
```
File → Open Folder → select the brandforge folder → Open
```

You should see this in the VS Code Explorer panel:
```
brandforge/
  server.js
  package.json
  .env.example
  .gitignore
  public/
    index.html
    css/styles.css
    js/app.js
```

---

### Step 2 — Create your `.env` file

Open the VS Code terminal (`Ctrl + `` ` `` `  on Windows/Linux, `Cmd + `` ` `` ` on Mac) and run:

```bash
cp .env.example .env
```

Then open `.env` in VS Code and replace the placeholder with your real key:

```env
GOOGLE_API_KEY=AIzaSy...your-actual-key-here
PORT=3001
```

> Get your free API key at [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) → Create API Key.

---

### Step 3 — Start the server

In the VS Code terminal:

```bash
node server.js
```

You should see:

```
[INFO] Loaded .env file

╔══════════════════════════════════════════════╗
║  BrandForge AI — Backend (Google Gemini)     ║
║  http://localhost:3001                       ║
╠══════════════════════════════════════════════╣
║  POST /api/generate          Single module   ║
║  POST /api/pipeline/stream   Full pipeline   ║
║  POST /api/chat              AI assistant    ║
║  GET  /health                Health check    ║
╚══════════════════════════════════════════════╝

  ✓  Google AI Studio key loaded (AIzaSy...)
```

---

### Step 4 — Open the app

Open your browser and go to:

```
http://localhost:3001
```

BrandForge AI is now running. All 10 modules and the Full Pipeline are live.

---

## All Commands

| Command | What it does |
|---------|-------------|
| `node server.js` | Start the server (production mode) |
| `npm start` | Same as above (uses package.json script) |
| `npm run dev` | Start with auto-restart on file changes (Node 18+) |

---

## How it Works

```
Browser (index.html + app.js)
        │
        │  HTTP requests
        ▼
  server.js  :3001
        │
        │  HTTPS requests (with API key)
        ▼
  generativelanguage.googleapis.com  (Gemini)
```

**The browser never touches the Google AI API directly.** All requests go through `server.js`, which holds your API key securely in the server environment.

### API Routes

| Method | Route | Used by |
|--------|-------|---------|
| `GET` | `/` | Serves `public/index.html` |
| `GET` | `/css/styles.css` | Serves stylesheet |
| `GET` | `/js/app.js` | Serves frontend JS |
| `GET` | `/health` | Health check |
| `POST` | `/api/generate` | All individual modules (m1–m9, tagline) |
| `POST` | `/api/pipeline/stream` | Full Pipeline (SSE stream, step-by-step) |
| `POST` | `/api/chat` | AI Assistant chat (module 8) |

---

## The 10 Modules

| # | Module | What it generates |
|---|--------|-------------------|
| 01 | User Input | Brand profile, audience, tone & positioning |
| 02 | Brand Names | 8 name candidates with rationale & taglines |
| 03 | Logo Concepts | 3 concepts with Stable Diffusion prompts & palettes |
| 04 | Brand Protection | Trademark risk, domain strategy, protective actions |
| 05 | Content Automation | Taglines, hero copy, social captions, email subjects |
| 06 | Sentiment Analysis | Audience perception forecast & messaging recommendations |
| 07 | Ad Creatives | Meta, Google, LinkedIn, TikTok & video ad copy |
| 08 | AI Assistant | Conversational branding strategist (multi-turn chat) |
| 09 | Brand Guidelines | Logo rules, colour system, typography, voice & tone |
| 10 | Taglines | 15 taglines across 5 styles with top-3 recommendations |
| ⚡ | Full Pipeline | All 10 modules from one description, streamed live |

---

## Troubleshooting

**Port already in use**
```bash
PORT=3002 node server.js
```
Then open `http://localhost:3002`

**API key not working**
- Make sure `.env` exists (not just `.env.example`)
- Check the key starts with `AIza`
- Verify it is active at [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
- Ensure the **Generative Language API** is enabled in your Google Cloud project

**Page not loading**
- Check the terminal — the server must be running
- Make sure you're opening `http://localhost:3001` not opening `index.html` directly as a file

**Full Pipeline is slow**
- This is expected — it runs 10 sequential AI calls
- Each step appears as it completes (watch the gold spinners turn green)
- Total runtime is typically 30–90 seconds with Gemini Flash

---

## Changing the Model

Edit `.env`:
```env
GEMINI_MODEL=gemini-1.5-pro
```
Available models:
- `gemini-1.5-flash` — fastest, free tier friendly (default)
- `gemini-1.5-pro` — more capable, larger context
- `gemini-2.0-flash` — latest generation

---

## Changing the Port

Edit `.env`:
```env
PORT=8080
```
Then open `http://localhost:8080`

---

## Project Notes

- **Zero npm dependencies** — nothing to install, no `node_modules`
- **Node 18+ required** — uses `--watch` flag for dev mode
- **API key security** — key lives in `.env` on the server, never in the browser
- **SSE streaming** — the Full Pipeline uses Server-Sent Events so results appear one by one as they complete
