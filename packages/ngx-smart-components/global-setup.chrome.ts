import { allProfiles, setupInstances } from './global-setup.shared';

export async function setup(_globalThis: unknown, provide: (key: string, value: unknown) => void): Promise<void> {
  setupInstances(
    allProfiles.filter((p) => p.name === 'chrome-gemini-nano'),
    provide,
  );
}
