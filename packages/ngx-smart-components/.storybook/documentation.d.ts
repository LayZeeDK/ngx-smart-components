// Provides TypeScript types for the Compodoc-generated documentation.json,
// which is gitignored and only exists after running a Storybook build.
declare module '../documentation.json' {
  const value: Record<string, unknown>;
  export default value;
}
