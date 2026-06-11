import type { Meta, StoryObj } from '@storybook/angular';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { SmartTextArea } from './smart-text-area';

type LMAvailabilityCheck = {
  availability(options?: {
    expectedOutputs?: Array<{ type: string; languages?: string[] }>;
  }): Promise<string>;
};

const meta: Meta<SmartTextArea> = {
  component: SmartTextArea,
  title: 'SmartTextArea/RealAI',
  tags: ['ai'],
  args: {
    value: '',
  },
  render: (args) => ({
    props: args,
    template: `
      <smart-text-area
        [userRole]="userRole"
        [userPhrases]="userPhrases"
        [(value)]="value"
        style="display: block; max-width: 600px; padding: 16px;"
      ></smart-text-area>
    `,
  }),
};
export default meta;

type Story = StoryObj<SmartTextArea>;

// Skip gracefully when LanguageModel is absent (jsdom) or model is not yet
// downloaded ('downloadable'/'downloading'). Returns true only when the
// on-device model is ready for immediate use.
async function isRealAIAvailable(): Promise<boolean> {
  const lm = (globalThis as Record<string, unknown>)['LanguageModel'] as
    | LMAvailabilityCheck
    | undefined;

  if (!lm) {
    return false;
  }

  // 'en' is supported by both Chrome (English, Spanish, Japanese) and Edge (de, en, es, fr, ja).
  return (
    (await lm.availability({
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    })) === 'available'
  );
}

// Mirrors the .NET Smart Components SmartTextArea "Basic" sample (HR administrator).
// The agent types the START of a declarative sentence they are authoring, and the
// model completes THEIR OWN sentence -- e.g. "Full-time employees have" ->
// " 28 days paid vacation per year, ...". This is the use case the real model
// handles well: a declarative phrase-starter that matches a userPhrase. A
// conversational opener ("Thank you for") instead invites the instruct-tuned model
// to reply ("you're welcome!"), so it is deliberately avoided.
const USER_ROLE = 'HR administrator replying to an employee enquiry';
const USER_PHRASES = [
  'Thankyou for your message.',
  'Full-time employees have 28 days paid vacation per year.',
  'Full details about the vacation policy can be found at https://example.com/policies/vacation',
  'If you have further questions, you can always email us at hr@example.com or ask your manager.',
  'Could you provide further details about NEED_INFO',
];
const TYPED_PREFIX = 'Full-time employees have';

export const RealAISuggestion: Story = {
  args: {
    userRole: USER_ROLE,
    userPhrases: USER_PHRASES,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;
    const hostEl = canvasElement.querySelector('smart-text-area');
    await expect(hostEl).toBeInTheDocument();

    await userEvent.click(textarea);
    await userEvent.type(textarea, TYPED_PREFIX, { delay: 0 });
    await expect(textarea.value).toBe(TYPED_PREFIX);

    if (!(await isRealAIAvailable())) {
      console.info('SmartTextArea RealAI: skipping, no AI model available');
      textarea.blur();
      return;
    }

    const host = hostEl as HTMLElement;
    await expect(document.activeElement).toBe(textarea);

    // The component creates a real on-device session: data-ai-available flips true.
    await waitFor(
      () => expect(host).toHaveAttribute('data-ai-available', 'true'),
      { timeout: 30000 },
    );

    // A real Aion completion is appended as inline ghost text, growing the value.
    await waitFor(
      () => expect(textarea.value.length).toBeGreaterThan(TYPED_PREFIX.length),
      { timeout: 30000 },
    );

    // The ghost text is a real, non-empty suggestion beginning with the typed prefix.
    await expect(textarea.value.startsWith(TYPED_PREFIX)).toBe(true);

    textarea.blur();
  },
};

export const RealAITabAccept: Story = {
  args: {
    userRole: USER_ROLE,
    userPhrases: USER_PHRASES,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;
    const hostEl = canvasElement.querySelector('smart-text-area');
    await expect(hostEl).toBeInTheDocument();

    await userEvent.click(textarea);
    await userEvent.type(textarea, TYPED_PREFIX, { delay: 0 });
    await expect(textarea.value).toBe(TYPED_PREFIX);

    if (!(await isRealAIAvailable())) {
      console.info('SmartTextArea RealAI: skipping, no AI model available');
      textarea.blur();
      return;
    }

    const host = hostEl as HTMLElement;
    await expect(document.activeElement).toBe(textarea);

    await waitFor(
      () => expect(host).toHaveAttribute('data-ai-available', 'true'),
      { timeout: 30000 },
    );

    // Wait for the real Aion ghost text to be appended inline.
    await waitFor(
      () => expect(textarea.value.length).toBeGreaterThan(TYPED_PREFIX.length),
      { timeout: 30000 },
    );

    // In inline mode the ghost text is already part of textarea.value; accepting via
    // Tab commits it without changing the string and collapses the caret to the end.
    const valueBeforeTab = textarea.value;

    await userEvent.keyboard('{Tab}');

    await expect(textarea.value).toBe(valueBeforeTab);
    await expect(textarea.selectionStart).toBe(textarea.selectionEnd);
    await expect(textarea.selectionStart).toBe(valueBeforeTab.length);

    textarea.blur();
  },
};
