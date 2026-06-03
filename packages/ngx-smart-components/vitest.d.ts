declare module 'vitest' {
  interface ProvidedContext {
    CI: boolean;
  }
}
