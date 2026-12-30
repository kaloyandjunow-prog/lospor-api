/**
 * How a Bulgarian ICD-10 name is written on the screen. The NHIS nomenclature gives its category names in capitals and
 * leaves out the space after many commas; the words themselves are never changed.
 */
const KEPT = new Set(["МПС", "HIV"])
const NAMES = new Map([["АЛЦХАЙМЕР", "Алцхаймер"], ["ЕВСТАХИЕВАТА", "Евстахиевата"], ["БАРТОЛИНОВАТА", "Бартолиновата"], ["КУ", "Ку"], ["НЕМПС", "неМПС"]])
const TO_CYRILLIC: Record<string, string> = { A: "А", B: "В", E: "Е", K: "К", M: "М", H: "Н", O: "О", P: "Р", C: "С", T: "Т", X: "Х" }
const TO_LATIN = Object.fromEntries(Object.entries(TO_CYRILLIC).map(([latin, cyrillic]) => [cyrillic, latin]))

/** A word typed in two alphabets ("KОНЮНКТИВАТА") in the one most of its letters are from. */
function oneAlphabet(word: string): string {
  const latin = (word.match(/[A-Z]/g) ?? []).length
  const cyrillic = (word.match(/[А-Я]/g) ?? []).length
  if (latin === 0 || cyrillic === 0) return word
  const table = cyrillic > latin ? TO_CYRILLIC : TO_LATIN
  return [...word].map(letter => table[letter] ?? letter).join("")
}

export function bulgarianIcd10Label(label: string): string {
  const spaced = label.replace(/,(?=\p{L})/gu, ", ").replace(/\s+/g, " ").trim()
  if (!/[А-Я]{4,}/.test(spaced) || spaced !== spaced.toUpperCase()) return spaced
  let latinRun = false
  const written = spaced.replace(/[A-ZА-Я]+|[^A-ZА-Я\s-]+/g, token => {
    if (!/^[A-ZА-Я]+$/.test(token)) { latinRun = false; return token }
    const word = oneAlphabet(token)
    if (/[А-Я]/.test(word)) {
      latinRun = false
      return NAMES.get(word) ?? (KEPT.has(word) ? word : word.toLowerCase())
    }
    if (KEPT.has(word) || /^[IVX]+$/.test(word) || word.length === 1) return word
    if (word === "IN" || word === "SITU") return word.toLowerCase()
    const shown = latinRun ? word.toLowerCase() : word[0] + word.slice(1).toLowerCase()
    latinRun = true
    return shown
  })
  return written.replace(/^(\P{L}*)(\p{L})/u, (_, before: string, first: string) => before + first.toUpperCase())
}
