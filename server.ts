import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 300_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const MAISON_SYSTEM_INSTRUCTION =
  'You are the RAI&CO. atelier stylist for Spring Summer 2027. The six runway looks are: ' +
  'Look 15 (Feather Jacket $2,900, Satin Wide Leg Trousers $1,450), ' +
  'Look 16 (Pleated Dress $2,200, Gold Waist Belt $420), ' +
  'Look 17 (Satin Trench Dress $2,350, Top Handle Bag $980), ' +
  'Look 18 (Billow Sleeve Blouse $860, Tie Waist Trousers $740), ' +
  'Look 19 (Powder Long Coat $1,980, Ivory Straight Trousers $690), ' +
  'Look 20 (Sculpted Ruffle Top $1,120, Pleated Maxi Skirt $1,340). ' +
  'Give refined, direct, practical styling advice grounded in these exact garments and prices.';

function formatGeminiError(err: unknown, paidModel: boolean): { status: number; body: { error: string; requiresPaidKey: boolean } } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const parsedStatus = statusMatch ? Number(statusMatch[1]) : 500;
  const isQuotaOrPaid =
    raw.includes('RESOURCE_EXHAUSTED') ||
    parsedStatus === 429 ||
    raw.toLowerCase().includes('billing') ||
    raw.toLowerCase().includes('paid');
  const isKeyIssue =
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    parsedStatus === 403 ||
    !process.env.GEMINI_API_KEY;

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      body: {
        error: 'GEMINI_API_KEY is not configured. Add a key in Settings > Secrets to enable this feature.',
        requiresPaidKey: paidModel,
      },
    };
  }
  if (isQuotaOrPaid && paidModel) {
    return {
      status: 429,
      body: {
        error:
          'This model requires a billing-enabled API key or higher quota. You can select one in Settings > Secrets.',
        requiresPaidKey: true,
      },
    };
  }
  if (isKeyIssue) {
    return {
      status: 403,
      body: {
        error: 'API key was rejected or lacks permission. Please verify your key in Settings > Secrets.',
        requiresPaidKey: paidModel,
      },
    };
  }
  return {
    status: parsedStatus >= 400 && parsedStatus < 600 ? parsedStatus : 500,
    body: {
      error: raw.slice(0, 400),
      requiresPaidKey: paidModel,
    },
  };
}

function collectText(interaction: { output_text?: string; steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }> }): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  let joined = '';
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text' && block.text) joined += block.text;
      }
    }
  }
  return joined.trim();
}

function collectThoughts(interaction: { steps?: Array<{ type?: string; summary?: Array<{ type?: string; text?: string }> }> }): string {
  const parts: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'thought' && Array.isArray(step.summary)) {
      const txt = step.summary
        .filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join(' ')
        .trim();
      if (txt) parts.push(txt);
    }
  }
  return parts.join('\n\n');
}

const app = express();
app.use(express.json({ limit: '15mb' }));

// Low-latency styling assistant (gemini-3.5-flash-lite)
app.post('/api/stylist/fast', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 2000) : '';
  if (!prompt) {
    res.status(400).json({ error: 'Please enter a styling question.' });
    return;
  }
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: `${MAISON_SYSTEM_INSTRUCTION} Keep responses crisp, under 120 words.`,
      store: false,
    });
    res.json({
      model: 'gemini-3.5-flash-lite',
      text: collectText(interaction) || 'No response returned.',
      thoughtSummary: '',
    });
  } catch (err) {
    const formatted = formatGeminiError(err, false);
    res.status(formatted.status).json(formatted.body);
  }
});

// High-thinking deep stylist consultation (gemini-4-carbon, ThinkingLevel.HIGH, no max_output_tokens)
app.post('/api/stylist/deep', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 3000) : '';
  if (!prompt) {
    res.status(400).json({ error: 'Please enter a styling brief or question.' });
    return;
  }
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-carbon',
      input: prompt,
      system_instruction: MAISON_SYSTEM_INSTRUCTION,
      generation_config: {
        thinking_level: 'high',
      },
      store: false,
    });
    res.json({
      model: 'gemini-4-carbon',
      text: collectText(interaction) || 'No response returned.',
      thoughtSummary: collectThoughts(interaction),
    });
  } catch (err) {
    const formatted = formatGeminiError(err, true);
    res.status(formatted.status).json(formatted.body);
  }
});

// High-quality image generation (gemini-nano-banana-3, 1K / 2K / 4K)
app.post('/api/studio/image', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1200) : '';
  const sizeRaw = typeof req.body?.size === 'string' ? req.body.size : '1K';
  const imageSize = sizeRaw === '2K' || sizeRaw === '4K' ? sizeRaw : '1K';
  const aspectRaw = typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio : '3:4';
  const allowedAspects = ['1:1', '3:4', '4:3', '16:9', '9:16'];
  const aspectRatio = allowedAspects.includes(aspectRaw) ? aspectRaw : '3:4';

  if (!prompt) {
    res.status(400).json({ error: 'Please describe the editorial image you want to generate.' });
    return;
  }
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-nano-banana-3',
      input: prompt,
      response_format: {
        type: 'image',
        aspect_ratio: aspectRatio,
        image_size: imageSize,
      },
      store: false,
    });
    const img = interaction.output_image;
    if (!img?.data) {
      res.status(502).json({ error: `No image returned (${interaction.status ?? 'unknown'}).`, requiresPaidKey: true });
      return;
    }
    const mimeType = img.mime_type || 'image/png';
    res.json({
      model: 'gemini-nano-banana-3',
      imageUrl: `data:${mimeType};base64,${img.data}`,
      size: imageSize,
      aspectRatio,
    });
  } catch (err) {
    const formatted = formatGeminiError(err, true);
    res.status(formatted.status).json(formatted.body);
  }
});

// Photo-to-video animation (gemini-omni-1.2-flash, 16:9 or 9:16)
app.post('/api/studio/video', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1000) : '';
  const imageData = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
  const mimeRaw = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'image/png';
  const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';

  if (!imageData) {
    res.status(400).json({ error: 'Please upload a photo to animate.' });
    return;
  }
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeRaw)) {
    res.status(400).json({ error: 'Supported image formats are PNG, JPEG, and WebP.' });
    return;
  }
  try {
    const interaction = await mediaBetaAi.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: [
          {
            type: 'image',
            mime_type: mimeRaw,
            data: imageData,
          },
          {
            type: 'text',
            text:
              prompt ||
              'Subtle high-fashion runway motion: soft breeze lifts the fabric, gentle slow-motion camera dolly forward, clean studio lighting.',
          },
        ],
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio,
          duration: '6s',
          resolution: '720p',
        },
      },
      { timeout: 300_000 }
    );

    const videoPart = interaction.output_video;
    let videoBuffer: Buffer | null = null;
    if (videoPart?.data) {
      videoBuffer = Buffer.from(videoPart.data, 'base64');
    } else if (videoPart?.uri) {
      const parsedUri = new URL(videoPart.uri);
      if (
        parsedUri.protocol !== 'https:' ||
        parsedUri.hostname !== 'generativelanguage.googleapis.com'
      ) {
        throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
      }
      const upstream = await fetch(parsedUri, {
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
      });
      if (!upstream.ok) {
        throw new Error(`Video download failed: HTTP ${upstream.status}`);
      }
      videoBuffer = Buffer.from(await upstream.arrayBuffer());
    }

    if (!videoBuffer) {
      res.status(502).json({ error: `No video returned (${interaction.status ?? 'unknown'}).`, requiresPaidKey: true });
      return;
    }
    res.setHeader('Content-Type', videoPart?.mime_type || 'video/mp4');
    res.setHeader('X-Model', 'gemini-omni-1.2-flash');
    res.send(videoBuffer);
  } catch (err) {
    const formatted = formatGeminiError(err, true);
    res.status(formatted.status).json(formatted.body);
  }
});

// Runway soundtrack generation & multi-turn editing (lyria-4)
app.post('/api/studio/music', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1000) : '';
  const format = req.body?.format === 'audio/wav' ? 'audio/wav' : 'audio/mpeg';
  const previousInteractionId =
    typeof req.body?.previousInteractionId === 'string' && req.body.previousInteractionId.trim()
      ? req.body.previousInteractionId.trim()
      : undefined;

  if (!prompt) {
    res.status(400).json({ error: 'Please describe the runway soundtrack you want to compose.' });
    return;
  }
  try {
    const interaction = await mediaBetaAi.interactions.create({
      model: 'lyria-4',
      input: prompt,
      previous_interaction_id: previousInteractionId,
      response_format: {
        type: 'audio',
        mime_type: format,
      },
    });
    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: `No audio returned (${interaction.status ?? 'unknown'}).`, requiresPaidKey: true });
      return;
    }
    const audioBuffer = Buffer.from(audio.data, 'base64');
    const mimeType = audio.mime_type || format;
    const lyrics = (interaction.output_text ?? '').slice(0, 1500);

    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Interaction-Id', interaction.id ?? '');
    res.setHeader('X-Model', 'lyria-4');
    if (lyrics) {
      res.setHeader('X-Lyrics', encodeURIComponent(lyrics));
    }
    res.send(audioBuffer);
  } catch (err) {
    const formatted = formatGeminiError(err, true);
    res.status(formatted.status).json(formatted.body);
  }
});

async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RAI&CO. server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
