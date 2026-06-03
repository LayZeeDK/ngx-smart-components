import * as fs from 'node:fs';
import * as path from 'node:path';

export const PLAYWRIGHT_DISABLE_FEATURES =
  '--disable-features=Translate,BackForwardCache,AcceptCHFrame,MediaRouter,OptimizationHints';

export const DISABLE_FEATURES_WITHOUT_OPT_HINTS =
  '--disable-features=Translate,BackForwardCache,AcceptCHFrame,MediaRouter';

// Removing PLAYWRIGHT_DISABLE_FEATURES from Playwright defaults is required because it includes
// OptimizationHints which disables the on-device model system entirely. We also remove
// --disable-field-trial-config, --disable-background-networking, and --disable-component-update
// from defaults because they conflict with AI model provisioning on some builds; they are
// re-added to each profile's args array below to maintain equivalent security posture (S2).
export const AI_IGNORE_DEFAULT_ARGS = [
  PLAYWRIGHT_DISABLE_FEATURES,
  '--disable-field-trial-config',
  '--disable-background-networking',
  '--disable-component-update',
];

export interface BrowserProfile {
  name: string;
  channel: string;
  profileDir: string;
  args: string[];
  flags: string[];
}

export const allProfiles: BrowserProfile[] = [
  {
    name: 'chrome-gemini-nano',
    channel: 'chrome-beta',
    profileDir: '.playwright-profiles/chrome-beta',
    args: [
      '--enable-features=OptimizationGuideOnDeviceModel,PromptAPIForGeminiNano',
      DISABLE_FEATURES_WITHOUT_OPT_HINTS,
      '--disable-background-networking',
      '--disable-component-update',
    ],
    flags: ['optimization-guide-on-device-model@1', 'prompt-api-for-gemini-nano@1'],
  },
  {
    name: 'edge-phi4-mini',
    channel: 'msedge-dev',
    profileDir: '.playwright-profiles/msedge-dev',
    args: [
      '--enable-features=AIPromptAPI',
      '--disable-features=OnDeviceModelPerformanceParams',
      DISABLE_FEATURES_WITHOUT_OPT_HINTS,
      '--disable-background-networking',
      '--disable-component-update',
    ],
    flags: [
      'edge-llm-prompt-api-for-phi-mini@1',
      'edge-llm-on-device-model-performance-param@3',
      'edge-llm-on-device-model-debug-logs@1',
    ],
  },
];

export function getLaunchOptions(profile: BrowserProfile) {
  return {
    channel: profile.channel,
    headless: false,
    args: profile.args,
    ignoreDefaultArgs: AI_IGNORE_DEFAULT_ARGS,
    timeout: 60_000,
  };
}

export function seedLocalState(profile: BrowserProfile): void {
  if (!fs.existsSync(profile.profileDir)) {
    fs.mkdirSync(profile.profileDir, { recursive: true });
  }

  const localStatePath = path.join(profile.profileDir, 'Local State');
  const localState: Record<string, unknown> = fs.existsSync(localStatePath)
    ? (JSON.parse(fs.readFileSync(localStatePath, 'utf8')) as Record<string, unknown>)
    : {};

  const browser = (localState['browser'] as Record<string, unknown> | undefined) ?? {};
  browser['enabled_labs_experiments'] = profile.flags;
  localState['browser'] = browser;
  localState['internal_only_uis_enabled'] = true;

  fs.writeFileSync(localStatePath, JSON.stringify(localState, null, 2), 'utf8');
}
