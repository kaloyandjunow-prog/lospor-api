/**
 * The database could not be asked whether a session still stands (10.18.0). Nothing is let in, but it is not the
 * answer "signed out" either: a 401 made the phone drop its session in the middle of a case for a moment's outage.
 */
export class AuthUnavailableError extends Error {
  readonly code = "AUTH_UNAVAILABLE"
  constructor(cause?: unknown) {
    super("The session could not be checked", { cause })
    this.name = "AuthUnavailableError"
  }
}

const RETRY_AFTER_MS = 150

/** Reads once more after a moment, then says that it could not be read. For reads only. */
export async function readForAuth<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch {
    await new Promise(resolve => setTimeout(resolve, RETRY_AFTER_MS))
    try {
      return await read()
    } catch (error) {
      throw new AuthUnavailableError(error)
    }
  }
}

/** 503, not 401: the apps keep the session and what is waiting to be saved, and try again. */
export const AUTH_UNAVAILABLE_BODY = { error: "Authentication is unavailable", code: "AUTH_UNAVAILABLE" } as const
