// ── PIPELINE CYCLE ──
const pipeSteps = document.querySelectorAll('.p-step');
let currentPipe = 0;
setInterval(() => {
  pipeSteps[currentPipe].classList.remove('active');
  currentPipe = (currentPipe + 1) % pipeSteps.length;
  pipeSteps[currentPipe].classList.add('active');
}, 1400);

// ── PILL TOGGLE ──
function togglePill(el) { el.classList.toggle('selected'); }

// ── MODULE SWITCH ──
function switchModule(id, tabEl) {
  document.querySelectorAll('.module-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.module-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('panel-' + id).classList.add('active');
  tabEl.classList.add('active');
}

// ── SCROLL HELPERS ──
function scrollToDemo() { document.getElementById('demo-section').scrollIntoView({ behavior: 'smooth' }); }
function scrollToSection(id) { document.getElementById(id).scrollIntoView({ behavior: 'smooth' }); }


// ── API CONFIG ──
// Points to the local backend server. Change for production deployment.
const API_BASE = window.BRANDFORGE_API_BASE || 'http://localhost:3001';

// ── AI CALL (via backend) ──
async function callAI(prompt, system) {
  const res = await fetch(`${API_BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, system: system || null })
  });
  if (!res.ok) {
    let msg = `Server error ${res.status}`;
    try { const d = await res.json(); msg = d.error || msg; } catch(_) {}
    throw new Error(msg);
  }
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

// ── LOADING SEQUENCE ──
function showLoading(containerId, steps) {
  const el = document.getElementById(containerId);
  el.innerHTML = `
    <div class="loading-bar visible">
      <div style="font-size:0.65rem; color:var(--muted); letter-spacing:0.1em; text-transform:uppercase;">Processing pipeline...</div>
      <div class="loading-progress"><div class="loading-progress-fill" id="lf-${containerId}"></div></div>
      <div id="ls-${containerId}"></div>
    </div>`;
  setTimeout(() => {
    const fill = document.getElementById('lf-' + containerId);
    if (fill) fill.style.width = '100%';
  }, 50);
  steps.forEach((s, i) => {
    setTimeout(() => {
      const c = document.getElementById('ls-' + containerId);
      if (!c) return;
      const d = document.createElement('div');
      d.className = 'loading-step';
      d.innerHTML = `<div class="loading-step-dot"></div><div class="loading-step-text">${s}</div>`;
      c.appendChild(d);
    }, i * 450);
  });
}

function renderTextOutput(containerId, title, text, module, inputSummary) {
  const el = document.getElementById(containerId);
  el.innerHTML = `
    <div class="result-visible">
      <div class="result-section-label">${title}</div>
      <div class="brand-copy">${text}</div>
      <button class="copy-output-btn" onclick="copyText(this, \`${text.replace(/`/g, '\\`')}\`)">Copy Output</button>
    </div>`;
}

function copyText(btn, text) {
  navigator.clipboard.writeText(text).then(() => {
    btn.textContent = '✓ Copied';
    setTimeout(() => btn.textContent = 'Copy Output', 1500);
  });
}

// ── MODULE RUNNERS ──
async function runModule(id) {
  const steps = {
    m1: ['Parsing brand profile...', 'Analysing tone & audience...', 'Generating brand summary...'],
    m2: ['Parsing concept inputs...', 'Generating name candidates...', 'Scoring uniqueness & domain...'],
    m3: ['Analysing visual direction...', 'Generating logo concepts...', 'Building diffusion prompts...'],
    m4: ['Scanning name conflicts...', 'Analysing trademark risk...', 'Compiling protection report...'],
    m5: ['Mapping brand voice...', 'Generating taglines & copy...', 'Creating social content...'],
    m6: ['Tokenising feedback...', 'Running sentiment classifier...', 'Extracting improvement actions...'],
    m7: ['Mapping campaign strategy...', 'Generating platform ad copy...', 'Building video script...'],
    mtagline: ['Mapping brand essence...', 'Crafting tagline variants...', 'Ranking by memorability...']
  };

  const prompts = {
    m1: () => {
      const industry = document.getElementById('m1-industry').value || 'Not specified';
      const audience = document.getElementById('m1-audience').value || 'Not specified';
      const keywords = document.getElementById('m1-keywords').value || 'Not specified';
      const tones = [...document.querySelectorAll('#panel-m1 .tag-pill.selected')].map(t => t.textContent).join(', ');
      const vision = document.getElementById('m1-vision').value || 'Not provided';
      const competitors = document.getElementById('m1-competitors').value || 'None';
      return { prompt: `Create a structured Brand Profile Summary:\nIndustry: ${industry}\nAudience: ${audience}\nKeywords: ${keywords}\nTones: ${tones}\nVision: ${vision}\nCompetitors: ${competitors}\n\nOutput: Brand Identity Overview, Target Audience Profile, Brand Personality, Tone of Voice Guidelines, and Strategic Positioning. Be specific.`, summary: `Industry: ${industry} · Audience: ${audience}` };
    },
    m2: () => {
      const industry = document.getElementById('m2-industry').value || 'Not specified';
      const vibe = document.getElementById('m2-vibe').value || 'Not specified';
      const keywords = document.getElementById('m2-keywords').value;
      const style = document.getElementById('m2-style').value;
      const count = document.getElementById('m2-count').value;
      const avoid = document.getElementById('m2-avoid').value;
      return { prompt: `Generate ${count} creative brand names.\nIndustry: ${industry}\nBrand vibe: ${vibe}\nKeywords: ${keywords}\nStyle: ${style}\nAvoid: ${avoid}\n\nFor each: name, pronunciation, meaning/rationale, domain availability likelihood (High/Med/Low), and one tagline example. Format as numbered list.`, summary: `${industry} · ${style}` };
    },
    m3: () => {
      const name = document.getElementById('m3-name').value || 'TBD';
      const industry = document.getElementById('m3-industry').value || 'Not specified';
      const style = document.getElementById('m3-style').value;
      const colors = document.getElementById('m3-colors').value;
      const symbols = document.getElementById('m3-symbols').value;
      const avoid = document.getElementById('m3-avoid').value;
      const mood = document.getElementById('m3-mood').value;
      return { prompt: `Generate 3 distinct logo concepts for "${name}" (${industry}).\nStyle: ${style}\nColours: ${colors}\nSymbols: ${symbols}\nAvoid: ${avoid}\nMood: ${mood}\n\nFor each concept: concept name, visual rationale, detailed Stable Diffusion prompt (ready to paste), HEX colour suggestions, and typography recommendation.`, summary: `"${name}" · ${style}` };
    },
    m4: () => {
      const name = document.getElementById('m4-name').value || 'TBD';
      const industry = document.getElementById('m4-industry').value;
      const logo = document.getElementById('m4-logo').value;
      const markets = document.getElementById('m4-markets').value;
      const competitors = document.getElementById('m4-competitors').value;
      return { prompt: `Brand protection risk analysis for "${name}".\nIndustry: ${industry}\nLogo: ${logo}\nMarkets: ${markets}\nCompetitors: ${competitors}\n\nAnalyse: (1) Name similarity & phonetic conflicts — Risk score 0-100, (2) Logo visual similarity — Risk score, (3) Domain availability recommendations, (4) Trademark risk by market, (5) Recommended protective actions. Use clear section headers.`, summary: `"${name}" · ${markets || 'Global'}` };
    },
    m5: () => {
      const name = document.getElementById('m5-name').value || 'TBD';
      const desc = document.getElementById('m5-desc').value;
      const audience = document.getElementById('m5-audience').value;
      const tone = document.getElementById('m5-tone').value;
      const types = [...document.querySelectorAll('#panel-m5 .tag-pill.selected')].map(t => t.textContent).join(', ');
      const usp = document.getElementById('m5-usp').value;
      return { prompt: `Generate brand content for "${name}".\nDescription: ${desc}\nAudience: ${audience}\nTone: ${tone}\nContent types: ${types}\nUSP: ${usp}\n\nCreate distinct, on-brand content for each requested type. For taglines: 5 options. For social posts: 3 variants each. Make it compelling and ready to use.`, summary: `"${name}" · ${tone}` };
    },
    m6: () => {
      const feedback = document.getElementById('m6-feedback').value || 'No feedback provided';
      const context = document.getElementById('m6-context').value;
      const focus = document.getElementById('m6-focus').value || 'all aspects';
      return { prompt: `Sentiment analysis on this customer feedback:\n---\n${feedback}\n---\nContext: ${context}\nFocus: ${focus}\n\nProvide: (1) Overall breakdown — % Positive/Neutral/Negative, (2) Per-review classification with brief explanation, (3) Key themes identified, (4) Top 3 strengths, (5) Top 3 improvement areas, (6) Specific actionable recommendations.`, summary: `${feedback.split('\n').length} reviews · ${context}` };
    },
    m7: () => {
      const name = document.getElementById('m7-name').value || 'TBD';
      const goal = document.getElementById('m7-goal').value;
      const audience = document.getElementById('m7-audience').value;
      const offer = document.getElementById('m7-offer').value;
      const platforms = [...document.querySelectorAll('#panel-m7 .tag-pill.selected')].map(t => t.textContent).join(', ');
      const benefits = document.getElementById('m7-benefits').value;
      return { prompt: `Ad creative package for "${name}".\nGoal: ${goal}\nAudience: ${audience}\nOffer: ${offer}\nPlatforms: ${platforms}\nBenefits: ${benefits}\n\nCreate: (1) Platform-specific ad copy for each platform (headline + body + CTA), (2) Banner design brief, (3) 30-second video script, (4) Thumbnail concept description. Make it conversion-focused and platform-native.`, summary: `"${name}" · ${goal} · ${platforms}` };
    },
    mtagline: () => {
      const name     = document.getElementById('mt-name').value || 'Unnamed Brand';
      const desc     = document.getElementById('mt-desc').value || 'Not specified';
      const audience = document.getElementById('mt-audience').value || 'Not specified';
      const styles   = [...document.querySelectorAll('#panel-mtagline .tag-pill.selected')].map(t => t.textContent).join(', ') || 'Punchy & Short, Emotional, Witty & Clever, Bold & Declarative, Action-Oriented';
      const tone     = document.getElementById('mt-tone').value;
      const usp      = document.getElementById('mt-usp').value || 'Not specified';
      // Uses structured tagline shorthand — no prompt field needed; backend builds the prompt
      return { structured: { module: 'mtagline', name, desc, audience, tone, styles, usp }, summary: `"${name}" · ${tone}` };
    }
  };

  const containerId = 'out-' + id;
  const stepsArr = steps[id] || ['Generating...', 'Processing...', 'Finishing...'];
  showLoading(containerId, stepsArr);

  const timeout = stepsArr.length * 450 + 600;

  setTimeout(async () => {
    try {
      const moduleData = prompts[id]();
      let result;
      if (moduleData.structured) {
        // Tagline module — build prompt from structured fields
        const s = moduleData.structured;
        const res = await fetch(`${API_BASE}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(moduleData.structured)
        });
        if (!res.ok) {
          let msg = `Server error ${res.status}`;
          try { const d = await res.json(); msg = d.error || msg; } catch(_) {}
          throw new Error(msg);
        }
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        result = data.result;
      } else {
        result = await callAI(moduleData.prompt);
      }
      renderTextOutput(containerId, 'AI Output', result, 'Module ' + id.toUpperCase(), moduleData.summary || '');
    } catch (e) {
      document.getElementById(containerId).innerHTML = `<div class="brand-copy" style="border-left-color:var(--rust);">⚠️ Error: ${e.message}</div>`;
    }
  }, timeout);
}

// ── CHAT (Module 8) ──
let chatHistory = [];

async function sendChat() {
  const input = document.getElementById('chat-input');
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';

  appendChatMsg('user', msg);
  chatHistory.push({ role: 'user', content: msg });

  const typingDiv = document.createElement('div');
  typingDiv.className = 'chat-msg ai';
  typingDiv.id = 'typing-msg';
  typingDiv.innerHTML = '<span style="opacity:0.5; font-size:0.85rem;">● ● ●</span>';
  document.getElementById('chat-window').appendChild(typingDiv);
  document.getElementById('chat-window').scrollTop = 9999;

  try {
    const res = await fetch(`${API_BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: chatHistory })
    });
    if (!res.ok) {
      let msg = `Server error ${res.status}`;
      try { const d = await res.json(); msg = d.error || msg; } catch(_) {}
      throw new Error(msg);
    }
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    const reply = data.result;
    chatHistory.push({ role: 'assistant', content: reply });
    const t = document.getElementById('typing-msg');
    if (t) { t.textContent = reply; t.removeAttribute('id'); }
  } catch(e) {
    const t = document.getElementById('typing-msg');
    if (t) { t.textContent = '⚠️ ' + e.message; t.removeAttribute('id'); }
  }
  document.getElementById('chat-window').scrollTop = 9999;
}

function appendChatMsg(role, text) {
  const win = document.getElementById('chat-window');
  const div = document.createElement('div');
  div.className = 'chat-msg ' + role;
  div.textContent = text;
  win.appendChild(div);
  win.scrollTop = 9999;
}

function quickChat(el) {
  document.getElementById('chat-input').value = el.textContent;
  sendChat();
}


// ── FULL PIPELINE ──
async function runFullPipeline() {
  const desc = document.getElementById('pm-description').value.trim();
  if (!desc) { alert('Please enter a brand description first.'); return; }
  const industry = document.getElementById('pm-industry').value || 'Not specified';
  const audience = document.getElementById('pm-audience').value || 'Not specified';

  const btn = document.getElementById('pm-run-btn');
  btn.disabled = true;
  document.getElementById('pm-btn-text').textContent = '⚡ Pipeline Running...';
  document.getElementById('pm-complete-banner').style.display = 'none';

  // Reset all steps
  const steps = ['m1','m2','m3','m4','m5','m6','m7','m8','m9','mtagline'];
  steps.forEach(id => {
    const stepEl = document.getElementById('pm-step-' + id);
    stepEl.dataset.status = 'idle';
    document.getElementById('pm-badge-' + id).textContent = 'Waiting';
    document.getElementById('pm-out-' + id).innerHTML = '<span class="pm-idle-text">' + document.getElementById('pm-out-' + id)?.querySelector('.pm-idle-text')?.textContent || '' + '</span>';
  });

  const pipelineModules = [
    {
      id: 'm1',
      name: 'Brand Profile',
      idleText: 'Will generate brand identity overview, audience profile & tone guidelines.',
      prompt: () => `You are BrandForge AI. Create a comprehensive Brand Profile for this idea:
"${desc}"
Industry: ${industry} | Audience: ${audience}

Output these sections with clear headers:
1. BRAND IDENTITY OVERVIEW — Core essence and positioning
2. TARGET AUDIENCE PROFILE — Demographics, psychographics, pain points
3. BRAND PERSONALITY — 5 adjectives with explanation
4. TONE OF VOICE GUIDELINES — How the brand speaks
5. STRATEGIC POSITIONING — Market whitespace and differentiation

Be specific and creative. Max 400 words.`
    },
    {
      id: 'm2',
      name: 'Brand Names',
      idleText: 'Will generate 10 unique brand name candidates with rationale.',
      prompt: () => `Based on this brand: "${desc}" (${industry}, audience: ${audience})

Generate 8 creative brand names. For each provide:
• Name — pronunciation — domain likelihood (High/Med/Low)
• One-line rationale
• One tagline example

Format as a numbered list. Make names memorable, distinctive, and URL-friendly.`
    },
    {
      id: 'm3',
      name: 'Logo Concepts',
      idleText: 'Will produce 3 logo concepts with Stable Diffusion prompts & colour palettes.',
      prompt: () => `For brand: "${desc}" (${industry})

Generate 3 distinct logo concepts. For each:
CONCEPT NAME: [name]
VISUAL RATIONALE: [2 sentences]
STABLE DIFFUSION PROMPT: [detailed, ready-to-paste prompt]
COLOUR PALETTE: [3 HEX codes with names]
TYPOGRAPHY: [font recommendation + why]

Make each concept feel completely different in style and mood.`
    },
    {
      id: 'm4',
      name: 'Brand Protection',
      idleText: 'Will analyse trademark risk, domain conflicts & name similarity scores.',
      prompt: () => `Brand protection analysis for: "${desc}" (${industry})

Analyse these risk dimensions:
1. NAME SIMILARITY RISK — Score 0-100, common phonetic/visual conflicts to watch
2. DOMAIN STRATEGY — Top 5 domain recommendations (.com variants, alternatives)
3. TRADEMARK RISK — Risk by region (US/EU/Global), key trademark classes
4. LOGO RISK — Visual similarity risks for the described style
5. PROTECTIVE ACTIONS — Top 5 recommended steps ranked by priority

Use clear section headers and risk scores.`
    },
    {
      id: 'm5',
      name: 'Content Package',
      idleText: 'Will create taglines, website hero copy & social media captions.',
      prompt: () => `Create a complete content package for: "${desc}" (${industry}, audience: ${audience})

Deliver:
TAGLINES: 5 options (short, punchy, memorable)
WEBSITE HERO: Headline + subheadline + CTA button text
INSTAGRAM CAPTIONS: 3 distinct post captions with hashtag sets
LINKEDIN POST: Professional launch announcement post
EMAIL SUBJECT LINES: 5 options for a launch email
ABOUT US COPY: 60-word brand story paragraph

Make every piece feel on-brand and compelling.`
    },
    {
      id: 'm6',
      name: 'Sentiment Analysis',
      idleText: 'Will simulate audience sentiment & brand perception analysis.',
      prompt: () => `Simulate a brand perception & sentiment analysis for: "${desc}" (${industry}, audience: ${audience})

As if analysing real early market research, provide:
1. AUDIENCE RECEPTION FORECAST — % Positive/Neutral/Negative with reasoning
2. EMOTIONAL TRIGGERS — Top 5 positive emotional associations
3. POTENTIAL OBJECTIONS — Top 3 concerns target audience may raise
4. BRAND PERCEPTION MAP — 4 perception dimensions scored 1-10
5. MESSAGING RECOMMENDATIONS — 3 specific content strategies based on sentiment
6. RISK FACTORS — Tone or positioning elements that could alienate audience

Be analytically rigorous and specific.`
    },
    {
      id: 'm7',
      name: 'Ad Creatives',
      idleText: 'Will generate platform-native ad copy for Meta, Google & LinkedIn.',
      prompt: () => `Ad creative package for: "${desc}" (${industry}, audience: ${audience})

Create platform-native campaigns:
META/INSTAGRAM AD: Headline (40 chars) + Primary text (125 chars) + CTA
GOOGLE SEARCH AD: 3 headlines (30 chars each) + 2 descriptions (90 chars each)
LINKEDIN AD: Headline + Introductory text + CTA for B2B angle
TIKTOK CONCEPT: Hook (first 3 seconds) + Script outline (15-second video)
BANNER BRIEF: Visual concept description for 1200x628 banner
VIDEO SCRIPT: 30-second brand video script with scene descriptions

All copy should be conversion-focused and platform-native.`
    },
    {
      id: 'm8',
      name: 'Brand Strategy',
      idleText: 'Will provide strategic brand positioning & competitive differentiation advice.',
      prompt: () => `Develop a comprehensive brand strategy for: "${desc}" (${industry}, audience: ${audience})

Cover:
1. POSITIONING STATEMENT — Classic "For [audience] who [need], [brand] is [category] that [benefit], unlike [competitor] we [differentiator]"
2. COMPETITIVE LANDSCAPE — 3 likely competitors and how to differentiate vs each
3. BRAND ARCHITECTURE — Recommended brand structure and extension strategy
4. GROWTH NARRATIVE — 3-phase brand evolution story (launch → growth → authority)
5. PARTNERSHIP OPPORTUNITIES — 5 non-obvious collaboration targets
6. BRAND RISKS — 3 strategic risks and mitigation approaches

Be bold, specific, and commercially grounded.`
    },
    {
      id: 'm9',
      name: 'Brand Guidelines',
      idleText: 'Will produce a concise brand guidelines document with usage rules.',
      prompt: () => `Create a concise Brand Guidelines document for: "${desc}" (${industry})

Include:
LOGO USAGE: Do's and don'ts (5 each)
COLOUR SYSTEM: Primary palette (3 colours with HEX) + usage rules
TYPOGRAPHY SYSTEM: Display font + body font + usage hierarchy
PHOTOGRAPHY STYLE: 5 visual direction principles
VOICE & TONE RULES: 5 rules with examples (do/don't pairs)
SOCIAL MEDIA STANDARDS: Profile setup guidelines, posting cadence, content mix
OFF-BRAND EXAMPLES: 3 things the brand should never do/say

Format as a scannable, practical reference document.`
    },
    {
      id: 'mtagline',
      name: 'Tagline Generator',
      idleText: 'Will craft 15 memorable taglines across different styles — punchy, emotional, witty, and bold.',
      prompt: () => `Generate a comprehensive tagline collection for the brand described as: "${desc}" (${industry}, audience: ${audience})

Create 15 taglines organised by style:
PUNCHY & SHORT (3): Under 5 words, maximum impact
EMOTIONAL (3): Tug at the heartstrings, create connection
WITTY & CLEVER (3): Smart wordplay, memorable twist
BOLD & DECLARATIVE (3): Confident statements, category-defining
ACTION-ORIENTED (3): Inspire the audience to do something

For each tagline provide the tagline itself then one sentence on why it works.

End with TOP 3 RECOMMENDATIONS with strategic reasoning for each.`
    }
  ];

  // Use SSE streaming from backend — results render as each step completes
  try {
    const response = await fetch(`${API_BASE}/api/pipeline/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ desc, industry, audience })
    });
    if (!response.ok) {
      let msg = `Server error ${response.status}`;
      try { const d = await response.json(); msg = d.error || msg; } catch(_) {}
      throw new Error(msg);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        let event;
        try { event = JSON.parse(line.slice(6)); } catch(_) { continue; }
        if (event.type === 'step') {
          const stepEl  = document.getElementById('pm-step-' + event.id);
          const badgeEl = document.getElementById('pm-badge-' + event.id);
          const outEl   = document.getElementById('pm-out-'  + event.id);
          if (!stepEl) continue;
          stepEl.dataset.status = 'running';
          badgeEl.textContent = 'Running...';
          outEl.innerHTML = '<div class="pm-running-text"><div class="pm-spinner"></div>Generating ' + event.name + '...</div>';
          stepEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        if (event.type === 'result') {
          const stepEl  = document.getElementById('pm-step-' + event.id);
          const badgeEl = document.getElementById('pm-badge-' + event.id);
          const outEl   = document.getElementById('pm-out-'  + event.id);
          if (!stepEl) continue;
          stepEl.dataset.status = 'done';
          badgeEl.textContent = 'Complete ✓';
          outEl.textContent = event.text;
        }
        if (event.type === 'error') {
          const stepEl  = document.getElementById('pm-step-' + event.id);
          const badgeEl = document.getElementById('pm-badge-' + event.id);
          const outEl   = document.getElementById('pm-out-'  + event.id);
          if (!stepEl) continue;
          stepEl.dataset.status = 'done';
          badgeEl.textContent = 'Error';
          outEl.textContent = '⚠️ ' + event.message;
        }
        if (event.type === 'done') break;
      }
    }
  } catch(e) {
    document.querySelectorAll('.pm-step[data-status="running"]').forEach(el => {
      el.dataset.status = 'done';
      const id = el.id.replace('pm-step-', '');
      document.getElementById('pm-badge-' + id).textContent = 'Error';
      document.getElementById('pm-out-' + id).textContent = '⚠️ ' + e.message;
    });
    console.error('[pipeline stream]', e);
  }

  btn.disabled = false;
  document.getElementById('pm-btn-text').textContent = '⚡ Run Pipeline Again';
  const banner = document.getElementById('pm-complete-banner');
  banner.style.display = 'flex';
  banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}


// ── SCROLL REVEAL ──
const observer = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
}, { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => observer.observe(el));

// ── COUNT UP ──
function animateCount(el, target) {
  const isPercent = target === 90;
  const duration = 1500;
  const start = performance.now();
  const update = (now) => {
    const t = Math.min((now - start) / duration, 1);
    const val = Math.round(t * target);
    el.textContent = isPercent ? val + '%' : (target > 1 ? val + '+' : val);
    if (t < 1) requestAnimationFrame(update);
  };
  requestAnimationFrame(update);
}

new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.querySelectorAll('[data-count]').forEach(el => animateCount(el, parseInt(el.dataset.count)));
    }
  });
}, { threshold: 0.5 }).observe(document.querySelector('.stats-strip'));
