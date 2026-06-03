import { allProfiles, setupInstances } from './global-setup.shared';

interface RunnerContext {
  provide: (key: string, value: unknown) => void;
}

export async function setup(runner: RunnerContext): Promise<void> {
  setupInstances(
    allProfiles.filter((p) => p.name === 'chrome-gemini-nano'),
    runner,
  );
}
