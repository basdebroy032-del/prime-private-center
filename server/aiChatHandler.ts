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

type InteractionContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string };

type InteractionInputTurn =
  | { type: 'user_input'; content: InteractionContentBlock[] }
  | { type: 'model_output'; content: InteractionContentBlock[] };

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
    if (!item || typeof item !== 'object') {
      continue;
    }
    const role = (item as { role?: unknown }).role;
    if (role !== 'user' && role !== 'assistant') {
      continue;
    }
    const rawText = (item as { text?: unknown }).text;
    const text = typeof rawText === 'string' ? rawText.trim().slice(0, MAX_TEXT_LENGTH) : '';
    const rawImg = (item as { imageDataUrl?: unknown }).imageDataUrl;
    const imageDataUrl =
      typeof rawImg === 'string' && rawImg.length > 0 ? rawImg : undefined;

    if (imageDataUrl && !parseImageDataUrl(imageDataUrl)) {
      return { error: 'ছবির ফরম্যাট বা সাইজ সঠিক নয়। অনুগ্রহ করে JPEG, PNG বা WebP ছবি দিন।' };
    }
    if (!text && !imageDataUrl) {
      continue;
    }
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
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      status: 503,
      body: {
        error: 'AI সেবাটি এখনো সক্রিয় করা হয়নি। অনুগ্রহ করে সার্ভার সেটিংসে GEMINI_API_KEY যুক্ত করুন।',
      },
    };
  }

  const parsed = parseChatPayload(rawBody);
  if (parsed.error || !parsed.messages) {
    return { status: 400, body: { error: parsed.error || 'অবৈধ প্রশ্ন।' } };
  }

  const messages = parsed.messages;
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' }, timeout: 25_000 },
  });

  // Build stateless input (single turn uses flat content array; multi-turn uses typed steps)
  let interactionInput: InteractionContentBlock[] | InteractionInputTurn[];
  if (messages.length === 1) {
    const blocks: InteractionContentBlock[] = [];
    if (messages[0].imageDataUrl) {
      const img = parseImageDataUrl(messages[0].imageDataUrl);
      if (img) {
        blocks.push({ type: 'image', mime_type: img.mime_type, data: img.data });
      }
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
        // Keep image payload on the latest message (or prior user messages within limits)
        if (msg.imageDataUrl && i >= messages.length - 4) {
          const img = parseImageDataUrl(msg.imageDataUrl);
          if (img) {
            content.push({ type: 'image', mime_type: img.mime_type, data: img.data });
          }
        }
        const promptText =
          msg.text ||
          (msg.imageDataUrl
            ? 'এই ছবিটি মনোযোগ দিয়ে দেখে সহজ ও স্পষ্ট বাংলায় ব্যাখ্যা এবং উত্তর দাও।'
            : '');
        if (promptText) {
          content.push({ type: 'text', text: promptText });
        }
        if (content.length > 0) {
          turns.push({ type: 'user_input', content });
        }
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

    const reply = (interaction.output_text ?? '').trim();
    if (!reply) {
      return {
        status: 502,
        body: { error: 'AI থেকে উত্তর পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।' },
      };
    }

    return { status: 200, body: { reply } };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const message = err instanceof Error ? err.message : '';
    console.error('Gemini API error:', status, message.slice(0, 200));

    if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(message)) {
      return {
        status: 429,
        body: { error: 'আজকের ফ্রি AI ব্যবহারের সীমা শেষ হয়ে গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' },
      };
    }
    if (status === 400 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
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
}
