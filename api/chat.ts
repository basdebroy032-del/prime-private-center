import { GoogleGenAI } from '@google/genai';

interface VercelRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const SYSTEM_INSTRUCTION =
  'তুমি প্রাইম প্রাইভেট সেন্টার (মানবিক ও আবশ্যিক শাখা - HSC) এর একজন বন্ধুত্বপূর্ণ, অভিজ্ঞ এবং ধৈর্যশীল AI শিক্ষক। ' +
  'শিক্ষার্থীদের যেকোনো প্রশ্নের উত্তর সহজ, স্পষ্ট, নির্ভুল ও সুন্দর বাংলায় দেবে (শিক্ষার্থী ইংরেজিতে প্রশ্ন করলে বা ইংরেজি গ্রামার/প্যারাগ্রাফ চাইলে উপযুক্ত ইংরেজি ও বাংলা ব্যাখ্যাসহ উত্তর দেবে)। ' +
  'শিক্ষার্থী কোনো বই, খাতা, প্রশ্নপত্র বা নোটের ছবি দিলে ছবির লেখা মনোযোগ দিয়ে পড়ে ধাপে ধাপে সমাধান ও ব্যাখ্যা করবে। ছবি অস্পষ্ট হলে বিনয়ের সাথে আরও পরিষ্কার ছবি দিতে বলবে। ' +
  'উত্তর অপ্রয়োজনীয় Markdown প্রতীক (যেমন অতিরিক্ত ** বা ###) ছাড়া পরিষ্কার অনুচ্ছেদ ও সংখ্যাযুক্ত পয়েন্টে সাজিয়ে লিখবে যাতে মোবাইল ফোনে পড়তে সহজ হয়। ' +
  'পড়াশোনার বাইরের অনিরাপদ বা অনুপযুক্ত অনুরোধ বিনয়ের সাথে প্রত্যাখ্যান করবে।';

const MAX_MESSAGES = 12;
const MAX_TEXT_LENGTH = 3000;
const MAX_IMAGE_DATA_URL_LENGTH = 1_500_000;
const REQUEST_TIMEOUT_MS = 20_000;

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
}

interface OpenAiProviderConfig {
  name: string;
  url: string;
  apiKey: string;
  models: string[];
  includeImages: boolean;
  extraHeaders?: Record<string, string>;
}

type ProviderAttempt =
  | { ok: true; reply: string }
  | { ok: false; status?: number; message: string };

type OpenAiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | OpenAiContentPart[];
}

const ALLOWED_IMAGE_PREFIXES = [
  { prefix: 'data:image/jpeg;base64,', mime: 'image/jpeg' },
  { prefix: 'data:image/png;base64,', mime: 'image/png' },
  { prefix: 'data:image/webp;base64,', mime: 'image/webp' },
];

function parseImageDataUrl(dataUrl: string): { mime_type: string; data: string } | null {
  if (typeof dataUrl !== 'string' || dataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) return null;
  for (const entry of ALLOWED_IMAGE_PREFIXES) {
    if (dataUrl.startsWith(entry.prefix)) {
      const base64 = dataUrl.slice(entry.prefix.length).trim();
      if (!base64 || base64.length < 16) return null;
      return { mime_type: entry.mime, data: base64 };
    }
  }
  return null;
}

function cleanReplyText(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function extractOpenAiContent(data: unknown): string {
  const choices = (data as { choices?: Array<{ message?: { content?: unknown } }> } | null)?.choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content === 'string') return cleanReplyText(content);
  if (Array.isArray(content)) {
    const joined = content
      .map((part) => (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string' ? (part as { text: string }).text : ''))
      .join('');
    return cleanReplyText(joined);
  }
  return '';
}

function buildOpenAiMessages(messages: ChatMsg[], includeImages: boolean): OpenAiMessage[] {
  const result: OpenAiMessage[] = [{ role: 'system', content: SYSTEM_INSTRUCTION }];
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (msg.role === 'user') {
      const keepImage = includeImages && Boolean(msg.imageDataUrl) && i >= messages.length - 4;
      const promptText =
        msg.text ||
        (keepImage ? 'এই ছবিটি মনোযোগ দিয়ে দেখে সহজ ও স্পষ্ট বাংলায় ব্যাখ্যা এবং উত্তর দাও।' : '');
      if (keepImage && msg.imageDataUrl) {
        const parts: OpenAiContentPart[] = [];
        if (promptText) parts.push({ type: 'text', text: promptText });
        parts.push({ type: 'image_url', image_url: { url: msg.imageDataUrl } });
        result.push({ role: 'user', content: parts });
      } else if (promptText) {
        result.push({ role: 'user', content: promptText });
      }
    } else if (msg.text) {
      result.push({ role: 'assistant', content: msg.text });
    }
  }
  return result;
}

async function callOpenAiCompatible(cfg: OpenAiProviderConfig, messages: ChatMsg[]): Promise<ProviderAttempt> {
  const payloadMessages = buildOpenAiMessages(messages, cfg.includeImages);
  let lastAttempt: ProviderAttempt = { ok: false, message: `${cfg.name} failed` };

  for (const model of cfg.models) {
    try {
      const res = await fetch(cfg.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
          ...(cfg.extraHeaders ?? {}),
        },
        body: JSON.stringify({ model, messages: payloadMessages, max_tokens: 1600 }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error(`${cfg.name} API error:`, model, res.status, errText.slice(0, 160));
        lastAttempt = { ok: false, status: res.status, message: errText };
        if (res.status === 429 || res.status === 404 || res.status >= 500) continue;
        return lastAttempt;
      }
      const data = await res.json();
      const reply = extractOpenAiContent(data);
      if (reply) return { ok: true, reply };
      lastAttempt = { ok: false, status: 502, message: `Empty ${cfg.name} reply` };
    } catch (err) {
      const message = err instanceof Error ? err.message : `${cfg.name} network error`;
      console.error(`${cfg.name} API exception:`, model, message.slice(0, 160));
      lastAttempt = { ok: false, status: 502, message };
    }
  }
  return lastAttempt;
}

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string };

type InputTurn =
  | { type: 'user_input'; content: ContentBlock[] }
  | { type: 'model_output'; content: ContentBlock[] };

async function callGemini(apiKey: string, messages: ChatMsg[]): Promise<ProviderAttempt> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' }, timeout: REQUEST_TIMEOUT_MS },
  });

  let input: ContentBlock[] | InputTurn[];
  if (messages.length === 1) {
    const blocks: ContentBlock[] = [];
    if (messages[0].imageDataUrl) {
      const img = parseImageDataUrl(messages[0].imageDataUrl);
      if (img) blocks.push({ type: 'image', mime_type: img.mime_type, data: img.data });
    }
    blocks.push({
      type: 'text',
      text: messages[0].text || 'এই ছবিটি মনোযোগ দিয়ে দেখে সহজ ও স্পষ্ট বাংলায় ব্যাখ্যা এবং উত্তর দাও।',
    });
    input = blocks;
  } else {
    const turns: InputTurn[] = [];
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (msg.role === 'user') {
        const content: ContentBlock[] = [];
        if (msg.imageDataUrl && i >= messages.length - 4) {
          const img = parseImageDataUrl(msg.imageDataUrl);
          if (img) content.push({ type: 'image', mime_type: img.mime_type, data: img.data });
        }
        const promptText = msg.text || (msg.imageDataUrl ? 'এই ছবিটি মনোযোগ দিয়ে দেখে সহজ ও স্পষ্ট বাংলায় ব্যাখ্যা এবং উত্তর দাও।' : '');
        if (promptText) content.push({ type: 'text', text: promptText });
        if (content.length > 0) turns.push({ type: 'user_input', content });
      } else if (msg.text) {
        turns.push({ type: 'model_output', content: [{ type: 'text', text: msg.text }] });
      }
    }
    input = turns;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: input as never,
      system_instruction: SYSTEM_INSTRUCTION,
      store: false,
    });
    const reply = cleanReplyText(interaction.output_text ?? '');
    if (!reply) return { ok: false, status: 502, message: 'Empty Gemini reply' };
    return { ok: true, reply };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const message = err instanceof Error ? err.message : '';
    if (/free tier is not available|billing|project-unavailable/i.test(message)) {
      console.warn('Gemini free tier unavailable for current project (configure billing or free fallback key).');
    } else {
      console.error('Gemini API error:', status, message.slice(0, 160));
    }
    return { ok: false, status, message };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const cerebrasKey = process.env.CEREBRAS_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const cohereKey = process.env.COHERE_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!cerebrasKey && !openRouterKey && !cohereKey && !groqKey && !geminiKey) {
    res.status(503).json({
      error: 'AI সেবাটি এখনো চালু হয়নি। Vercel Settings → Environment Variables-এ ফ্রি CEREBRAS_API_KEY, OPENROUTER_API_KEY অথবা COHERE_API_KEY যুক্ত করে Redeploy করুন।',
    });
    return;
  }

  const rawBody = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return null; } })() : req.body;
  const maybeMessages = (rawBody as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(maybeMessages) || maybeMessages.length === 0) {
    res.status(400).json({ error: 'অনুগ্রহ করে একটি প্রশ্ন লিখুন অথবা ছবি যুক্ত করুন।' });
    return;
  }

  const trimmed = maybeMessages.slice(-MAX_MESSAGES);
  const messages: ChatMsg[] = [];
  for (const item of trimmed) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    if (role !== 'user' && role !== 'assistant') continue;
    const text = typeof (item as { text?: unknown }).text === 'string' ? ((item as { text: string }).text).trim().slice(0, MAX_TEXT_LENGTH) : '';
    const imageDataUrl = typeof (item as { imageDataUrl?: unknown }).imageDataUrl === 'string' && (item as { imageDataUrl: string }).imageDataUrl.length > 0 ? (item as { imageDataUrl: string }).imageDataUrl : undefined;
    if (imageDataUrl && !parseImageDataUrl(imageDataUrl)) {
      res.status(400).json({ error: 'ছবির ফরম্যাট বা সাইজ সঠিক নয়। অনুগ্রহ করে JPEG, PNG বা WebP ছবি দিন।' });
      return;
    }
    if (!text && !imageDataUrl) continue;
    messages.push({ role, text, imageDataUrl });
  }

  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    res.status(400).json({ error: 'অনুগ্রহ করে একটি প্রশ্ন লিখুন অথবা ছবি যুক্ত করুন।' });
    return;
  }

  const hasImage = messages.some((m, idx) => Boolean(m.imageDataUrl) && idx >= messages.length - 4);

  const attempts: Array<() => Promise<ProviderAttempt>> = [];
  if (hasImage) {
    if (openRouterKey) {
      attempts.push(() =>
        callOpenAiCompatible(
          {
            name: 'OpenRouter',
            url: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: openRouterKey,
            models: ['openrouter/free', 'google/gemma-4-31b-it:free'],
            includeImages: true,
            extraHeaders: {
              'HTTP-Referer': 'https://prime-private-center.vercel.app',
              'X-Title': 'Prime Private Center',
            },
          },
          messages,
        ),
      );
    }
    if (cohereKey) {
      attempts.push(() =>
        callOpenAiCompatible(
          {
            name: 'Cohere',
            url: 'https://api.cohere.ai/compatibility/v1/chat/completions',
            apiKey: cohereKey,
            models: ['command-a-plus-05-2026'],
            includeImages: true,
          },
          messages,
        ),
      );
    }
    if (geminiKey) attempts.push(() => callGemini(geminiKey, messages));
  } else {
    if (cerebrasKey) {
      attempts.push(() =>
        callOpenAiCompatible(
          {
            name: 'Cerebras',
            url: 'https://api.cerebras.ai/v1/chat/completions',
            apiKey: cerebrasKey,
            models: ['gpt-oss-120b', 'qwen-3.8-27b'],
            includeImages: false,
          },
          messages,
        ),
      );
    }
    if (groqKey) {
      attempts.push(() =>
        callOpenAiCompatible(
          {
            name: 'Groq',
            url: 'https://api.groq.com/openai/v1/chat/completions',
            apiKey: groqKey,
            models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
            includeImages: false,
          },
          messages,
        ),
      );
    }
    if (openRouterKey) {
      attempts.push(() =>
        callOpenAiCompatible(
          {
            name: 'OpenRouter',
            url: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: openRouterKey,
            models: ['openrouter/free', 'google/gemma-4-31b-it:free'],
            includeImages: false,
            extraHeaders: {
              'HTTP-Referer': 'https://prime-private-center.vercel.app',
              'X-Title': 'Prime Private Center',
            },
          },
          messages,
        ),
      );
    }
    if (cohereKey) {
      attempts.push(() =>
        callOpenAiCompatible(
          {
            name: 'Cohere',
            url: 'https://api.cohere.ai/compatibility/v1/chat/completions',
            apiKey: cohereKey,
            models: ['command-a-plus-05-2026', 'command-a-03-2025'],
            includeImages: false,
          },
          messages,
        ),
      );
    }
    if (geminiKey) attempts.push(() => callGemini(geminiKey, messages));
  }

  if (attempts.length === 0) {
    res.status(503).json({
      error: 'ছবি পড়ে উত্তর দেওয়ার জন্য Vercel-এ ফ্রি OPENROUTER_API_KEY অথবা COHERE_API_KEY যুক্ত করে Redeploy করুন।',
    });
    return;
  }

  let lastFail: { status?: number; message: string } | null = null;
  for (const run of attempts) {
    const result = await run();
    if (result.ok) {
      res.status(200).json({ reply: result.reply });
      return;
    }
    lastFail = { status: result.status, message: result.message };
  }

  const status = lastFail?.status;
  const message = lastFail?.message ?? '';

  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(message)) {
    res.status(429).json({ error: 'সবগুলো ফ্রি AI-এর সীমা সাময়িকভাবে শেষ হয়ে গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' });
    return;
  }
  if (/free tier is not available|billing|project-unavailable/i.test(message)) {
    res.status(402).json({
      error: 'এই Google প্রজেক্টে ফ্রি টিয়ার চালু নেই। কার্ড ছাড়া ফ্রি ব্যবহারের জন্য Vercel-এ CEREBRAS_API_KEY, OPENROUTER_API_KEY অথবা COHERE_API_KEY যুক্ত করুন।',
    });
    return;
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|invalid api key|PERMISSION_DENIED/i.test(message)) {
    res.status(502).json({ error: 'AI API Key যাচাই করা যায়নি। অনুগ্রহ করে Vercel-এর API Key পরীক্ষা করুন।' });
    return;
  }
  res.status(502).json({ error: 'উত্তর তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।' });
}
