import { execFile } from 'child_process';
import { randomUUID } from 'crypto';
import { existsSync } from 'fs';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import ffmpegPath from 'ffmpeg-static';
import { env } from '../../config/env';
import { httpError } from '../../utils/http-error.util';

const execFileAsync = promisify(execFile);

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptionResult {
  text: string;
  durationSeconds: number;
  segments: TranscriptSegment[];
}

function getFfmpegBinary(): string | null {
  if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  for (const sysPath of ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg']) {
    if (existsSync(sysPath)) return sysPath;
  }
  return typeof ffmpegPath === 'string' && ffmpegPath.length > 0 ? ffmpegPath : null;
}

function parseDurationFromFfmpegStderr(stderr: string): number {
  const m = stderr.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!m) return 0;
  return Math.round(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
}

async function probeDurationFile(bin: string, filePath: string): Promise<number> {
  try {
    await execFileAsync(bin, ['-i', filePath], { timeout: 15_000 });
    return 0;
  } catch (err: any) {
    return parseDurationFromFfmpegStderr(String(err?.stderr || ''));
  }
}

/**
 * Normaliza o áudio (mono 16kHz MP3 32kbps) e fatia em segmentos de 10 minutos
 * caso a reunião seja longa, mantendo alta qualidade de fala e baixo volume de upload.
 */
export async function preprocessAudioChunks(
  inputBuffer: Buffer,
  originalExt = '.webm',
  trimSilence = true,
): Promise<{
  chunks: Array<{ buffer: Buffer; offsetSeconds: number; fileName: string; mimeType: string }>;
  durationSeconds: number;
}> {
  const bin = getFfmpegBinary();
  if (!bin) {
    return {
      chunks: [
        {
          buffer: inputBuffer,
          offsetSeconds: 0,
          fileName: `audio${originalExt || '.webm'}`,
          mimeType: 'audio/webm',
        },
      ],
      durationSeconds: 0,
    };
  }

  const workDir = path.join(os.tmpdir(), `sunny-stt-${randomUUID().slice(0, 8)}`);
  await fs.mkdir(workDir, { recursive: true });
  const safeExt = /^\.[a-z0-9]{2,5}$/i.test(originalExt) ? originalExt : '.webm';
  const inputFile = path.join(workDir, `input${safeExt}`);
  const normalizedFile = path.join(workDir, 'normalized.mp3');

  try {
    await fs.writeFile(inputFile, inputBuffer);
    const rawDuration = await probeDurationFile(bin, inputFile);

    const audioFilters = trimSilence
      ? 'silenceremove=stop_periods=-1:stop_duration=2.5:stop_threshold=-42dB,loudnorm=I=-16:TP=-1.5:LRA=11'
      : 'loudnorm=I=-16:TP=-1.5:LRA=11';

    await execFileAsync(
      bin,
      [
        '-y',
        '-i',
        inputFile,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-af',
        audioFilters,
        '-b:a',
        '32k',
        normalizedFile,
      ],
      { timeout: 120_000 },
    );

    const processedDuration = (await probeDurationFile(bin, normalizedFile)) || rawDuration;
    const chunkSeconds = 600; // 10 min por chunk (~2.4 MB cada)

    if (processedDuration <= chunkSeconds) {
      const buf = await fs.readFile(normalizedFile);
      return {
        chunks: [{ buffer: buf, offsetSeconds: 0, fileName: 'chunk-0.mp3', mimeType: 'audio/mpeg' }],
        durationSeconds: processedDuration,
      };
    }

    const pattern = path.join(workDir, 'part-%03d.mp3');
    await execFileAsync(
      bin,
      [
        '-y',
        '-i',
        normalizedFile,
        '-f',
        'segment',
        '-segment_time',
        String(chunkSeconds),
        '-c',
        'copy',
        pattern,
      ],
      { timeout: 120_000 },
    );

    const files = (await fs.readdir(workDir))
      .filter((f) => f.startsWith('part-') && f.endsWith('.mp3'))
      .sort();

    const chunks: Array<{ buffer: Buffer; offsetSeconds: number; fileName: string; mimeType: string }> =
      [];
    for (let i = 0; i < files.length; i++) {
      const buf = await fs.readFile(path.join(workDir, files[i]));
      chunks.push({
        buffer: buf,
        offsetSeconds: i * chunkSeconds,
        fileName: files[i],
        mimeType: 'audio/mpeg',
      });
    }

    return { chunks, durationSeconds: processedDuration };
  } catch {
    // Fallback seguro: envia o buffer original caso o áudio já esteja num formato compatível
    return {
      chunks: [
        {
          buffer: inputBuffer,
          offsetSeconds: 0,
          fileName: `audio${safeExt}`,
          mimeType: 'audio/webm',
        },
      ],
      durationSeconds: 0,
    };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function transcribeAudioBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType = 'audio/webm',
  options?: { language?: string; prompt?: string; trimSilence?: boolean },
): Promise<TranscriptionResult> {
  if (!env.ai.sttApiKey) {
    throw httpError(
      503,
      'Chave de transcrição (AI_STT_API_KEY / AI_API_KEY) não configurada no servidor.',
      'AI_STT_NOT_CONFIGURED',
    );
  }

  const ext = path.extname(fileName || '') || (mimeType.includes('ogg') ? '.ogg' : '.webm');
  const { chunks, durationSeconds } = await preprocessAudioChunks(
    buffer,
    ext,
    options?.trimSilence ?? true,
  );

  const allSegments: TranscriptSegment[] = [];
  const textParts: string[] = [];
  let maxEnd = durationSeconds;

  for (const chunk of chunks) {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(chunk.buffer)], { type: chunk.mimeType });
    form.append('file', blob, chunk.fileName);
    form.append('model', env.ai.sttModel);
    form.append('language', options?.language || 'pt');
    form.append('response_format', 'verbose_json');
    if (options?.prompt) {
      form.append('prompt', options.prompt.slice(0, 400));
    }

    const res = await fetch(`${env.ai.sttProviderUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.ai.sttApiKey}`,
      },
      body: form,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw httpError(
        502,
        `Falha na transcrição de áudio (${res.status}): ${errText.slice(0, 220)}`,
        'STT_PROVIDER_ERROR',
      );
    }

    const payload = (await res.json()) as {
      text?: string;
      duration?: number;
      segments?: Array<{ start?: number; end?: number; text?: string }>;
    };

    const chunkText = (payload.text || '').trim();
    if (chunkText) textParts.push(chunkText);

    if (Array.isArray(payload.segments) && payload.segments.length > 0) {
      for (const seg of payload.segments) {
        const clean = (seg.text || '').trim();
        if (!clean) continue;
        const start = Math.max(0, Math.round((Number(seg.start) || 0) + chunk.offsetSeconds));
        const end = Math.max(start, Math.round((Number(seg.end) || 0) + chunk.offsetSeconds));
        if (end > maxEnd) maxEnd = end;
        allSegments.push({ start, end, text: clean });
      }
    } else if (chunkText) {
      const end = Math.round(chunk.offsetSeconds + (Number(payload.duration) || 0));
      if (end > maxEnd) maxEnd = end;
      allSegments.push({ start: chunk.offsetSeconds, end, text: chunkText });
    }
  }

  return {
    text: textParts.join('\n').trim(),
    durationSeconds: maxEnd,
    segments: allSegments,
  };
}

export async function analyzeImageBuffer(
  buffer: Buffer,
  mimeType = 'image/jpeg',
  contextHint = '',
): Promise<string> {
  if (!env.ai.apiKey) {
    throw httpError(503, 'Chave de IA (AI_API_KEY) não configurada no servidor.', 'AI_NOT_CONFIGURED');
  }

  const base64 = buffer.toString('base64');
  const dataUrl = `data:${mimeType};base64,${base64}`;

  const res = await fetch(`${env.ai.providerUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.ai.apiKey}`,
    },
    body: JSON.stringify({
      model: env.ai.model,
      temperature: 0.2,
      max_tokens: 500,
      messages: [
        {
          role: 'system',
          content:
            'Você analisa imagens enviadas por clientes em suporte técnico de sistemas ERP/PDV/Fiscal. Extraia mensagens de erro, códigos, telas e contexto relevante em português de forma clara e objetiva.',
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: contextHint
                ? `Analise esta imagem no contexto: ${contextHint}`
                : 'Descreva o problema, tela, código de erro ou informação técnica presente nesta imagem.',
            },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw httpError(
      502,
      `Falha ao analisar imagem com IA (${res.status}): ${errText.slice(0, 200)}`,
      'AI_VISION_ERROR',
    );
  }

  const payload = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return (payload.choices?.[0]?.message?.content || '').trim();
}

export async function chatCompletionJson<T>(
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 2500,
): Promise<T> {
  if (!env.ai.apiKey) {
    throw httpError(503, 'Chave de IA (AI_API_KEY) não configurada no servidor.', 'AI_NOT_CONFIGURED');
  }

  const res = await fetch(`${env.ai.providerUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.ai.apiKey}`,
    },
    body: JSON.stringify({
      model: env.ai.model,
      temperature: 0.2,
      max_tokens: maxTokens,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw httpError(
      502,
      `Falha na API de IA (${res.status}): ${errText.slice(0, 220)}`,
      'AI_PROVIDER_ERROR',
    );
  }

  const payload = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = (payload.choices?.[0]?.message?.content || '').trim();
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}
