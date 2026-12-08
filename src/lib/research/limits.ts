/**
 * What one research request may hold in memory.
 *
 * Distribution and benchmark queries read their rows into the API process before counting them. A department's
 * database does not reach these numbers in ordinary use, so they are not a working limit: they are the point past
 * which the request is refused with an answer, instead of the process running out of memory and taking every
 * other request down with it.
 */
export const RESEARCH_MAX_SUMMARY_CASES = 250_000
export const RESEARCH_MAX_DISTRIBUTION_ROWS = 1_000_000

export class ResearchQueryTooLargeError extends Error {
  constructor(readonly limit: number) {
    super(`The query matches more than ${limit} rows; narrow the cohort and try again`)
  }
}
