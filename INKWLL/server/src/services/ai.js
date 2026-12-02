import { z } from 'zod';

export const quizItemSchema = z.object({
  question: z.string().trim().min(5, 'Question text is too short'),
  options: z
    .array(z.string().trim().min(1, 'Option cannot be empty'))
    .length(4, 'Each question must have exactly 4 options'),
  answerIndex: z.number().int().min(0).max(3),
});

export const quizSchema = z
  .array(quizItemSchema)
  .length(3, 'Quiz must contain exactly 3 questions');

export class QuizGenerationError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'QuizGenerationError';
    this.statusCode = statusCode;
  }
}

export function stripCodeFences(rawText) {
  if (typeof rawText !== 'string') return '';
  let cleaned = rawText.trim();
  cleaned = cleaned.replace(/^```(?:json|javascript|js)?\s*/i, '');
  cleaned = cleaned.replace(/\s*```$/i, '');
  return cleaned.trim();
}

export function parseAndValidateQuiz(rawText) {
  const cleaned = stripCodeFences(rawText);
  const parsed = JSON.parse(cleaned);
  return quizSchema.parse(parsed);
}

const MAX_CONTENT_CHARS = 4000;

function buildLocalFallbackQuiz(content, title = 'this topic') {
  const cleanLines = String(content)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^[#>*+-]+\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .split(/[\n.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20 && s.length <= 160);

  const fact1 = cleanLines[0] || `Core principles and definitions covered in ${title}`;
  const fact2 = cleanLines[1] || `Key relationships and examples discussed in ${title}`;
  const fact3 = cleanLines[2] || `Primary summary takeaway from ${title}`;
  const subject = title.trim() || 'your study notes';

  return [
    {
      question: `Which statement best reflects a core takeaway from "${subject}"?`,
      options: [
        fact1,
        'This concept applies exclusively to unrelated hardware drivers.',
        'No definitions or structured rules exist for this subject.',
        'The topic contradicts every principle in the study sheet.',
      ],
      answerIndex: 0,
    },
    {
      question: `According to your notes on "${subject}", which detail is accurate?`,
      options: [
        'It requires deleting all prior foundational knowledge first.',
        fact2,
        'It has been deprecated and has zero practical applications.',
        'None of the concepts in these notes can be tested.',
      ],
      answerIndex: 1,
    },
    {
      question: `When reviewing "${subject}" for active recall, which point from your notes stands out?`,
      options: [
        'Only memorize page numbers rather than underlying ideas.',
        'Skip all examples and ignore key terminology.',
        fact3,
        'Avoid connecting concepts across sections.',
      ],
      answerIndex: 2,
    },
  ];
}

export async function generateQuizFromContent(
  content,
  title = '',
  {
    apiKey = process.env.AI_API_KEY || process.env.GEMINI_API_KEY,
    model = process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    fetchImpl = globalThis.fetch,
  } = {}
) {
  const truncatedContent = String(content || '').trim().slice(0, MAX_CONTENT_CHARS);
  if (truncatedContent.length < 20) {
    throw new QuizGenerationError(
      'Please add a bit more study content (at least 20 characters) before generating a quiz.',
      400
    );
  }

  if (!apiKey) {
    if (process.env.ALLOW_DEV_FALLBACK_QUIZ === 'true') {
      return quizSchema.parse(buildLocalFallbackQuiz(truncatedContent, title));
    }
    throw new QuizGenerationError(
      'AI quiz service is not configured on the server (missing AI_API_KEY).',
      503
    );
  }

  const prompt = [
    'Generate exactly 3 multiple-choice study questions from the text below.',
    'Return only JSON: [{"question": string, "options": [4 strings], "answerIndex": 0-3}].',
    'Rules:',
    '- Output strictly a valid JSON array of 3 objects and nothing else.',
    '- Each object must have "question" (string), "options" (array of 4 distinct strings), and "answerIndex" (integer 0, 1, 2, or 3 indicating the correct option).',
    title ? `\nTopic Title: ${title.trim().slice(0, 200)}` : '',
    `\nStudy Notes:\n${truncatedContent}`,
  ]
    .filter(Boolean)
    .join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let lastError = null;

  // Try once, and retry once if the AI response or validation fails
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new Error(`Gemini API responded with HTTP ${response.status}: ${errBody.slice(0, 200)}`);
      }

      const data = await response.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!rawText) {
        throw new Error('Gemini API returned an empty candidate response.');
      }

      return parseAndValidateQuiz(rawText);
    } catch (err) {
      lastError = err;
    }
  }

  console.error('Quiz generation failed after retry:', lastError?.message || lastError);
  throw new QuizGenerationError(
    'Could not generate a valid quiz right now. Please try again in a moment.',
    502
  );
}
