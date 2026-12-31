import { describe, expect, it } from "vitest"

import { mistralAnswerText, visionAnswerLimits } from "./mistral-vision"

describe("image scan requests", () => {
  it("asks Large 4 for the least reasoning, with room for it", () => {
    expect(visionAnswerLimits("mistral-large-4-0", 220)).toEqual({ max_tokens: 6220, reasoning_effort: "low" })
  })

  it("sends no reasoning setting to a model that has none", () => {
    expect(visionAnswerLimits("ministral-14b-2512", 220)).toEqual({ max_tokens: 220 })
    expect(visionAnswerLimits("mistral-large-2512", 3000)).toEqual({ max_tokens: 3000 })
  })
})

describe("mistralAnswerText", () => {
  it("reads a plain answer, and the text of a reasoned one without its reasoning", () => {
    expect(mistralAnswerText('{"a":1}')).toBe('{"a":1}')
    expect(mistralAnswerText([
      { type: "thinking", thinking: [{ type: "text", text: '{"a":9}' }] },
      { type: "text", text: '{"a":' },
      { type: "text", text: "1}" },
    ])).toBe('{"a":1}')
  })

  it("is empty for anything else", () => {
    for (const content of [undefined, null, 4, {}, [null, "x", { type: "text" }]]) expect(mistralAnswerText(content)).toBe("")
  })
})
