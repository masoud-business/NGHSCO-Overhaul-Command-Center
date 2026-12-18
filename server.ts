import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_NEYRIZ_OPEN_METEO_URL,
  buildDeterministicNeyrizForecast,
  mapOpenMeteoJsonToPayload,
} from './src/utils/weatherForecast.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Allowlisted Iranian OpenAI-compatible AI gateway hosts (SSRF protection)
const ALLOWED_IRAN_HOSTS = new Set([
  'api.avalai.ir',
  'api.gapgpt.app',
  'ai.liara.ir',
  'api.metisai.ir',
]);

type ProviderId = 'gemini' | 'deepseek' | 'qwen' | 'iran_gateway' | 'local_ollama';

const PROVIDER_MODELS: Record<ProviderId, string[]> = {
  gemini: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
  qwen: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
  iran_gateway: ['gpt-4o-mini', 'deepseek-chat', 'qwen-plus', 'gemini-2.5-flash'],
  local_ollama: ['qwen2.5:14b', 'deepseek-r1:14b', 'llama3.1:8b', 'mistral:7b'],
};

function validateIranGatewayUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_IRAN_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    const base = parsed.origin + parsed.pathname.replace(/\/+$/, '');
    return `${base}/chat/completions`;
  } catch {
    return null;
  }
}

function validateLocalLlmEnvUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const base = parsed.origin + parsed.pathname.replace(/\/+$/, '');
    return base.endsWith('/chat/completions') ? base : `${base}/v1/chat/completions`;
  } catch {
    return null;
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callOpenAiCompatible(
  endpoint: string,
  apiKey: string | undefined,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    const bodyText = await resp.text();
    if (!resp.ok) {
      throw new Error(`خطای سرویس هوش مصنوعی (کد ${resp.status}): ${bodyText.slice(0, 220)}`);
    }
    const json = JSON.parse(bodyText) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('پاسخ معتبری از مدل انتخاب‌شده دریافت نشد.');
    }
    return content;
  } finally {
    clearTimeout(timeout);
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health & Provider status endpoint (never leaks secrets)
  app.get('/api/ai/providers', (_req, res) => {
    const geminiReady = Boolean(
      process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    const deepseekReady = Boolean(process.env.DEEPSEEK_API_KEY?.trim());
    const qwenReady = Boolean(process.env.QWEN_API_KEY?.trim());
    const iranReady = Boolean(
      process.env.IRAN_AI_API_KEY?.trim() && validateIranGatewayUrl(process.env.IRAN_AI_BASE_URL)
    );
    const localReady = Boolean(validateLocalLlmEnvUrl(process.env.LOCAL_LLM_BASE_URL));

    res.json({
      providers: [
        {
          id: 'gemini',
          name: 'Gemini AI (پیش‌فرض سرور)',
          region: 'بین‌المللی (مدیریت‌شده در سرور)',
          configured: geminiReady,
          models: PROVIDER_MODELS.gemini,
          envHint: 'GEMINI_API_KEY',
          offlineResilient: false,
        },
        {
          id: 'deepseek',
          name: 'DeepSeek API (چینی)',
          region: 'چین — DeepSeek Official',
          configured: deepseekReady,
          models: PROVIDER_MODELS.deepseek,
          envHint: 'DEEPSEEK_API_KEY',
          offlineResilient: false,
        },
        {
          id: 'qwen',
          name: 'Qwen / Alibaba DashScope (چینی)',
          region: 'چین — Alibaba Cloud',
          configured: qwenReady,
          models: PROVIDER_MODELS.qwen,
          envHint: 'QWEN_API_KEY',
          offlineResilient: false,
        },
        {
          id: 'iran_gateway',
          name: 'درگاه هوش مصنوعی داخلی ایران (AvalAI / GapGPT / Liara)',
          region: 'داخلی ایران — مقاوم در برابر محدودیت بین‌الملل',
          configured: iranReady,
          models: PROVIDER_MODELS.iran_gateway,
          envHint: 'IRAN_AI_API_KEY + IRAN_AI_BASE_URL',
          offlineResilient: true,
        },
        {
          id: 'local_ollama',
          name: 'سرور محلی اینترانت کارخانه (Ollama / vLLM)',
          region: 'شبکه داخلی NGHSCO — ۱۰۰٪ مقاوم در قطعی سراسری اینترنت',
          configured: localReady,
          models: PROVIDER_MODELS.local_ollama,
          envHint: 'LOCAL_LLM_BASE_URL',
          offlineResilient: true,
        },
      ],
    });
  });

  // Real server-side connection test route (uses only server process.env; zero browser secrets)
  app.post('/api/ai/test', async (req, res) => {
    const started = Date.now();
    try {
      const { provider } = (req.body ?? {}) as { provider?: string };
      const validProviders: ProviderId[] = [
        'gemini',
        'deepseek',
        'qwen',
        'iran_gateway',
        'local_ollama',
      ];
      if (!provider || !validProviders.includes(provider as ProviderId)) {
        res.status(400).json({ ok: false, message: 'سرویس‌دهنده انتخاب‌شده معتبر نیست.' });
        return;
      }
      const typedProvider = provider as ProviderId;
      const testModel = PROVIDER_MODELS[typedProvider][0];

      if (typedProvider === 'gemini') {
        const ai = getGeminiClient();
        if (!ai) {
          res.status(503).json({
            ok: false,
            message: 'متغیر GEMINI_API_KEY در تنظیمات Secrets سرور ثبت نشده است.',
          });
          return;
        }
        const ping = await ai.models.generateContent({
          model: testModel,
          contents: 'فقط عدد 1 را برگردان.',
        });
        res.json({
          ok: Boolean(ping.text),
          provider: typedProvider,
          model: testModel,
          latencyMs: Date.now() - started,
          message: `اتصال به ${testModel} با موفقیت تایید شد.`,
        });
        return;
      }

      if (typedProvider === 'deepseek') {
        const key = process.env.DEEPSEEK_API_KEY?.trim();
        if (!key) {
          res.status(503).json({
            ok: false,
            message: 'متغیر DEEPSEEK_API_KEY روی سرور تنظیم نشده است.',
          });
          return;
        }
        await callOpenAiCompatible(
          'https://api.deepseek.com/v1/chat/completions',
          key,
          testModel,
          'Return OK only.',
          'Ping'
        );
        res.json({
          ok: true,
          provider: typedProvider,
          model: testModel,
          latencyMs: Date.now() - started,
          message: `اتصال به DeepSeek (${testModel}) برقرار است.`,
        });
        return;
      }

      if (typedProvider === 'qwen') {
        const key = process.env.QWEN_API_KEY?.trim();
        if (!key) {
          res.status(503).json({
            ok: false,
            message: 'متغیر QWEN_API_KEY روی سرور تنظیم نشده است.',
          });
          return;
        }
        await callOpenAiCompatible(
          'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
          key,
          testModel,
          'Return OK only.',
          'Ping'
        );
        res.json({
          ok: true,
          provider: typedProvider,
          model: testModel,
          latencyMs: Date.now() - started,
          message: `اتصال به Qwen (${testModel}) برقرار است.`,
        });
        return;
      }

      if (typedProvider === 'iran_gateway') {
        const key = process.env.IRAN_AI_API_KEY?.trim();
        const endpoint = validateIranGatewayUrl(process.env.IRAN_AI_BASE_URL);
        if (!key || !endpoint) {
          res.status(503).json({
            ok: false,
            message:
              'متغیرهای IRAN_AI_API_KEY و IRAN_AI_BASE_URL مجاز (مانند https://api.avalai.ir/v1) روی سرور کامل نیستند.',
          });
          return;
        }
        await callOpenAiCompatible(endpoint, key, testModel, 'Return OK only.', 'Ping');
        res.json({
          ok: true,
          provider: typedProvider,
          model: testModel,
          latencyMs: Date.now() - started,
          message: `اتصال به درگاه داخلی ایران (${testModel}) تایید شد.`,
        });
        return;
      }

      const localEndpoint = validateLocalLlmEnvUrl(process.env.LOCAL_LLM_BASE_URL);
      if (!localEndpoint) {
        res.status(503).json({
          ok: false,
          message: 'متغیر LOCAL_LLM_BASE_URL روی سرور تنظیم نشده است.',
        });
        return;
      }
      const localModel = process.env.LOCAL_LLM_MODEL?.trim() || testModel;
      await callOpenAiCompatible(localEndpoint, undefined, localModel, 'Return OK only.', 'Ping');
      res.json({
        ok: true,
        provider: typedProvider,
        model: localModel,
        latencyMs: Date.now() - started,
        message: `اتصال به سرور محلی (${localModel}) تایید شد.`,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        latencyMs: Date.now() - started,
        message:
          err instanceof Error
            ? err.message
            : 'خطا در برقراری ارتباط با سرویس‌دهنده هوش مصنوعی.',
      });
    }
  });

  // Multi-provider AI analysis route
  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const { provider, model, analysisType, contextSummary, customQuestion } = (req.body ?? {}) as {
        provider?: string;
        model?: string;
        analysisType?: string;
        contextSummary?: string;
        customQuestion?: string;
      };

      const validProviders: ProviderId[] = [
        'gemini',
        'deepseek',
        'qwen',
        'iran_gateway',
        'local_ollama',
      ];
      if (!provider || !validProviders.includes(provider as ProviderId)) {
        res.status(400).json({ error: 'ارائه‌دهنده هوش مصنوعی انتخاب‌شده معتبر نیست.' });
        return;
      }

      const typedProvider = provider as ProviderId;
      const allowedModels = PROVIDER_MODELS[typedProvider];
      const selectedModel =
        model && allowedModels.includes(model) ? model : allowedModels[0];

      const safeContext = String(contextSummary ?? '').slice(0, 14000);
      const safeQuestion = String(customQuestion ?? '').slice(0, 1500);
      const safeType = String(analysisType ?? 'executive_audit').slice(0, 80);

      if (!safeContext.trim()) {
        res.status(400).json({ error: 'داده‌های خلاصه اورهال برای تحلیل ارسال نشده است.' });
        return;
      }

      const systemPrompt = [
        'شما یک تیم تخصصی ارشد شامل معمار کنترل پروژه تعمیرات اساسی (STO/Turnaround)، متخصص واحد احیای مستقیم (تکنولوژی PERED)، آنالیزور ارشد هوش تجاری (BI) و معمار ارشد فرانت‌اند و UI/UX هستید.',
        'تمام پاسخ‌ها را به زبان فارسی دقیق، ساختاریافته، اجرایی و مبتنی بر اعداد واقعی داده‌های ارسال‌شده ارائه دهید.',
        'از کلی‌گویی پرهیز کرده و برای هر تحلیل، اعداد کلیدی، گلوگاه دقیق، ریسک زمانی و ۳ تا ۵ اقدام اصلاحی فوری با مسئول پیشنهادی ارائه کنید.',
      ].join('\n');

      const focusPromptMap: Record<string, string> = {
        executive_audit:
          'یک ممیزی جامع مدیریتی (Executive STO Audit) از وضعیت اورهال انجام دهید: ارزیابی SPI و انحراف، ریسک اتمام به موقع، مقایسه عملکرد ۴ گرایش و ۳ ناحیه، و ۳ تصمیم فوری برای مدیرعامل.',
        bottleneck_recovery:
          'تحلیل ریشه‌ای گلوگاه‌های فنی (وال‌اسکیل کوره، نسوزکاری، اسکرابرها و فعالیت‌های با بیشترین انحراف) و ارائه برنامه جبرانی فشرده ۴۸ ساعته (Crash Plan).',
        manpower_productivity:
          'تحلیل دقیق بهره‌وری نیروی انسانی و پیمانکاران (نسبت نفر-ساعت به نفر-روز)، شناسایی کمبود یا مازاد نیرو و راهکار افزایش بازده شیفت شب.',
        uiux_bi_review:
          'به عنوان متخصص BI و UI/UX، ساختار نمودارها، جریان هماهنگی اورهال و کیفیت گزارش‌دهی فعلی را نقد سختگیرانه کرده و ۵ پیشنهاد ملموس برای ارتقای تصمیم‌گیری مدیریتی ارائه دهید.',
        custom: safeQuestion || 'تحلیل جامع وضعیت فعلی اورهال را ارائه دهید.',
      };

      const userPrompt = [
        `حوزه تحلیل درخواستی: ${focusPromptMap[safeType] ?? focusPromptMap.executive_audit}`,
        safeQuestion && safeType !== 'custom' ? `سوال تکمیلی کاربر: ${safeQuestion}` : '',
        '--- داده‌های زنده اورهال NGHSCO (واحد احیای مستقیم PERED) ---',
        safeContext,
      ]
        .filter(Boolean)
        .join('\n\n');

      let outputText = '';

      if (typedProvider === 'gemini') {
        const ai = getGeminiClient();
        if (!ai) {
          res.status(503).json({
            error:
              'کلید GEMINI_API_KEY روی سرور تنظیم نشده است. لطفاً در بخش Settings > Secrets کلید را بررسی کنید یا از موتور تحلیل آفلاین استفاده نمایید.',
          });
          return;
        }
        const response = await ai.models.generateContent({
          model: selectedModel,
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
          },
        });
        outputText = response.text?.trim() ?? '';
        if (!outputText) {
          res.status(502).json({ error: 'پاسخ خالی از مدل Gemini دریافت شد.' });
          return;
        }
      } else if (typedProvider === 'deepseek') {
        const key = process.env.DEEPSEEK_API_KEY?.trim();
        if (!key) {
          res.status(503).json({
            error:
              'متغیر محیطی DEEPSEEK_API_KEY روی سرور تنظیم نشده است. پس از افزودن کلید DeepSeek در Secrets سرور، این ارائه‌دهنده فعال می‌شود.',
          });
          return;
        }
        outputText = await callOpenAiCompatible(
          'https://api.deepseek.com/v1/chat/completions',
          key,
          selectedModel,
          systemPrompt,
          userPrompt
        );
      } else if (typedProvider === 'qwen') {
        const key = process.env.QWEN_API_KEY?.trim();
        if (!key) {
          res.status(503).json({
            error:
              'متغیر محیطی QWEN_API_KEY روی سرور تنظیم نشده است. پس از افزودن کلید Alibaba DashScope (Qwen) در Secrets سرور فعال خواهد شد.',
          });
          return;
        }
        outputText = await callOpenAiCompatible(
          'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
          key,
          selectedModel,
          systemPrompt,
          userPrompt
        );
      } else if (typedProvider === 'iran_gateway') {
        const key = process.env.IRAN_AI_API_KEY?.trim();
        const endpoint = validateIranGatewayUrl(process.env.IRAN_AI_BASE_URL);
        if (!key || !endpoint) {
          res.status(503).json({
            error:
              'تنظیمات درگاه داخلی ایران (IRAN_AI_API_KEY و IRAN_AI_BASE_URL مجاز مانند api.avalai.ir) روی سرور کامل نیست.',
          });
          return;
        }
        outputText = await callOpenAiCompatible(
          endpoint,
          key,
          selectedModel,
          systemPrompt,
          userPrompt
        );
      } else if (typedProvider === 'local_ollama') {
        const endpoint = validateLocalLlmEnvUrl(process.env.LOCAL_LLM_BASE_URL);
        if (!endpoint) {
          res.status(503).json({
            error:
              'آدرس سرور محلی اینترانت کارخانه (LOCAL_LLM_BASE_URL مانند سرور Ollama داخلی) روی سرور تنظیم نشده است. برای استفاده بدون اینترنت می‌توانید از دکمه «تحلیل مهندسی آفلاین» استفاده کنید.',
          });
          return;
        }
        const localModel = process.env.LOCAL_LLM_MODEL?.trim() || selectedModel;
        outputText = await callOpenAiCompatible(
          endpoint,
          undefined,
          localModel,
          systemPrompt,
          userPrompt
        );
      }

      res.json({
        provider: typedProvider,
        model: selectedModel,
        generatedAt: new Date().toISOString(),
        analysis: outputText,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'خطای غیرمنتظره در برقراری ارتباط با مدل هوش مصنوعی.';
      res.status(502).json({ error: msg });
    }
  });

  // Structured AI Insights route via @google/genai Interactions API
  app.post('/api/ai/overhaul-insights', async (req, res) => {
    try {
      const {
        mode,
        targetCount,
        lang,
        currentReportDay,
        reportDateJalali,
        candidates,
      } = (req.body ?? {}) as {
        mode?: 'key_activities' | 'upcoming_critical';
        targetCount?: number;
        lang?: 'fa' | 'en';
        currentReportDay?: number;
        reportDateJalali?: string;
        candidates?: Array<Record<string, unknown>>;
      };

      if (mode !== 'key_activities' && mode !== 'upcoming_critical') {
        res.status(400).json({ error: 'حالت تحلیل درخواستی معتبر نیست.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            lang === 'en'
              ? 'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.'
              : 'کلید GEMINI_API_KEY روی سرور تنظیم نشده است. لطفاً در بخش Settings > Secrets کلید را بررسی کنید.',
        });
        return;
      }

      const safeCandidates = Array.isArray(candidates) ? candidates.slice(0, 45) : [];
      if (safeCandidates.length === 0) {
        res.status(400).json({
          error:
            lang === 'en'
              ? 'No active or critical tasks were provided for AI analysis.'
              : 'هیچ فعالیت فعال یا بحرانی برای تحلیل هوشمند ارسال نشده است.',
        });
        return;
      }

      const desiredCount = targetCount === 5 ? 5 : 10;
      const outputLang = lang === 'en' ? 'English' : 'Persian (Farsi)';

      if (mode === 'key_activities') {
        const schema = {
          type: 'object',
          properties: {
            activities: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  linkedTaskId: { type: 'string' },
                  title: { type: 'string' },
                  progressPct: { type: 'number' },
                  reason: { type: 'string' },
                },
                required: ['linkedTaskId', 'title', 'progressPct', 'reason'],
              },
            },
          },
          required: ['activities'],
        };

        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          system_instruction: [
            'You are a senior STO Turnaround Planning Lead for NGHSCO PERED Direct Reduction Plant.',
            `Select the exact top ${desiredCount} most critical, highest man-hour, and currently active work packages from the provided candidate list.`,
            `Write concise executive titles (maximum 55 characters) and a short 1-sentence reason in ${outputLang}.`,
            'Use the exact linkedTaskId and realistic progressPct from the candidates.',
          ].join(' '),
          input: JSON.stringify({
            currentReportDay: currentReportDay ?? 1,
            reportDateJalali: reportDateJalali ?? '',
            targetCount: desiredCount,
            candidates: safeCandidates,
          }),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
        });

        const rawJson = interaction.output_text?.trim() || '{}';
        const parsed = JSON.parse(rawJson) as {
          activities?: Array<{
            linkedTaskId: string;
            title: string;
            progressPct: number;
            reason: string;
          }>;
        };
        const list = Array.isArray(parsed.activities) ? parsed.activities.slice(0, desiredCount) : [];
        if (list.length === 0) {
          res.status(502).json({
            error:
              lang === 'en'
                ? 'Empty structured list returned by Gemini.'
                : 'پاسخ ساختاریافته خالی از مدل هوش مصنوعی دریافت شد.',
          });
          return;
        }
        res.json({ mode, model: 'gemini-4-hydrogen', activities: list });
        return;
      }

      const criticalSchema = {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                wbs: { type: 'string' },
                title: { type: 'string' },
                urgency: { type: 'string' },
                riskReason: { type: 'string' },
                recommendedAction: { type: 'string' },
                owner: { type: 'string' },
              },
              required: ['wbs', 'title', 'urgency', 'riskReason', 'recommendedAction', 'owner'],
            },
          },
        },
        required: ['summary', 'items'],
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: [
          'You are a senior STO Turnaround & Critical Path Risk Engineer for NGHSCO PERED DRI plant.',
          `Analyze the upcoming critical and near-critical activities and respond in ${outputLang}.`,
          'Identify bottlenecks, float depletion risks, overdue/near-deadline items, and actionable field mitigations for the next 72 hours.',
          'Keep urgency as one of: بحرانی فوری / در آستانه بحرانی / پایش ویژه (or Critical / Near-Critical / Watchlist if English).',
        ].join(' '),
        input: JSON.stringify({
          currentReportDay: currentReportDay ?? 1,
          reportDateJalali: reportDateJalali ?? '',
          upcomingCandidates: safeCandidates,
        }),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: criticalSchema,
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson) as {
        summary?: string;
        items?: Array<{
          wbs: string;
          title: string;
          urgency: string;
          riskReason: string;
          recommendedAction: string;
          owner: string;
        }>;
      };
      if (!parsed.summary && (!parsed.items || parsed.items.length === 0)) {
        res.status(502).json({
          error:
            lang === 'en'
              ? 'Empty structured analysis returned by Gemini.'
              : 'تحلیل ساختاریافته خالی از مدل دریافت شد.',
        });
        return;
      }
      res.json({
        mode,
        model: 'gemini-4-hydrogen',
        summary: parsed.summary ?? '',
        items: Array.isArray(parsed.items) ? parsed.items : [],
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `خطا در فراخوانی Gemini API: ${err.message}`
            : 'خطا در تحلیل هوشمند فعالیت‌ها.',
      });
    }
  });

  // Live Neyriz weather & end-of-project forecast endpoint
  app.get('/api/weather/neyriz', async (req, res) => {
    const startJalali =
      typeof req.query.start === 'string' && req.query.start.trim()
        ? req.query.start.trim()
        : '1405/09/18';
    const rawDays = Number(req.query.days || 22);
    const totalDays = Number.isFinite(rawDays) ? Math.max(1, Math.min(60, Math.round(rawDays))) : 22;
    const rawCustomUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';

    let targetUrl = DEFAULT_NEYRIZ_OPEN_METEO_URL;
    let sourceLabel = 'Open-Meteo لایو (ایستگاه نی‌ریز — ۱۶۱۰ متر)';
    let sourceKind: 'open-meteo-live' | 'custom-link' = 'open-meteo-live';

    if (rawCustomUrl) {
      try {
        const parsed = new URL(rawCustomUrl);
        const host = parsed.hostname.toLowerCase();
        const isPrivate =
          host === 'localhost' ||
          host === '127.0.0.1' ||
          host === '::1' ||
          host.startsWith('10.') ||
          host.startsWith('192.168.') ||
          host.startsWith('169.254.') ||
          /^172\.(1[6-9]|2\d|3[01])\./.test(host);
        if (parsed.protocol === 'https:' && !isPrivate) {
          targetUrl = parsed.toString();
          sourceLabel = `لینک سفارشی هواشناسی (${host})`;
          sourceKind = 'custom-link';
        }
      } catch {
        // Fallback silently to default Neyriz station URL
      }
    }

    try {
      const weatherResp = await fetch(targetUrl, { signal: AbortSignal.timeout(8500) });
      if (weatherResp.ok) {
        const json = (await weatherResp.json()) as Record<string, unknown>;
        if (json && typeof json === 'object' && 'daily' in json) {
          res.json(
            mapOpenMeteoJsonToPayload(
              json,
              startJalali,
              totalDays,
              sourceLabel,
              targetUrl,
              sourceKind
            )
          );
          return;
        }
      }
    } catch {
      // Fallback to deterministic Neyriz seasonal forecast below
    }

    res.json(buildDeterministicNeyrizForecast(startJalali, totalDays));
  });

  let portableBuildPromise: Promise<void> | null = null;

  const getNewestSourceMtime = (dirPath: string): number => {
    let newest = 0;
    if (!fs.existsSync(dirPath)) return newest;
    const stat = fs.statSync(dirPath);
    if (!stat.isDirectory()) return stat.mtimeMs;
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'dist-portable') {
        continue;
      }
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        newest = Math.max(newest, getNewestSourceMtime(full));
      } else {
        newest = Math.max(newest, fs.statSync(full).mtimeMs);
      }
    }
    return newest;
  };

  // Self-contained single-file portable offline desktop bundle (zero IT installation required)
  app.get('/api/portable-app', async (_req, res) => {
    try {
      const portableHtml = path.resolve(__dirname, 'dist-portable', 'index.html');
      const portableMtime = fs.existsSync(portableHtml) ? fs.statSync(portableHtml).mtimeMs : 0;
      const latestSourceMtime = Math.max(
        getNewestSourceMtime(path.resolve(__dirname, 'src')),
        getNewestSourceMtime(path.resolve(__dirname, 'index.html')),
        getNewestSourceMtime(path.resolve(__dirname, 'vite.config.portable.ts')),
        getNewestSourceMtime(path.resolve(__dirname, 'package.json'))
      );

      if (!portableMtime || (!isProduction && latestSourceMtime > portableMtime)) {
        if (!portableBuildPromise) {
          portableBuildPromise = (async () => {
            const prevNodeEnv = process.env.NODE_ENV;
            process.env.NODE_ENV = 'production';
            try {
              const { build } = await import('vite');
              await build({
                configFile: path.resolve(__dirname, 'vite.config.portable.ts'),
                mode: 'production',
                logLevel: 'silent',
              });
            } finally {
              process.env.NODE_ENV = prevNodeEnv;
              portableBuildPromise = null;
            }
          })();
        }
        await portableBuildPromise;
      }
      if (!fs.existsSync(portableHtml)) {
        res.status(503).json({
          error: 'نسخه پرتابل آفلاین هنوز ساخته نشده است. لطفاً پس از اجرای npm run build دوباره تلاش کنید.',
        });
        return;
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="NGHSCO-Overhaul-Command-Center-Offline.html"'
      );
      res.sendFile(portableHtml);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? `خطا در آماده‌سازی فایل پرتابل آفلاین: ${err.message}`
            : 'خطا در آماده‌سازی فایل پرتابل آفلاین.',
      });
    }
  });

  const httpServer = http.createServer(app);
  const enableHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
  const disableHmr = !enableHmr || Boolean(process.env.APP_URL);

  if (!isProduction) {
    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`
export class ErrorOverlay extends HTMLElement { constructor(err) { super(); this.err = err; } }
if (typeof customElements !== 'undefined' && !customElements.get('vite-error-overlay')) {
  customElements.define('vite-error-overlay', ErrorOverlay);
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(id) { return id; }
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
`);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: disableHmr ? false : true,
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`NGHSCO Overhaul Command Center running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
