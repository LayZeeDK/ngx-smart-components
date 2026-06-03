type AIApiGlobal<TSession, TCreateOptions> = {
  availability(options?: TCreateOptions): Promise<string>;
  create(options?: TCreateOptions): Promise<TSession>;
};

type SessionLike = {
  destroy(): void;
};

/**
 * Returns true only when the model is ready for immediate use.
 *
 * 'downloadable' and 'downloading' states are not ready -- calling create()
 * in those states triggers a multi-hour model download as a side effect.
 * Provisioning belongs to bootstrap-ai-model.mjs, not UI components.
 */
export function isModelReady(availability: string): boolean {
  // 'available' per WICG Built-in AI Prompt API Availability enum (see SECURITY.md S7)
  return availability === 'available';
}

/**
 * Attempts to create a session using a Browser Built-in AI API global.
 *
 * Returns the session if the API is available (ready for immediate use), or
 * null if unavailable, unsupported, downloadable, or downloading. All
 * components call this before attempting AI-powered features so they can
 * degrade gracefully when the model is not yet ready.
 */
export async function tryCreateSession<TSession extends SessionLike, TCreateOptions>(
  ApiGlobal: AIApiGlobal<TSession, TCreateOptions> | undefined,
  options?: TCreateOptions,
): Promise<TSession | null> {
  if (typeof ApiGlobal === 'undefined') {
    return null;
  }

  const availability = await ApiGlobal.availability(options);

  if (!isModelReady(availability)) {
    return null;
  }

  return ApiGlobal.create(options);
}
