import { procedureGroupOf } from "@lospor/core/procedure-codes"

const tags = (list: unknown): Record<string, unknown>[] =>
  Array.isArray(list) ? list.filter((item): item is Record<string, unknown> => !!item && typeof item === "object") : []

/** What a case list is searched by beyond its text (core's caseMatchesQuery): the operation groups and the ICD-10 codes. */
export function caseSearchKeys(preop: { proceduresJson?: unknown; diagnosesJson?: unknown }): { procedureGroups: string[]; diagnosisCodes: string[] } {
  return {
    procedureGroups: [...new Set(tags(preop.proceduresJson).map(procedureGroupOf).filter((group): group is string => !!group))],
    diagnosisCodes: [...new Set(tags(preop.diagnosesJson).map(tag => tag.code).filter((code): code is string => typeof code === "string" && !!code))],
  }
}
