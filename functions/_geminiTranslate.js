const TRANSLATION_MODELS = [
  { model: 'gemini-4-hydrogen', thinkingLevel: 'LOW', maxAttempts: 2 },
  { model: 'gemini-3.1-flash-lite', thinkingLevel: 'MINIMAL', maxAttempts: 2 },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function extractReadableError(rawMessage) {
  const trimmed = String(rawMessage || '').trim();
  const jsonStart = trimmed.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart));
      if (parsed?.error?.message) return String(parsed.error.message);
      if (parsed?.message) return String(parsed.message);
    } catch {
      // ignore invalid JSON
    }
  }
  return trimmed || 'Translation failed';
}

function parseRetryAfterSeconds(rawText) {
  const str = String(rawText || '');
  const hmsMatch = str.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s/i);
  if (hmsMatch) {
    const hours = Number(hmsMatch[1] || 0);
    const mins = Number(hmsMatch[2] || 0);
    const secs = Math.ceil(Number(hmsMatch[3] || 0));
    const total = hours * 3600 + mins * 60 + secs;
    if (total > 0) return total;
  }
  const delayMatch = str.match(/retryDelay["']?\s*:\s*["']?(\d+(?:\.\d+)?)s/i);
  if (delayMatch) {
    const secs = Math.ceil(Number(delayMatch[1]));
    if (secs > 0) return secs;
  }
  return undefined;
}

function classifyHttpError(status, rawText) {
  const readable = extractReadableError(rawText);
  const lower = `${rawText} ${readable}`.toLowerCase();
  const retryAfterSeconds = parseRetryAfterSeconds(rawText);

  if (
    status === 403 ||
    status === 401 ||
    String(rawText).includes('PERMISSION_DENIED') ||
    String(rawText).includes('API_KEY_INVALID') ||
    lower.includes('api key not valid')
  ) {
    return {
      statusCode: status === 403 ? 403 : 400,
      code: 'AUTH_ERROR',
      message: 'Please check your Gemini API key in host environment variables.',
      detail: readable,
    };
  }

  if (
    status === 429 ||
    String(rawText).includes('"code":429') ||
    String(rawText).includes('RESOURCE_EXHAUSTED') ||
    lower.includes('quota')
  ) {
    return {
      statusCode: 429,
      code: 'QUOTA_EXHAUSTED',
      message:
        'Free tier AI translation quota has been exceeded. Please select a billing-enabled Gemini API key or try again later.',
      detail: readable,
      retryAfterSeconds,
    };
  }

  if (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    status === 500 ||
    String(rawText).includes('"code":503') ||
    String(rawText).includes('UNAVAILABLE') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily unavailable') ||
    lower.includes('service unavailable') ||
    lower.includes('try again later') ||
    lower.includes('deadline expired') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('abort')
  ) {
    return {
      statusCode: 503,
      code: 'MODEL_UNAVAILABLE',
      message:
        'The AI translation model is currently experiencing high demand. Please try again in a few moments.',
      detail: readable,
      retryAfterSeconds: retryAfterSeconds ?? 3,
    };
  }

  return {
    statusCode: status >= 400 && status < 600 ? status : 500,
    code: 'API_ERROR',
    message: readable,
    detail: readable,
  };
}

async function callGeminiWithFallback(apiKey, buildPayload, validateParsed) {
  let lastParsedError = {
    statusCode: 500,
    code: 'API_ERROR',
    message: 'Translation failed',
  };
  let quotaParsedError = null;

  for (let i = 0; i < TRANSLATION_MODELS.length; i++) {
    const { model, thinkingLevel, maxAttempts } = TRANSLATION_MODELS[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const body = buildPayload(thinkingLevel);
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'aistudio-build',
          },
          body: JSON.stringify(body),
          signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(20000) : undefined,
        });

        const text = await res.text();
        if (res.ok) {
          const data = JSON.parse(text);
          const candidateText =
            data?.candidates?.[0]?.content?.parts
              ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
              .join('') || '';
          const cleanJson = candidateText
            .trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '');
          if (!cleanJson) {
            throw Object.assign(new Error('Empty response from translation model'), {
              statusCode: 503,
              code: 'MODEL_UNAVAILABLE',
            });
          }
          let parsedJson;
          try {
            parsedJson = JSON.parse(cleanJson);
          } catch {
            throw Object.assign(new Error('Malformed JSON from translation model'), {
              statusCode: 503,
              code: 'MODEL_UNAVAILABLE',
            });
          }
          if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
            throw Object.assign(new Error('Invalid JSON object from translation model'), {
              statusCode: 503,
              code: 'MODEL_UNAVAILABLE',
            });
          }
          if (typeof validateParsed === 'function') {
            validateParsed(parsedJson);
          }
          return parsedJson;
        }

        const parsed = classifyHttpError(res.status, text);
        lastParsedError = parsed;

        if (parsed.code === 'AUTH_ERROR') {
          throw parsed;
        }

        if (parsed.code === 'QUOTA_EXHAUSTED') {
          if (!quotaParsedError) quotaParsedError = parsed;
          if (
            attempt === 1 &&
            parsed.retryAfterSeconds &&
            parsed.retryAfterSeconds > 0 &&
            parsed.retryAfterSeconds <= 6
          ) {
            await sleep(parsed.retryAfterSeconds * 1000 + 250);
            continue;
          }
          break;
        }

        if (parsed.code === 'MODEL_UNAVAILABLE') {
          if (attempt < maxAttempts) {
            const backoffMs = Math.min(2000, 650 * Math.pow(2, attempt - 1));
            await sleep(backoffMs);
            continue;
          }
          break;
        }

        throw parsed;
      } catch (err) {
        if (err && typeof err === 'object' && 'statusCode' in err && 'code' in err) {
          if (err.code === 'AUTH_ERROR' || err.code === 'API_ERROR') {
            throw err;
          }
          lastParsedError = err;
          if (err.code === 'MODEL_UNAVAILABLE' && attempt < maxAttempts) {
            await sleep(650 * attempt);
            continue;
          }
        } else {
          lastParsedError = {
            statusCode: 503,
            code: 'MODEL_UNAVAILABLE',
            message: err instanceof Error ? err.message : 'Network error calling Gemini API',
          };
          if (attempt < maxAttempts) {
            await sleep(750 * attempt);
            continue;
          }
        }
      }
    }
  }

  throw quotaParsedError || lastParsedError;
}

const ALL_TRANSLATABLE_FIELDS = [
  'name',
  'desc',
  'fullText',
  'additionalNotes',
  'eraName',
  'eraPeriod',
  'year',
  'century',
  'region',
  'imageCaption',
  'imagesCaptions',
];

export async function handleTranslateFactRequest(request, env) {
  try {
    const apiKey = env?.GEMINI_API_KEY;
    if (!apiKey) {
      return jsonResponse(
        {
          error:
            'GEMINI_API_KEY is not configured on this host. Add GEMINI_API_KEY in Cloudflare Workers/Pages Environment Variables & Secrets.',
          code: 'MISSING_HOST_API_KEY',
        },
        503
      );
    }

    const body = await request.json().catch(() => null);
    const fact = body?.fact;
    const targetLanguage = body?.targetLanguage === 'ckb' ? 'ckb' : 'en';

    if (!fact || !fact.name) {
      return jsonResponse({ error: 'Missing required fact object with name.' }, 400);
    }

    const validFieldSet = new Set(ALL_TRANSLATABLE_FIELDS);
    const requestedFieldsRaw = Array.isArray(body?.fieldsToTranslate)
      ? body.fieldsToTranslate.filter((f) => typeof f === 'string' && validFieldSet.has(f))
      : [];
    const requestedFields =
      requestedFieldsRaw.length > 0 ? Array.from(new Set(requestedFieldsRaw)) : ALL_TRANSLATABLE_FIELDS;
    const isPartial = requestedFields.length < ALL_TRANSLATABLE_FIELDS.length;

    const extraCaptions = Array.isArray(fact.images)
      ? fact.images.map((img) => (typeof img?.caption === 'string' ? img.caption : ''))
      : [];

    const activeFieldsToCall = requestedFields.filter((fieldKey) => {
      if (fieldKey === 'imagesCaptions') {
        return extraCaptions.some((c) => c.trim().length > 0);
      }
      const val = fact[fieldKey];
      return typeof val === 'string' && val.trim().length > 0;
    });

    if (activeFieldsToCall.length === 0) {
      const emptyTranslated = {};
      for (const fieldKey of requestedFields) {
        emptyTranslated[fieldKey] = fieldKey === 'imagesCaptions' ? extraCaptions.map(() => '') : '';
      }
      return jsonResponse({
        translated: emptyTranslated,
        meta: { notesExcluded: false },
      });
    }

    const activeSet = new Set(activeFieldsToCall);
    const targetLangLabel =
      targetLanguage === 'ckb' ? 'Central Kurdish (Sorani / کوردی سۆرانی)' : 'English';

    const fieldInputs = {
      name: `<FIELD name="name">${fact.name || ''}</FIELD>`,
      desc: `<FIELD name="desc">${fact.desc || ''}</FIELD>`,
      fullText: `<FIELD name="fullText">${fact.fullText || ''}</FIELD>`,
      additionalNotes: `<FIELD name="additionalNotes">${fact.additionalNotes || ''}</FIELD>`,
      eraName: `<FIELD name="eraName">${fact.eraName || ''}</FIELD>`,
      eraPeriod: `<FIELD name="eraPeriod">${fact.eraPeriod || ''}</FIELD>`,
      year: `<FIELD name="year">${fact.year || ''}</FIELD>`,
      century: `<FIELD name="century">${fact.century || ''}</FIELD>`,
      region: `<FIELD name="region">${fact.region || ''}</FIELD>`,
      imageCaption: `<FIELD name="imageCaption">${fact.imageCaption || ''}</FIELD>`,
      imagesCaptions: `<FIELD name="imagesCaptions">${JSON.stringify(extraCaptions)}</FIELD>`,
    };

    const contextLines = [];
    if (isPartial || !activeSet.has('name')) {
      contextLines.push('Topic reference (DO NOT output unless requested as a <FIELD>):');
      if (!activeSet.has('name') && fact.name) {
        contextLines.push(`<CONTEXT name="topicName">${fact.name}</CONTEXT>`);
      }
      if (activeSet.has('additionalNotes') && !activeSet.has('fullText') && fact.fullText) {
        contextLines.push(`<CONTEXT name="topicFullText">${fact.fullText}</CONTEXT>`);
      }
    }

    const structuredInput = [
      `Translate EACH <FIELD> below independently and strictly into ${targetLangLabel}.`,
      'NEVER mix content from one field into another field, NEVER pull information from memory about a different topic, and NEVER alter the subject.',
      ...contextLines,
      '',
      ...activeFieldsToCall.map((fieldKey) => fieldInputs[fieldKey]),
    ].join('\n');

    const systemInstruction =
      targetLanguage === 'ckb'
        ? [
            'You are an expert academic historian and strict translator specializing in Kurdish, Mesopotamian, Zagros, and Middle Eastern history.',
            'Translate the provided English historical encyclopedia fields into clear, accurate, eloquent Central Kurdish (Sorani / کوردی سۆرانی).',
            'CRITICAL RULES:',
            '1. STRICT 1-TO-1 FIELD FIDELITY: Each output field MUST be a faithful Central Kurdish (Sorani) translation of ONLY its corresponding <FIELD> input. Never invent facts, never insert details from external memory, and never bleed text from one field into another.',
            '2. SUBJECT COHERENCE CHECK ON additionalNotes (when additionalNotes is requested): Check whether the <FIELD name="additionalNotes"> text genuinely belongs to the same historical person, place, dynasty, or event as the topic name/context. If additionalNotes is empty, set notesCoherentWithTopic=true and notesDetectedOtherSubject="". If additionalNotes is unmistakably pasted by mistake from a completely different, unrelated historical subject, set notesCoherentWithTopic=false, put the short name of that unrelated subject in notesDetectedOtherSubject, and set additionalNotes to "" in the output.',
            '3. Convert Western digits (0123456789) into Kurdish/Eastern numerals (٠١٢٣٤٥٦٧٨٩) in Kurdish date/number strings where natural.',
            '4. Convert "BCE" / "BC" to "پ.ز" (پێش زایین) and "CE" / "AD" to "ز" (زایینی). Format centuries naturally in Kurdish Sorani (e.g., "سەدەی ١٢ی زایینی", "سەدەی ٧ی پ.ز"). For extreme prehistoric times older than 4000 BCE (such as "Paleolithic / Prehistoric Era" or 70,000 - 30,000 BCE), format century naturally as "سەردەمی بەردین / پێش‌مێژوو".',
            '5. Use established Kurdish historical orthography for cities and dynasties (e.g., هەولێر، سلێمانی، ئامەد، ئەردەڵان، بابان، سۆران، بادینان، بۆتان، ماد، حەسەنوەیهی، مەروانی، شەدادی، ئەیوبی، ئەشکەوتی شانەدەر).',
            '6. For imagesCaptions (when requested), return an array of the exact same length as the input imagesCaptions array, translating each non-empty caption in exact order and preserving empty strings as "".',
          ].join('\n')
        : [
            'You are an expert academic historian and strict translator specializing in Kurdish, Mesopotamian, Zagros, and Middle Eastern history.',
            'Translate the provided Central Kurdish (Sorani) historical encyclopedia fields into clear, accurate, scholarly English.',
            'CRITICAL RULES:',
            '1. STRICT 1-TO-1 FIELD FIDELITY: Each output field MUST be a faithful English translation of ONLY its corresponding <FIELD> input. Never invent facts, never insert details from external memory, and never bleed text from one field into another.',
            '2. SUBJECT COHERENCE CHECK ON additionalNotes (when additionalNotes is requested): Check whether the <FIELD name="additionalNotes"> text genuinely belongs to the same historical person, place, dynasty, or event as the topic name/context. If additionalNotes is empty, set notesCoherentWithTopic=true and notesDetectedOtherSubject="". If additionalNotes is unmistakably pasted by mistake from a completely different, unrelated historical subject (e.g., discussing Emir Daysam of Azerbaijan when the entry is Shanidar Cave, or discussing poet Besarani when the entry is an Ardalan governor), set notesCoherentWithTopic=false, put the short English name of that unrelated subject in notesDetectedOtherSubject, and set additionalNotes to "" in the output.',
            '3. Convert Kurdish/Eastern numerals (٠١٢٣٤٥٦٧٨٩) into standard Western Arabic numerals (0123456789).',
            '4. Convert "پ.ز" / "پێش زایین" to "BCE" and "ز" / "زایینی" to "CE". Format centuries naturally (e.g., "12th Century CE", "7th Century BCE"). For extreme prehistoric times older than 4000 BCE (such as 70,000 - 30,000 BCE or "سەدەی ٧٠٠ی پێش زایین"), format century naturally as "Paleolithic / Prehistoric Era" instead of "700th Century BCE".',
            '5. Use established English historical orthography for Kurdish entities and cities (e.g. Erbil, Sulaymaniyah, Amed / Diyarbakir, Ardalan, Baban, Soran, Badinan, Bohtan, Medes, Hasanwayhids, Marwanids, Shaddadids, Ayyubids, Shanidar Cave).',
            '6. For imagesCaptions (when requested), return an array of the exact same length as the input imagesCaptions array, translating each non-empty caption in exact order and preserving empty strings as "".',
          ].join('\n');

    const allSchemaProperties = {
      name: { type: 'STRING' },
      desc: { type: 'STRING' },
      fullText: { type: 'STRING' },
      additionalNotes: { type: 'STRING' },
      eraName: { type: 'STRING' },
      eraPeriod: { type: 'STRING' },
      year: { type: 'STRING' },
      century: { type: 'STRING' },
      region: { type: 'STRING' },
      imageCaption: { type: 'STRING' },
      imagesCaptions: {
        type: 'ARRAY',
        items: { type: 'STRING' },
      },
    };

    const schemaProperties = {};
    const requiredFields = [];
    for (const fieldKey of activeFieldsToCall) {
      schemaProperties[fieldKey] = allSchemaProperties[fieldKey];
      requiredFields.push(fieldKey);
    }
    if (activeSet.has('additionalNotes')) {
      schemaProperties.notesCoherentWithTopic = { type: 'BOOLEAN' };
      schemaProperties.notesDetectedOtherSubject = { type: 'STRING' };
      requiredFields.push('notesCoherentWithTopic', 'notesDetectedOtherSubject');
    }

    const parsed = await callGeminiWithFallback(
      apiKey,
      (thinkingLevel) => ({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: structuredInput }],
          },
        ],
        generationConfig: {
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: schemaProperties,
            required: requiredFields,
          },
        },
      }),
      (data) => {
        const notesCoherent = data.notesCoherentWithTopic !== false;
        for (const fieldKey of activeFieldsToCall) {
          if (fieldKey === 'imagesCaptions') {
            if (!Array.isArray(data.imagesCaptions)) {
              throw Object.assign(new Error('Missing imagesCaptions array'), {
                statusCode: 503,
                code: 'MODEL_UNAVAILABLE',
              });
            }
            continue;
          }
          if (fieldKey === 'additionalNotes' && !notesCoherent) continue;
          const outVal = typeof data[fieldKey] === 'string' ? data[fieldKey].trim() : '';
          if (!outVal) {
            throw Object.assign(new Error(`Empty translation for field "${fieldKey}"`), {
              statusCode: 503,
              code: 'MODEL_UNAVAILABLE',
            });
          }
        }
      }
    );

    const notesExcluded =
      activeSet.has('additionalNotes') &&
      parsed.notesCoherentWithTopic === false;

    const translated = {};
    for (const fieldKey of requestedFields) {
      if (!activeSet.has(fieldKey)) {
        translated[fieldKey] = fieldKey === 'imagesCaptions' ? extraCaptions.map(() => '') : '';
      } else if (fieldKey === 'additionalNotes') {
        translated.additionalNotes = notesExcluded ? '' : parsed.additionalNotes;
      } else {
        translated[fieldKey] = parsed[fieldKey];
      }
    }

    return jsonResponse({
      translated,
      meta: {
        notesExcluded,
        notesMismatchSubject: notesExcluded
          ? String(parsed.notesDetectedOtherSubject || '').trim()
          : undefined,
      },
    });
  } catch (err) {
    const status = err?.statusCode || 500;
    return jsonResponse(
      {
        error: err?.message || 'Translation failed',
        code: err?.code || 'API_ERROR',
        ...(err?.detail ? { detail: err.detail } : {}),
        ...(err?.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
      },
      status
    );
  }
}

export async function handleTranslateCollectionRequest(request, env) {
  try {
    const apiKey = env?.GEMINI_API_KEY;
    if (!apiKey) {
      return jsonResponse(
        {
          error:
            'GEMINI_API_KEY is not configured on this host. Add GEMINI_API_KEY in Cloudflare Environment Variables & Secrets.',
          code: 'MISSING_HOST_API_KEY',
        },
        503
      );
    }

    const body = await request.json().catch(() => null);
    const name = body?.name;
    const description = body?.description;
    const targetLang = body?.targetLanguage === 'ckb' ? 'ckb' : 'en';
    if (!name || !String(name).trim()) {
      return jsonResponse({ error: 'Missing collection name.' }, 400);
    }

    const hasDesc = Boolean(description && String(description).trim());
    const instructionText =
      targetLang === 'ckb'
        ? 'Translate this English historical category/collection name and short description into concise, accurate Central Kurdish (Sorani / کوردی سۆرانی).'
        : 'Translate this Kurdish Sorani historical category/collection name and short description into concise, accurate English.';

    const parsed = await callGeminiWithFallback(
      apiKey,
      (thinkingLevel) => ({
        systemInstruction: {
          parts: [
            {
              text: instructionText,
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: JSON.stringify(
                  hasDesc
                    ? { name: String(name).trim(), description: String(description).trim() }
                    : { name: String(name).trim() }
                ),
              },
            ],
          },
        ],
        generationConfig: {
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: hasDesc
              ? {
                  name: { type: 'STRING' },
                  description: { type: 'STRING' },
                }
              : {
                  name: { type: 'STRING' },
                },
            required: hasDesc ? ['name', 'description'] : ['name'],
          },
        },
      }),
      (data) => {
        if (typeof data.name !== 'string' || !data.name.trim()) {
          throw Object.assign(new Error('Empty collection name in translation'), {
            statusCode: 503,
            code: 'MODEL_UNAVAILABLE',
          });
        }
      }
    );

    return jsonResponse({
      translated: {
        name: String(parsed.name || '').trim(),
        description: hasDesc && typeof parsed.description === 'string' ? parsed.description.trim() : '',
      },
    });
  } catch (err) {
    const status = err?.statusCode || 500;
    return jsonResponse(
      {
        error: err?.message || 'Collection translation failed',
        code: err?.code || 'API_ERROR',
        ...(err?.detail ? { detail: err.detail } : {}),
        ...(err?.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
      },
      status
    );
  }
}
