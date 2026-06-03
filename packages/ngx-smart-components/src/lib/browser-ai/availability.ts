type AIApiGlobal<TSession, TCreateOptions> = {
  availability(options?: TCreateOptions): Promise<string>;
  create(options?: TCreateOptions): Promise<TSession>;
};

type SessionLike = {
  destroy(): void;
};

/**
 * Attempts to create a session using a Browser Built-in AI API global.
 *
 * Returns the session if the API is available, or null if unavailable or
 * unsupported. All components call this before attempting AI-powered features
 * so they can degrade gracefully when the API is missing.
 */
export async function tryCreateSession<TSession extends SessionLike, TCreateOptions>(
  ApiGlobal: AIApiGlobal<TSession, TCreateOptions> | undefined,
  options?: TCreateOptions,
): Promise<TSession | null> {
  if (typeof ApiGlobal === 'undefined') {
    return null;
  }

  const availability = await ApiGlobal.availability(options);

  if (availability === 'unavailable') {
    return null;
  }

  return ApiGlobal.create(options);
}
