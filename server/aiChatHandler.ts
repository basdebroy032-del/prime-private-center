import { GoogleGenAI } from '@google/genai';

export interface IncomingChatMessage {
  role: 'user' | 'assistant';
  text?: string;
  imageDataUrl?: string;
}

export interface ChatHandlerResult {
  status: number;
  body: { reply?: string; error?: string };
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

interface OpenAiProviderConfig {
  name: string;
  url: string;
  apiKey: string;
  models: string[];
  includeImages: boolean;
  extraHeaders?: Record<string, string>;
}

const ALLOWED_IMAGE_PREFIXES: Array<{ prefix: string; mime: string }> = [
  { prefix: 'data:image/jpeg;base64,', mime: 'image/jpeg' },
  { prefix: 'data:image/png;base64,', mime: 'image/png' },
  { prefix: 'data:image/webp;base64,', mime: 'image/webp' },
];

function parseImageDataUrl(dataUrl: string): { mime_type: string; data: string } | null {
  if (typeof dataUrl !== 'string' || dataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
    return null;
  }
  for (const entry of ALLOWED_IMAGE_PREFIXES) {
    if (dataUrl.startsWith(entry.prefix)) {
      const base64 = dataUrl.slice(entry.prefix.length).trim();
      if (!base64 || base64.length < 16) {
        return null;
      }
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

function buildOpenAiMessages(messages: IncomingChatMessage[], includeImages: boolean): OpenAiMessage[] {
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

async function callOpenAiCompatible(
  cfg: OpenAiProviderConfig,
  messages: IncomingChatMessage[],
): Promise<ProviderAttempt> {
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
        body: JSON.stringify({
          model,
          messages: payloadMessages,
          max_tokens: 1600,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error(`${cfg.name} API error:`, model, res.status, errText.slice(0, 160));
        lastAttempt = { ok: false, status: res.status, message: errText };
        if (res.status === 429 || res.status === 404 || res.status >= 500) {
          continue;
        }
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

type InteractionContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string };

type InteractionInputTurn =
  | { type: 'user_input'; content: InteractionContentBlock[] }
  | { type: 'model_output'; content: InteractionContentBlock[] };

async function callGemini(apiKey: string, messages: IncomingChatMessage[]): Promise<ProviderAttempt> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' }, timeout: REQUEST_TIMEOUT_MS },
  });

  let interactionInput: InteractionContentBlock[] | InteractionInputTurn[];
  if (messages.length === 1) {
    const blocks: InteractionContentBlock[] = [];
    if (messages[0].imageDataUrl) {
      const img = parseImageDataUrl(messages[0].imageDataUrl);
      if (img) blocks.push({ type: 'image', mime_type: img.mime_type, data: img.data });
    }
    blocks.push({
      type: 'text',
      text:
        messages[0].text ||
        'এই ছবিটি মনোযোগ দিয়ে দেখে সহজ ও স্পষ্ট বাংলায় ব্যাখ্যা এবং উত্তর দাও।',
    });
    interactionInput = blocks;
  } else {
    const turns: InteractionInputTurn[] = [];
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (msg.role === 'user') {
        const content: InteractionContentBlock[] = [];
        if (msg.imageDataUrl && i >= messages.length - 4) {
          const img = parseImageDataUrl(msg.imageDataUrl);
          if (img) content.push({ type: 'image', mime_type: img.mime_type, data: img.data });
        }
        const promptText =
          msg.text ||
          (msg.imageDataUrl
            ? 'এই ছবিটি মনোযোগ দিয়ে দেখে সহজ ও স্পষ্ট বাংলায় ব্যাখ্যা এবং উত্তর দাও।'
            : '');
        if (promptText) content.push({ type: 'text', text: promptText });
        if (content.length > 0) turns.push({ type: 'user_input', content });
      } else if (msg.text) {
        turns.push({ type: 'model_output', content: [{ type: 'text', text: msg.text }] });
      }
    }
    interactionInput = turns;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: interactionInput as never,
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

export function parseChatPayload(rawBody: unknown): { messages?: IncomingChatMessage[]; error?: string } {
  if (!rawBody || typeof rawBody !== 'object') {
    return { error: 'অবৈধ অনুরোধ। আবার চেষ্টা করুন।' };
  }
  const maybeMessages = (rawBody as { messages?: unknown }).messages;
  if (!Array.isArray(maybeMessages) || maybeMessages.length === 0) {
    return { error: 'অনুগ্রহ করে একটি প্রশ্ন লিখুন অথবা ছবি যুক্ত করুন।' };
  }

  const trimmed = maybeMessages.slice(-MAX_MESSAGES);
  const validated: IncomingChatMessage[] = [];

  for (const item of trimmed) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    if (role !== 'user' && role !== 'assistant') continue;
    const rawText = (item as { text?: unknown }).text;
    const text = typeof rawText === 'string' ? rawText.trim().slice(0, MAX_TEXT_LENGTH) : '';
    const rawImg = (item as { imageDataUrl?: unknown }).imageDataUrl;
    const imageDataUrl = typeof rawImg === 'string' && rawImg.length > 0 ? rawImg : undefined;

    if (imageDataUrl && !parseImageDataUrl(imageDataUrl)) {
      return { error: 'ছবির ফরম্যাট বা সাইজ সঠিক নয়। অনুগ্রহ করে JPEG, PNG বা WebP ছবি দিন।' };
    }
    if (!text && !imageDataUrl) continue;
    validated.push({ role, text, imageDataUrl });
  }

  if (validated.length === 0) {
    return { error: 'অনুগ্রহ করে একটি প্রশ্ন লিখুন অথবা ছবি যুক্ত করুন।' };
  }
  if (validated[validated.length - 1].role !== 'user') {
    return { error: 'শেষ বার্তাটি শিক্ষার্থীর প্রশ্ন হতে হবে।' };
  }

  return { messages: validated };
}

export async function handleAiChatRequest(rawBody: unknown): Promise<ChatHandlerResult> {
  const cerebrasKey = process.env.CEREBRAS_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const cohereKey = process.env.COHERE_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!cerebrasKey && !openRouterKey && !cohereKey && !groqKey && !geminiKey) {
    return {
      status: 503,
      body: {
        error: 'AI সেবাটি এখনো চালু হয়নি। সার্ভারে ফ্রি CEREBRAS_API_KEY, OPENROUTER_API_KEY অথবা COHERE_API_KEY যুক্ত করুন।',
      },
    };
  }

  const parsed = parseChatPayload(rawBody);
  if (parsed.error || !parsed.messages) {
    return { status: 400, body: { error: parsed.error || 'অবৈধ প্রশ্ন।' } };
  }

  const messages = parsed.messages;
  const hasImage = messages.some((m, idx) => Boolean(m.imageDataUrl) && idx >= messages.length - 4);
  const referer = process.env.APP_URL?.trim() || 'https://prime-private-center.vercel.app';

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
            extraHeaders: { 'HTTP-Referer': referer, 'X-Title': 'Prime Private Center' },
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
            extraHeaders: { 'HTTP-Referer': referer, 'X-Title': 'Prime Private Center' },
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
    return {
      status: 503,
      body: {
        error: 'ছবি পড়ে উত্তর দেওয়ার জন্য ফ্রি OPENROUTER_API_KEY অথবা COHERE_API_KEY যুক্ত করুন।',
      },
    };
  }

  let lastFail: { status?: number; message: string } | null = null;
  for (const run of attempts) {
    const result = await run();
    if (result.ok) {
      return { status: 200, body: { reply: result.reply } };
    }
    lastFail = { status: result.status, message: result.message };
  }

  const status = lastFail?.status;
  const message = lastFail?.message ?? '';

  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(message)) {
    return {
      status: 429,
      body: { error: 'সবগুলো ফ্রি AI-এর সীমা সাময়িকভাবে শেষ হয়ে গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' },
    };
  }
  if (/free tier is not available|billing|project-unavailable/i.test(message)) {
    return {
      status: 402,
      body: {
        error: 'এই Google প্রজেক্টে ফ্রি টিয়ার চালু নেই। কার্ড ছাড়া ফ্রি ব্যবহারের জন্য CEREBRAS_API_KEY, OPENROUTER_API_KEY অথবা COHERE_API_KEY যুক্ত করুন।',
      },
    };
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|invalid api key|PERMISSION_DENIED/i.test(message)) {
    return {
      status: 502,
      body: { error: 'AI API Key যাচাই করা যায়নি। অনুগ্রহ করে সার্ভার সেটিংসের Key পরীক্ষা করুন।' },
    };
  }
  return {
    status: 502,
    body: { error: 'উত্তর তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।' },
  };
}
