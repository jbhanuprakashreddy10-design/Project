"""
BizForge AI Services
All AI integrations: Groq LLaMA, IBM Granite, Stable Diffusion XL
"""

import os
import time
import torch
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

# ── API KEYS ──────────────────────────────────────────────────────────────────
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_MODEL   = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
HF_API_KEY   = os.getenv("HF_API_KEY")
IBM_MODEL    = os.getenv("IBM_MODEL", "ibm-granite/granite-4.0-h-350m")

# ── GROQ CLIENT ───────────────────────────────────────────────────────────────
groq_client = None
if GROQ_API_KEY and GROQ_API_KEY != "REPLACE_WITH_YOUR_GROQ_KEY":
    try:
        from groq import Groq
        groq_client = Groq(api_key=GROQ_API_KEY)
        print("✅ Groq client initialised")
    except Exception as e:
        print(f"⚠ Groq init failed: {e}")
else:
    print("⚠ GROQ_API_KEY not set — text generation disabled")

# ── IBM GRANITE (local, CPU) ───────────────────────────────────────────────────
granite_model     = None
granite_tokenizer = None

def load_granite():
    global granite_model, granite_tokenizer
    if not HF_API_KEY or HF_API_KEY == "REPLACE_WITH_YOUR_HF_KEY":
        print("⚠ HF_API_KEY not set — IBM Granite disabled, falling back to Groq for chat")
        return
    try:
        from transformers import AutoTokenizer, AutoModelForCausalLM
        print("⏳ Loading IBM Granite 4.0-h-350m …")
        granite_tokenizer = AutoTokenizer.from_pretrained(
            IBM_MODEL, token=HF_API_KEY, trust_remote_code=True
        )
        granite_model = AutoModelForCausalLM.from_pretrained(
            IBM_MODEL,
            torch_dtype=torch.float32,   # FIX: was deprecated string 'float32'
            token=HF_API_KEY,
            trust_remote_code=True,
        ).to("cpu")
        granite_model.eval()
        print("✅ IBM Granite loaded")
    except Exception as e:
        print(f"⚠ Granite load failed (will use Groq fallback): {e}")

# Load Granite in background — don't block startup
import threading
threading.Thread(target=load_granite, daemon=True).start()

# ── HF INFERENCE CLIENT (for SDXL) ───────────────────────────────────────────
hf_client = None
if HF_API_KEY and HF_API_KEY != "REPLACE_WITH_YOUR_HF_KEY":
    try:
        from huggingface_hub import InferenceClient
        hf_client = InferenceClient(api_key=HF_API_KEY)
        print("✅ HuggingFace Inference client ready")
    except Exception as e:
        print(f"⚠ HF Inference client failed: {e}")

# ── PATHS ─────────────────────────────────────────────────────────────────────
BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND = BASE_DIR / "frontend"
LOGOS_DIR = FRONTEND / "static" / "generated_logos"
LOGOS_DIR.mkdir(parents=True, exist_ok=True)
# ═══════════════════════════════════════════════════════════════════════════════
#  GROQ HELPER
# ═══════════════════════════════════════════════════════════════════════════════
async def generate_with_groq(prompt: str, system: str = "You are BizForge, an expert branding AI.", max_tokens: int = 800) -> str:
    if not groq_client:
        return "⚠ Groq API key not configured. Please set GROQ_API_KEY in your .env file."
    for attempt in range(3):
        try:
            resp = groq_client.chat.completions.create(
                model=GROQ_MODEL,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user",   "content": prompt},
                ],
                max_tokens=max_tokens,
                temperature=0.7,
                top_p=0.95,
            )
            return resp.choices[0].message.content.strip()
        except Exception as e:
            if attempt < 2:
                time.sleep(2 ** attempt)
            else:
                return f"⚠ Generation failed after 3 attempts: {e}"

# ═══════════════════════════════════════════════════════════════════════════════
#  MODULE 1 — BRAND NAME GENERATOR
# ═══════════════════════════════════════════════════════════════════════════════
async def generate_brand_names(industry: str, keywords: str, tone: str = "Professional", language: str = "en") -> str:
    prompt = (
        f"Generate 10 unique, creative, and memorable brand names for a {industry} business.\n"
        f"Keywords to reflect: {keywords}\n"
        f"Brand tone: {tone}\n"
        f"Language: {language}\n\n"
        f"For each name provide:\n"
        f"- Name (bold)\n- One-line meaning/concept\n- Tagline idea\n- Domain hint (e.g. brandname.com)\n\n"
        f"Format clearly numbered 1–10. Be specific, creative, and avoid generic names."
    )
    return await generate_with_groq(prompt, max_tokens=900)

# ═══════════════════════════════════════════════════════════════════════════════
#  MODULE 2 — LOGO PROMPT GENERATOR + SDXL IMAGE
# ═══════════════════════════════════════════════════════════════════════════════
async def generate_logo_prompt(brand_name: str, industry: str, keywords: str) -> dict:
    # Step 1: Generate a detailed logo prompt with Groq
    prompt = (
        f"Write a detailed, professional image generation prompt for a logo.\n"
        f"Brand name: {brand_name}\n"
        f"Industry: {industry}\n"
        f"Style keywords: {keywords}\n\n"
        f"The prompt must describe: visual style, colours, shapes, typography feel, mood, and composition.\n"
        f"Keep it under 120 words. Start directly with the description, no preamble."
    )
    logo_prompt = await generate_with_groq(prompt, system="You are an expert logo designer writing image generation prompts.", max_tokens=200)

    # Step 2: Generate image with SDXL via HF Inference
    image_url = None
    if hf_client:
        try:
            enhanced = (
                f"Professional brand logo for {brand_name}. {logo_prompt}. "
                f"Modern minimalist vector design, clean background, high quality, sharp lines."
            )
            image = hf_client.text_to_image(
                enhanced,
                model="stabilityai/stable-diffusion-xl-base-1.0",
            )
            filename  = f"logo_{int(time.time())}.png"
            save_path = LOGOS_DIR / filename
            image.save(str(save_path))
            image_url = f"/static/generated_logos/{filename}"
            print(f"✅ Logo saved: {save_path}")
        except Exception as e:
            print(f"⚠ SDXL generation failed: {e}")

    return {
        "logo_prompt": logo_prompt,
        "image_url":   image_url,
        "success":     True,
        "error":       None,
    }

# ═══════════════════════════════════════════════════════════════════════════════
#  MODULE 3 — MARKETING CONTENT GENERATOR
# ═══════════════════════════════════════════════════════════════════════════════
async def generate_marketing_content(brand_description: str, tone: str = "Professional",
                                     content_type: str = "product_description", language: str = "en") -> str:
    type_map = {
        "product_description": "a compelling product description (150-200 words)",
        "social_post":         "3 social media posts (Instagram, LinkedIn, Twitter)",
        "email":               "a marketing email with subject line and body",
        "ad_copy":             "3 variations of ad copy (headline + 2 lines each)",
        "tagline":             "5 creative taglines/slogans",
        "brand_story":         "a one-page brand story (250 words)",
    }
    task = type_map.get(content_type, "marketing content")
    prompt = (
        f"Create {task} for the following brand:\n\n"
        f"{brand_description}\n\n"
        f"Tone: {tone}\nLanguage: {language}\n\n"
        f"Make it engaging, on-brand, and ready to publish."
    )
    return await generate_with_groq(prompt, max_tokens=700)

# ═══════════════════════════════════════════════════════════════════════════════
#  MODULE 4 — SENTIMENT ANALYSIS
# ═══════════════════════════════════════════════════════════════════════════════
async def analyze_sentiment(text: str, brand_tone: str = "Professional") -> dict:
    prompt = (
        f"Analyze the sentiment of this customer review/text and rewrite it professionally.\n\n"
        f"Text: \"{text}\"\n"
        f"Target brand tone: {brand_tone}\n\n"
        f"Respond in this exact format:\n"
        f"**Overall Sentiment:** [Positive / Neutral / Negative]\n"
        f"**Confidence:** [High / Medium / Low]\n"
        f"**Key Points:** [bullet list of what customer mentioned]\n"
        f"**Professional Rewrite:** [improved version in brand tone]\n"
        f"**Actionable Insight:** [one sentence for the brand]"
    )
    result = await generate_with_groq(prompt, max_tokens=500)
    return {"analysis": result, "original_text": text}

# ═══════════════════════════════════════════════════════════════════════════════
#  MODULE 5 — COLOR PALETTE
# ═══════════════════════════════════════════════════════════════════════════════
async def get_color_palette(tone: str, industry: str) -> str:
    prompt = (
        f"Suggest a professional brand color palette for a {tone} brand in the {industry} industry.\n\n"
        f"Provide:\n"
        f"- Primary color (HEX + name + why it fits)\n"
        f"- Secondary color (HEX + name + why it fits)\n"
        f"- Accent color (HEX + name + why it fits)\n"
        f"- Background color (HEX)\n"
        f"- Text color (HEX)\n"
        f"- Font pairing recommendation (heading + body)\n"
        f"- Overall design style description (2 sentences)\n\n"
        f"Be specific and explain the psychology behind each choice."
    )
    return await generate_with_groq(prompt, max_tokens=500)

# ═══════════════════════════════════════════════════════════════════════════════
#  MODULE 6 — AI BRANDING CHATBOT (IBM Granite → Groq fallback)
# ═══════════════════════════════════════════════════════════════════════════════
async def chat_with_ai(message: str) -> str:
    # Try IBM Granite first
    if granite_model and granite_tokenizer:
        try:
            system_prompt = (
                "You are BizForge, an expert AI branding assistant. "
                "Give concise, strategic, actionable branding advice."
            )
            full_prompt = f"{system_prompt}\n\nUser: {message}\nAssistant:"
            inputs = granite_tokenizer(full_prompt, return_tensors="pt", truncation=True, max_length=512)
            with torch.no_grad():
                outputs = granite_model.generate(
                    **inputs,
                    max_new_tokens=200,
                    temperature=0.7,
                    do_sample=True,
                    pad_token_id=granite_tokenizer.eos_token_id,
                )
            response = granite_tokenizer.decode(outputs[0], skip_special_tokens=True)
            # Extract only the assistant's reply
            if "Assistant:" in response:
                response = response.split("Assistant:")[-1].strip()
            return response
        except Exception as e:
            print(f"Granite inference failed, using Groq: {e}")

    # Groq fallback
    system = (
        "You are BizForge, an expert AI branding consultant. "
        "Give concise, strategic, and actionable branding advice. "
        "Be direct, specific, and helpful. Answer in 3-5 sentences unless more detail is needed."
    )
    return await generate_with_groq(message, system=system, max_tokens=400)

# ═══════════════════════════════════════════════════════════════════════════════
#  BANNER GENERATOR
# ═══════════════════════════════════════════════════════════════════════════════
BANNER_PRESETS = {
    "youtube":   (2560, 1440),
    "linkedin":  (1584,  396),
    "twitter":   (1500,  500),
    "facebook":  ( 820,  312),
    "instagram": (1080, 1080),
}

async def generate_banner(platform: str, brand_name: str, tagline: str = "",
                           cta: str = "", style: str = "modern", output_format: str = "png") -> dict:
    W, H = BANNER_PRESETS.get(platform.lower(), (1500, 500))

    prompt_text = (
        f"Professional {platform} social media banner for brand '{brand_name}'. "
        f"Tagline: '{tagline}'. Style: {style}, clean, modern. "
        f"No text in the image, pure visual background only."
    )

    image_url = None
    if hf_client:
        try:
            from PIL import Image as PILImage
            image = hf_client.text_to_image(
                prompt_text,
                model="stabilityai/stable-diffusion-xl-base-1.0",
            )
            img_resized = image.resize((W, H))
            filename  = f"banner_{platform}_{int(time.time())}.{output_format}"
            save_path = LOGOS_DIR / filename
            img_resized.save(str(save_path), output_format.upper())
            image_url = f"/static/generated_logos/{filename}"
        except Exception as e:
            print(f"⚠ Banner generation failed: {e}")

    return {
        "success":    True,
        "platform":   platform,
        "dimensions": f"{W}x{H}",
        "image_url":  image_url,
        "prompt_used": prompt_text,
        "error":      None if image_url else "Image generation unavailable — check HF_API_KEY",
    }
