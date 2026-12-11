import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared Gemini API clients (module-scope singletons)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function requireApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in server secrets.',
    });
    return false;
  }
  return true;
}

function getErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) return String(parsed.error.message);
    if (parsed?.message) return String(parsed.message);
  } catch {
    // not JSON
  }
  return raw;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('ECONNRESET');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // 1. Real-time Text Translation (gemini-4-hydrogen)
  app.post('/api/translate-text', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { text, sourceLanguage, targetLanguage, formality = 'standard' } = req.body ?? {};
      if (!text || typeof text !== 'string' || !targetLanguage) {
        res.status(400).json({ error: 'text and targetLanguage are required.' });
        return;
      }

      const sourceInstruction =
        !sourceLanguage || sourceLanguage === 'auto'
          ? 'Auto-detect the source language.'
          : `The source language code is "${sourceLanguage}".`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
        contents: `${sourceInstruction}
Translate the following text into target language code "${targetLanguage}" using a "${formality}" register.
Provide:
- detectedSourceLanguage: ISO 639-1 code of the detected input language
- translatedText: accurate, natural translation in the target script
- pronunciation: phonetic romanization or pronunciation guide for the translated text (empty string if target is English or uses basic Latin script identical to spelling)
- culturalNote: brief 1-sentence traveler context tip if helpful, otherwise empty string.

Text to translate:
${text}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedSourceLanguage: { type: Type.STRING },
              translatedText: { type: Type.STRING },
              pronunciation: { type: Type.STRING },
              culturalNote: { type: Type.STRING },
            },
            required: ['detectedSourceLanguage', 'translatedText', 'pronunciation', 'culturalNote'],
          },
        },
      })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('Text translation error:', err);
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  // 2. Real-time Photo / Camera OCR & Translation (gemini-4-hydrogen multimodal)
  app.post('/api/translate-image', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { imageBase64, mimeType = 'image/jpeg', targetLanguage = 'en' } = req.body ?? {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'imageBase64 is required.' });
        return;
      }

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text: `Inspect this travel photo (menu, sign, label, timetable, or document).
Extract every legible text block/item and translate it accurately into target language code "${targetLanguage}".
For each text region, return:
- id: short unique id like "r1", "r2"
- originalText: exact text visible in the image
- translatedText: natural translation in "${targetLanguage}"
- pronunciation: phonetic guide if helpful for a traveler (or empty string)
- contextNote: brief helpful note (e.g. dish ingredients, allergen warning, direction arrow meaning, price) or empty string
- box_2d: bounding box coordinates [ymin, xmin, ymax, xmax] normalized to 0-1000 integer scale.

Also provide detectedLanguageCode, detectedLanguageName, and a concise 1-sentence summary of what the photo shows.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedLanguageCode: { type: Type.STRING },
              detectedLanguageName: { type: Type.STRING },
              summary: { type: Type.STRING },
              regions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    originalText: { type: Type.STRING },
                    translatedText: { type: Type.STRING },
                    pronunciation: { type: Type.STRING },
                    contextNote: { type: Type.STRING },
                    box_2d: {
                      type: Type.ARRAY,
                      items: { type: Type.INTEGER },
                    },
                  },
                  required: [
                    'id',
                    'originalText',
                    'translatedText',
                    'pronunciation',
                    'contextNote',
                    'box_2d',
                  ],
                },
              },
            },
            required: ['detectedLanguageCode', 'detectedLanguageName', 'summary', 'regions'],
          },
        },
      })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('Image translation error:', err);
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  // 3. Preset Voices Directory (liveAi.voices.list)
  app.get('/api/voices', async (_req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const result = await liveAi.voices.list({
        type: ['prebuilt'],
        page_size: 40,
      });
      res.json({ voices: result.voices ?? [] });
    } catch (err) {
      console.error('List voices error:', err);
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  // 4. Voice Sample Acoustic Analysis for Voice Cloning Persona (gemini-4-hydrogen)
  app.post('/api/voice-profile/analyze', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { audioBase64, mimeType = 'audio/webm', profileName = 'My Cloned Voice' } = req.body ?? {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'audioBase64 is required.' });
        return;
      }

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: `Analyze the speaker's vocal characteristics in this audio sample to build a speech synthesis persona profile named "${profileName}".
Return structured JSON with:
- pitchSummary: e.g. "Warm mid-low baritone" or "Clear bright mezzo-soprano"
- cadenceSummary: e.g. "Measured, relaxed conversational pacing"
- stylePrompt: A concise, rich vocal direction string (15-25 words) describing pitch, warmth, articulation, pace, and energy for TTS voice design.
- recommendedBaseVoice: Choose the single best match from: "Puck", "Charon", "Kore", "Fenrir", "Zephyr", "Aoede".`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pitchSummary: { type: Type.STRING },
              cadenceSummary: { type: Type.STRING },
              stylePrompt: { type: Type.STRING },
              recommendedBaseVoice: { type: Type.STRING },
            },
            required: ['pitchSummary', 'cadenceSummary', 'stylePrompt', 'recommendedBaseVoice'],
          },
        },
      })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('Voice profile analyze error:', err);
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  // 5. Text-to-Speech with Cloned Voice Design or Preset Voice (gemini-3.8-flash-tts / gemini-3.8-flash-lite-tts)
  app.post('/api/tts', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { text, voiceName = 'Zephyr', stylePrompt = '' } = req.body ?? {};
      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'text is required.' });
        return;
      }

      const hasCustomStyle = typeof stylePrompt === 'string' && stylePrompt.trim().length > 0;
      const model = hasCustomStyle ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

      const response = await withRetry(() =>
        ttsAi.models.generateContent({
          model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                ...(hasCustomStyle
                  ? { speechMetadata: { style: stylePrompt.trim() } }
                  : {}),
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: voiceName || 'Zephyr',
              },
            },
          },
        },
      })
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'TTS model returned no audio output.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      console.error('TTS generation error:', err);
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  const server = http.createServer(app);

  // Static / Vite middleware
  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Live Speech-to-Speech Translation WebSocket Bridge (gemini-4-live-translate)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', `http://${request.headers.host}`);
    if (url.pathname === '/ws/live-translate') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosed = false;

    const closeLiveSession = () => {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
    };

    clientWs.on('message', async (raw) => {
      if (isClosed) return;
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === 'start') {
          if (!process.env.GEMINI_API_KEY) {
            clientWs.send(
              JSON.stringify({
                type: 'error',
                message: 'GEMINI_API_KEY is not configured in server secrets.',
              })
            );
            return;
          }

          closeLiveSession();

          const targetLanguageCode: string = msg.targetLanguageCode || 'es';
          const mirrorVoice: boolean = msg.mirrorVoice !== false;
          const voiceName: string | undefined = msg.voiceName;

          liveSession = await liveAi.live.connect({
            model: 'gemini-4-live-translate',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              translationConfig: {
                targetLanguageCode,
                echoTargetLanguage: false,
              },
              ...(!mirrorVoice && voiceName
                ? {
                    speechConfig: {
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName },
                      },
                    },
                  }
                : {}),
            },
            callbacks: {
              onopen: () => {
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'ready',
                      targetLanguageCode,
                    })
                  );
                }
              },
              onmessage: (message: LiveServerMessage) => {
                if (clientWs.readyState !== WebSocket.OPEN) return;
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'inputTranscript',
                      text: content.inputTranscription.text,
                    })
                  );
                }
                if (content?.outputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'outputTranscript',
                      text: content.outputTranscription.text,
                    })
                  );
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    clientWs.send(
                      JSON.stringify({
                        type: 'audio',
                        data: part.inlineData.data,
                      })
                    );
                  }
                }
                if (content?.interrupted) {
                  clientWs.send(JSON.stringify({ type: 'interrupted' }));
                }
                if (content?.turnComplete) {
                  clientWs.send(JSON.stringify({ type: 'turnComplete' }));
                }
              },
              onerror: (err: unknown) => {
                console.error('Gemini Live session error:', err);
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'error',
                      message: getErrorMessage(err),
                    })
                  );
                }
              },
              onclose: () => {
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(JSON.stringify({ type: 'sessionClosed' }));
                }
              },
            },
          });
        } else if (msg.type === 'audio' && liveSession && msg.data) {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.type === 'stop') {
          closeLiveSession();
        }
      } catch (err) {
        console.error('Live WS handler error:', err);
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              type: 'error',
              message: getErrorMessage(err),
            })
          );
        }
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      closeLiveSession();
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Parlance server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
