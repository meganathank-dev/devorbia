
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

let client;

function getGeminiClient() {
  if (!env.GEMINI_API_KEY) {
    throw new Error('Gemini API key is not configured.');
  }

  if (!client) {
    client = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY
    });
  }

  return client;
}

export async function generateGeminiText({
  prompt,
  systemInstruction
}) {
  if (typeof prompt !== 'string' || !prompt.trim()) {
    throw new Error('A valid prompt is required.');
  }

  const response = await getGeminiClient().models.generateContent({
    model: env.GEMINI_MODEL,
    contents: prompt,
    config: {
      ...(systemInstruction
        ? { systemInstruction }
        : {}),
      temperature: 0.2
    }
  });

  const result = response.text?.trim();

  if (!result) {
    throw new Error('Gemini returned an empty response.');
  }

  return result;
}
