import { allProfiles, seedLocalState, type BrowserProfile } from '@ngx-smart-components/browser-profiles';

export { allProfiles };

interface RunnerContext {
  provide: (key: string, value: unknown) => void;
}

export function setupInstances(profiles: BrowserProfile[], runner?: RunnerContext): void {
  for (const profile of profiles) {
    seedLocalState(profile);
  }

  runner?.provide('CI', !!process.env['CI']);
}
