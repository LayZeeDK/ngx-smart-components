import { allProfiles, setupInstances } from './global-setup.shared';

export async function setup(_globalThis: unknown, provide: (key: string, value: unknown) => void): Promise<void> {
  setupInstances(allProfiles, provide);
}
