import { isModelReady } from './src/lib/browser-ai/availability';

export {};

declare global {
  var __vitest_warmup_done: boolean | undefined;
}

if (!globalThis.__vitest_warmup_done) {
  globalThis.__vitest_warmup_done = true;

  if (typeof LanguageModel !== 'undefined') {
    try {
      const availability = await LanguageModel.availability();

      if (isModelReady(availability)) {
        const session = await LanguageModel.create();
        await session.prompt('warmup');
        session.destroy();
      }
    } catch (err) {
      console.warn('[browser-warmup] LanguageModel warmup failed:', err);
    }
  }
}
