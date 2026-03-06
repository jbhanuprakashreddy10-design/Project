// ── Load .env file (no dotenv package needed) ─────────────────────────────
const fs_env  = require('fs');
const env_path = require('path').join(__dirname, '.env');
if (fs_env.existsSync(env_path)) {
  fs_env.readFileSync(env_path, 'utf8').split('\n').forEach(line => {
    line = line.trim();
    if (!line || line.startsWith('#')) return;
    const eq  = line.indexOf('=');
    if (eq === -1) return;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  });
  console.log('[INFO] Loaded .env file');
}

/**
 * BrandForge AI — Backend Server (Google AI Studio / Gemini Edition)
 *
 * Uses the Google AI Studio (Gemini) API for all AI calls.
 * Default model: gemini-1.5-flash
 *
 * Endpoints:
 *   POST /api/generate          single-shot (all individual modules + tagline)
 *   POST /api/pipeline/stream   SSE stream for Full Pipeline (10 steps)
 *   POST /api/chat              multi-turn AI Assistant chat
 *   GET  /health                health check
 *
 * Usage:
 *   GOOGLE_API_KEY=AIza... node server.js
 */

const http  = require('http');
const https = require('https');
const url   = require('url');
const fs    = require('fs');
const path  = require('path');

// ── Config ───────────────────────────────────────────────────────────────────
const PORT           = process.env.PORT           || 3001;
const API_KEY        = process.env.GOOGLE_API_KEY  || '';
const MODEL          = process.env.GEMINI_MODEL    || 'gemini-1.5-flash';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN  || '*';

const SYSTEM_PROMPT =
  'You are BrandForge AI — an expert branding strategist with deep knowledge of brand ' +
  'identity, naming, visual design, copywriting, and market positioning. Be specific, ' +
  'creative, and actionable. Use clear section headers in your responses.';

if (!API_KEY) {
  console.warn('[WARN] GOOGLE_API_KEY is not set. All AI calls will fail.');
}

// ── Google AI Studio (Gemini) API call helper ─────────────────────────────────
/**
 * callGemini(messagesOrPrompt, options)
 *   messagesOrPrompt — plain string prompt OR array of {role, content} objects
 *   options.system   — override system prompt
 *   options.max_tokens
 *   options.model
 * Returns the response text as a string.
 */
function callGemini(messagesOrPrompt, options = {}) {
  return new Promise((resolve, reject) => {
    const system  = options.system    || SYSTEM_PROMPT;
    const maxToks = options.max_tokens || 1500;
    const model   = options.model     || MODEL;

    let contents;

    if (typeof messagesOrPrompt === 'string') {
      // Plain prompt — combine system + user into a single user turn
      // (Gemini flash doesn't use a system role; prepend it to the user message)
      contents = [
        {
          role: 'user',
          parts: [{ text: system + '\n\n' + messagesOrPrompt }]
        }
      ];
    } else {
      // Full messages array (multi-turn chat)
      // Map OpenAI-style {role, content} → Gemini {role, parts:[{text}]}
      // Prepend system prompt to first user message
      let injected = false;
      contents = messagesOrPrompt
        .filter(m => m.role !== 'system')
        .map(m => {
          let text = m.content;
          const geminiRole = m.role === 'assistant' ? 'model' : 'user';
          if (!injected && geminiRole === 'user') {
            text = system + '\n\n' + text;
            injected = true;
          }
          return { role: geminiRole, parts: [{ text }] };
        });

      if (!injected) {
        // No user turn found — add system as first user turn
        contents.unshift({ role: 'user', parts: [{ text: system }] });
      }
    }

    const body = JSON.stringify({
      contents,
      generationConfig: {
        maxOutputTokens: maxToks,
        temperature: 0.8,
      }
    });

    const apiPath = `/v1beta/models/${model}:generateContent?key=${API_KEY}`;

    const req = https.request(
      {
        hostname: 'generativelanguage.googleapis.com',
        path:     apiPath,
        method:   'POST',
        headers: {
          'Content-Type':   'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', chunk => { raw += chunk; });
        res.on('end', () => {
          try {
            const data = JSON.parse(raw);
            if (data.error) {
              return reject(new Error(data.error.message || 'Google AI API error'));
            }
            const text =
              data.candidates?.[0]?.content?.parts?.[0]?.text || '';
            if (!text) {
              // Surface finish reason if available
              const reason = data.candidates?.[0]?.finishReason;
              return reject(new Error(`Empty response from Gemini. Finish reason: ${reason || 'unknown'}`));
            }
            resolve(text);
          } catch (e) {
            reject(new Error('Failed to parse Gemini response: ' + e.message + ' | Raw: ' + raw.slice(0, 300)));
          }
        });
      }
    );

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── Pipeline prompt builders ──────────────────────────────────────────────────
function buildPipelinePrompts(desc, industry, audience) {
  return [
    {
      id:   'm1',
      name: 'Brand Profile',
      prompt: `Create a comprehensive Brand Profile for this brand idea:
"${desc}"
Industry: ${industry} | Audience: ${audience}

Output these sections with clear headers:
1. BRAND IDENTITY OVERVIEW — Core essence and positioning
2. TARGET AUDIENCE PROFILE — Demographics, psychographics, pain points
3. BRAND PERSONALITY — 5 defining adjectives with brief explanations
4. TONE OF VOICE GUIDELINES — How the brand speaks and what it avoids
5. STRATEGIC POSITIONING — Market whitespace and differentiation angle

Be specific and creative. Max 400 words.`,
    },
    {
      id:   'm2',
      name: 'Brand Names',
      prompt: `Based on this brand: "${desc}" (${industry}, audience: ${audience})

Generate 8 creative brand names. For each provide:
• Name — pronunciation guide — domain availability likelihood (High / Med / Low)
• One-line rationale (what makes this name work)
• One tagline example

Format as a numbered list. Make names memorable, distinctive, and URL-friendly.`,
    },
    {
      id:   'm3',
      name: 'Logo Concepts',
      prompt: `For brand: "${desc}" (${industry})

Generate 3 distinct logo concepts. For each:
CONCEPT NAME: [name]
VISUAL RATIONALE: [2 sentences]
STABLE DIFFUSION PROMPT: [detailed, ready-to-paste prompt]
COLOUR PALETTE: [3 HEX codes with colour names]
TYPOGRAPHY: [font recommendation + why it fits]

Make each concept feel completely different in style and mood.`,
    },
    {
      id:   'm4',
      name: 'Brand Protection',
      prompt: `Brand protection risk analysis for: "${desc}" (${industry})

Analyse these dimensions:
1. NAME SIMILARITY RISK — Risk score 0–100, phonetic/visual conflicts to watch
2. DOMAIN STRATEGY — Top 5 domain recommendations (.com variants + alternatives)
3. TRADEMARK RISK — Risk by region (US / EU / Global), key trademark classes
4. LOGO RISK — Visual similarity risks based on the described aesthetic
5. PROTECTIVE ACTIONS — Top 5 recommended legal/strategic steps ranked by priority

Use clear section headers and include risk scores.`,
    },
    {
      id:   'm5',
      name: 'Content Package',
      prompt: `Create a complete content package for: "${desc}" (${industry}, audience: ${audience})

Deliver all of the following:
TAGLINES: 5 options (short, punchy, memorable)
WEBSITE HERO: Headline + subheadline + CTA button text
INSTAGRAM CAPTIONS: 3 distinct captions with hashtag sets
LINKEDIN POST: Professional launch announcement (150 words)
EMAIL SUBJECT LINES: 5 options for a launch campaign
ABOUT US COPY: 60-word brand story paragraph

Make every piece feel on-brand, compelling and ready to publish.`,
    },
    {
      id:   'm6',
      name: 'Sentiment Analysis',
      prompt: `Simulate a brand perception & sentiment forecast for: "${desc}" (${industry}, audience: ${audience})

As if analysing real early-stage market research, provide:
1. AUDIENCE RECEPTION FORECAST — % Positive / Neutral / Negative with reasoning
2. EMOTIONAL TRIGGERS — Top 5 positive emotional associations
3. POTENTIAL OBJECTIONS — Top 3 concerns the target audience may raise
4. BRAND PERCEPTION MAP — 4 perception dimensions scored 1–10
5. MESSAGING RECOMMENDATIONS — 3 specific content strategies based on the forecast
6. RISK FACTORS — Tone or positioning elements that could alienate the audience

Be analytically rigorous and specific.`,
    },
    {
      id:   'm7',
      name: 'Ad Creatives',
      prompt: `Ad creative package for: "${desc}" (${industry}, audience: ${audience})

Create platform-native campaigns:
META/INSTAGRAM AD: Headline (<=40 chars) + Primary text (<=125 chars) + CTA
GOOGLE SEARCH AD: 3 headlines (<=30 chars each) + 2 descriptions (<=90 chars each)
LINKEDIN AD: Headline + Introductory text (100 words) + CTA
TIKTOK CONCEPT: Hook (first 3 seconds) + Script outline for a 15-second video
BANNER BRIEF: Visual concept description for a 1200x628 banner
VIDEO SCRIPT: 30-second brand video with scene-by-scene descriptions

All copy must be conversion-focused and platform-native.`,
    },
    {
      id:   'm8',
      name: 'Brand Strategy',
      prompt: `Develop a comprehensive brand strategy for: "${desc}" (${industry}, audience: ${audience})

Cover all of the following:
1. POSITIONING STATEMENT — "For [audience] who [need], [brand] is [category] that [benefit], unlike [competitor] we [differentiator]"
2. COMPETITIVE LANDSCAPE — 3 likely competitors and how to differentiate against each
3. BRAND ARCHITECTURE — Recommended structure and future extension strategy
4. GROWTH NARRATIVE — 3-phase brand evolution: Launch > Growth > Authority
5. PARTNERSHIP OPPORTUNITIES — 5 non-obvious collaboration targets with reasoning
6. BRAND RISKS — 3 strategic risks and specific mitigation approaches

Be bold, specific, and commercially grounded.`,
    },
    {
      id:   'm9',
      name: 'Brand Guidelines',
      prompt: `Create a concise Brand Guidelines document for: "${desc}" (${industry})

Include all of the following sections:
LOGO USAGE: 5 Dos and 5 Donts
COLOUR SYSTEM: Primary palette (3 colours with HEX codes) + usage rules
TYPOGRAPHY SYSTEM: Display font + body font + usage hierarchy
PHOTOGRAPHY STYLE: 5 visual direction principles
VOICE & TONE RULES: 5 rules with do/dont example pairs
SOCIAL MEDIA STANDARDS: Profile setup, posting cadence, content mix ratios
OFF-BRAND EXAMPLES: 3 things the brand must never do or say

Format as a scannable, practical reference document.`,
    },
    {
      id:   'mtagline',
      name: 'Tagline Generator',
      prompt: `Generate a comprehensive tagline collection for: "${desc}" (${industry}, audience: ${audience})

Create exactly 15 taglines organised by style category:

PUNCHY & SHORT (3): Under 5 words, maximum immediate impact
EMOTIONAL (3): Heartfelt, builds deep audience connection
WITTY & CLEVER (3): Smart wordplay or unexpected twist
BOLD & DECLARATIVE (3): Confident, category-defining statements
ACTION-ORIENTED (3): Compels the audience to act or change

For each tagline write:
- The tagline itself on its own line
- One sentence explaining why it works for this brand

End with a TOP 3 RECOMMENDATIONS section naming the best picks and the strategic reasoning behind each choice.`,
    },
  ];
}

// ── Tagline module prompt builder ─────────────────────────────────────────────
function buildTaglinePrompt({ name, desc, audience, tone, styles, usp }) {
  return `Generate a comprehensive tagline collection for the brand "${name}".

Brand Description: ${desc}
Target Audience: ${audience}
Brand Tone: ${tone}
Tagline Styles Requested: ${styles}
Key USP / Differentiator: ${usp}

Create 15 taglines organised by style category:

PUNCHY & SHORT (3): Under 5 words, maximum immediate impact
EMOTIONAL (3): Heartfelt, builds deep audience connection
WITTY & CLEVER (3): Smart wordplay or unexpected twist
BOLD & DECLARATIVE (3): Confident, category-defining statements
ACTION-ORIENTED (3): Compels the audience to act or change

For each tagline provide:
- The tagline itself
- One sentence on why it works for this specific brand

End with a TOP 3 RECOMMENDATIONS section with the best picks and strategic reasoning for each.`;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function setCORSHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin',  ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

function sendJSON(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type':   'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

// ── Route handlers ────────────────────────────────────────────────────────────

async function handleGenerate(req, res) {
  let body;
  try { body = await readBody(req); }
  catch (e) { return sendJSON(res, 400, { error: e.message }); }

  if (!API_KEY) return sendJSON(res, 500, { error: 'GOOGLE_API_KEY not configured on server.' });

  try {
    let prompt = body.prompt;

    if (body.module === 'mtagline' && !prompt) {
      prompt = buildTaglinePrompt({
        name:     body.name     || 'Unnamed Brand',
        desc:     body.desc     || 'Not specified',
        audience: body.audience || 'Not specified',
        tone:     body.tone     || 'Inspiring & Visionary',
        styles:   body.styles   || 'Punchy & Short, Emotional, Witty & Clever, Bold & Declarative, Action-Oriented',
        usp:      body.usp      || 'Not specified',
      });
    }

    if (!prompt) return sendJSON(res, 400, { error: 'Missing required field: prompt' });

    const text = await callGemini(prompt, {
      system:     body.system     || SYSTEM_PROMPT,
      max_tokens: body.max_tokens || 1500,
    });

    sendJSON(res, 200, { result: text, module: body.module || 'unknown' });
  } catch (e) {
    console.error('[/api/generate]', e.message);
    sendJSON(res, 502, { error: e.message });
  }
}

async function handlePipelineStream(req, res) {
  let body;
  try { body = await readBody(req); }
  catch (e) { res.writeHead(400); res.end('Invalid JSON'); return; }

  if (!API_KEY) { res.writeHead(500); res.end('GOOGLE_API_KEY not configured on server.'); return; }

  const { desc, industry = 'Not specified', audience = 'Not specified' } = body;
  if (!desc) { res.writeHead(400); res.end('Missing field: desc'); return; }

  res.writeHead(200, {
    'Content-Type':      'text/event-stream',
    'Cache-Control':     'no-cache',
    'Connection':        'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);
  const modules = buildPipelinePrompts(desc, industry, audience);
  send({ type: 'start', total: modules.length });

  for (let i = 0; i < modules.length; i++) {
    const mod = modules[i];
    send({ type: 'step', id: mod.id, name: mod.name, index: i });
    try {
      const text = await callGemini(mod.prompt, { max_tokens: 1500 });
      send({ type: 'result', id: mod.id, text });
    } catch (e) {
      console.error(`[pipeline] ${mod.id} failed:`, e.message);
      send({ type: 'error', id: mod.id, message: e.message });
    }
  }

  send({ type: 'done' });
  res.end();
}

async function handleChat(req, res) {
  let body;
  try { body = await readBody(req); }
  catch (e) { return sendJSON(res, 400, { error: e.message }); }

  if (!API_KEY) return sendJSON(res, 500, { error: 'GOOGLE_API_KEY not configured on server.' });
  if (!body.messages || !Array.isArray(body.messages)) {
    return sendJSON(res, 400, { error: 'Missing required field: messages (array)' });
  }

  try {
    const text = await callGemini(body.messages, {
      system: 'You are BrandForge AI — an expert branding consultant with deep knowledge of brand strategy, visual identity, tone of voice, and market positioning. Give specific, creative, actionable advice. Be concise but thorough.',
      max_tokens: 1000,
    });
    sendJSON(res, 200, { result: text });
  } catch (e) {
    console.error('[/api/chat]', e.message);
    sendJSON(res, 502, { error: e.message });
  }
}

function serveStatic(req, res) {
  const safePath = path.join(__dirname, path.normalize(req.url === '/' ? '/index.html' : req.url));
  if (!safePath.startsWith(__dirname)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(safePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const mime = {
      '.html': 'text/html',
      '.js':   'text/javascript',
      '.css':  'text/css',
      '.json': 'application/json',
    };
    const ct = mime[path.extname(safePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': ct });
    res.end(data);
  });
}

// ── Server ────────────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  const pathname = url.parse(req.url).pathname;
  setCORSHeaders(res);

  if (req.method === 'OPTIONS')                                     { res.writeHead(204); res.end(); return; }
  if (req.method === 'GET'  && pathname === '/health')              return sendJSON(res, 200, { status: 'ok', model: MODEL, apiKeySet: !!API_KEY });
  if (req.method === 'POST' && pathname === '/api/chat')            return handleChat(req, res);
  if (req.method === 'POST' && pathname === '/api/generate')        return handleGenerate(req, res);
  if (req.method === 'POST' && pathname === '/api/pipeline/stream') return handlePipelineStream(req, res);
  if (req.method === 'GET')                                         return serveStatic(req, res);

  res.writeHead(404); res.end('Not found');
});

server.listen(PORT, () => {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`\n╔══════════════════════════════════════════════╗`);
  console.log(`║  BrandForge AI — Backend (Google Gemini)     ║`);
  console.log(`║  http://localhost:${PORT}                        ║`);
  console.log(`╠══════════════════════════════════════════════╣`);
  console.log(`║  Model : ${pad(MODEL, 36)}║`);
  console.log(`╠══════════════════════════════════════════════╣`);
  console.log(`║  POST  /api/generate         Single module   ║`);
  console.log(`║  POST  /api/pipeline/stream  Full pipeline   ║`);
  console.log(`║  POST  /api/chat             AI assistant    ║`);
  console.log(`║  GET   /health               Health check    ║`);
  console.log(`╚══════════════════════════════════════════════╝`);
  if (!API_KEY) {
    console.log(`\n  ⚠  GOOGLE_API_KEY not set — add it to your .env file\n`);
  } else {
    console.log(`\n  ✓  Google AI Studio key loaded (${API_KEY.slice(0, 8)}...)\n`);
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`\n  ✗  Port ${PORT} is in use. Set PORT=<other> in .env\n`);
  else console.error('Server error:', e);
});
