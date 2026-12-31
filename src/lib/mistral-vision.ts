/**
 * What the image scans (lab report, monitor) share about the models that read them.
 */

/** How long a scan may take. The apps wait a little longer, so the server's own reason is what they show. */
export const VISION_SCAN_TIMEOUT_MS = 60_000

/** Mistral Large 4 always reasons, "high" unless told otherwise, and accepts no "none". */
const REASONING_MODELS: readonly string[] = ["mistral-large-4-0"]

/** Room for the reasoning on top of the answer, in case Mistral counts it against max_tokens. */
const REASONING_TOKENS = 6000

/** The length limit for a scan's answer, and the least reasoning where the model cannot do without it. */
export function visionAnswerLimits(model: string, answerTokens: number): { max_tokens: number; reasoning_effort?: "low" } {
  return REASONING_MODELS.includes(model)
    ? { max_tokens: answerTokens + REASONING_TOKENS, reasoning_effort: "low" }
    : { max_tokens: answerTokens }
}

/**
 * The answer's text. A reasoning model sends a list of chunks instead of a
 * string: its reasoning is left out, only the text chunks are the answer.
 */
export function mistralAnswerText(content: unknown): string {
  if (typeof content === "string") return content
  if (!Array.isArray(content)) return ""
  return content
    .map(chunk => chunk?.type === "text" && typeof chunk.text === "string" ? chunk.text : "")
    .join("")
}
