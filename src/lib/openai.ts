import OpenAI from "openai";

/**
 * Shared OpenAI client. Works with OpenAI or any compatible endpoint
 * (e.g. Grok via xAI, Azure, local proxies) by setting OPENAI_BASE_URL.
 */
export function getOpenAIClient() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is not set. Add it to .env.local (see .env.example)."
    );
  }

  return new OpenAI({
    apiKey,
    baseURL: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
  });
}

export function getModel() {
  return process.env.OPENAI_MODEL || "gpt-4o-mini";
}

export function isLLMConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}
