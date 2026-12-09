import type { NewsEnv } from "../env";

export interface Usage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmRequest {
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  effort: "low" | "medium" | "high";
  /** JSON schema for structured output. */
  jsonSchema?: Record<string, unknown>;
}

export interface LlmResult {
  text: string;
  usage: Usage;
}

export const emptyUsage = (): Usage => ({ calls: 0, inputTokens: 0, outputTokens: 0 });

export function addUsage(a: Usage, b: Usage): Usage {
  return { calls: a.calls + b.calls, inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens };
}

export const isGptOss = (model: string) => /gpt-oss/i.test(model);

/**
 * Request bodies to try in order. gpt-oss takes the Responses shape (`input`, `reasoning.effort`);
 * everything else takes chat completions (`messages`, `reasoning_effort`, `response_format`).
 * The chat body is the fallback for gpt-oss and the plain body is the fallback for structured output.
 */
export function requestBodies(req: LlmRequest): Record<string, unknown>[] {
  const chat: Record<string, unknown> = {
    messages: req.messages,
    max_tokens: req.maxTokens,
    reasoning_effort: req.effort,
  };
  if (req.jsonSchema) chat.response_format = { type: "json_schema", json_schema: req.jsonSchema };
  const plain = { messages: req.messages, max_tokens: req.maxTokens };

  if (isGptOss(req.model)) {
    const responses = { input: req.messages, max_output_tokens: req.maxTokens, reasoning: { effort: req.effort } };
    return [responses, chat, plain];
  }
  return req.jsonSchema ? [chat, plain] : [chat];
}

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function textOfContent(content: unknown): string | null {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const joined = content
      .map((p: Json) => (typeof p === "string" ? p : p?.type === "reasoning" || p?.type === "thinking" ? "" : (p?.text ?? "")))
      .join("");
    return joined || null;
  }
  return null;
}

/** Reads text from the legacy `{ response }`, chat `choices` and Responses `output` shapes. */
export function textOf(result: unknown): string {
  const r = result as Json | string | null;
  if (typeof r === "string") return r;
  const candidates: unknown[] = [
    r?.response,
    r?.choices?.[0]?.message?.content,
    r?.choices?.[0]?.text,
    r?.output_text,
    Array.isArray(r?.output)
      ? r.output
          .filter((o: Json) => o?.type === "message" || (o?.role === "assistant" && o?.type !== "reasoning"))
          .map((o: Json) => textOfContent(o.content) ?? "")
          .join("")
      : null,
  ];
  for (const c of candidates) {
    if (c && typeof c === "object" && !Array.isArray(c)) return JSON.stringify(c);
    const t = textOfContent(c);
    if (t && t.trim()) return t;
  }
  throw new Error("The model returned no text");
}

export function usageOf(result: unknown): Usage {
  const u = (result as Json | null)?.usage ?? {};
  return {
    calls: 1,
    inputTokens: Number(u.prompt_tokens ?? u.input_tokens ?? 0) || 0,
    outputTokens: Number(u.completion_tokens ?? u.output_tokens ?? 0) || 0,
  };
}

interface Runner {
  run(model: string, body: unknown, options?: unknown): Promise<unknown>;
}

export async function callModel(env: NewsEnv, req: LlmRequest): Promise<LlmResult> {
  const ai = env.AI as unknown as Runner;
  let lastError: unknown;
  for (const body of requestBodies(req)) {
    try {
      const result = await ai.run(req.model, body, { gateway: { id: env.AI_GATEWAY_ID } });
      return { text: textOf(result), usage: usageOf(result) };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
