import { allProfiles, seedLocalState, type BrowserProfile } from '@ngx-smart-components/browser-profiles';

export { allProfiles };

type ProvideFn = (key: string, value: unknown) => void;

export function setupInstances(profiles: BrowserProfile[], provide?: ProvideFn): void {
  for (const profile of profiles) {
    seedLocalState(profile);
  }

  provide?.('CI', !!process.env['CI']);
}
