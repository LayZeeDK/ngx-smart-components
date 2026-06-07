import type { Meta, StoryObj } from '@storybook/angular';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { SmartTextArea } from './smart-text-area';

type LMAvailabilityCheck = {
  availability(options?: { expectedOutputs?: Array<{ type: string; languages?: string[] }> }): Promise<string>;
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
  return (await lm.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] })) === 'available';
}

export const RealAISuggestion: Story = {
  args: {
    userRole: 'Customer service agent',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;
    const hostEl = canvasElement.querySelector('smart-text-area');
    await expect(hostEl).toBeInTheDocument();

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you for cont', { delay: 0 });
    await expect(textarea.value).toBe('Thank you for cont');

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

    await waitFor(
      () => expect(textarea.value.length).toBeGreaterThan('Thank you for cont'.length),
      { timeout: 30000 },
    );

    textarea.blur();
  },
};

export const RealAITabAccept: Story = {
  args: {
    userRole: 'Customer service agent',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;
    const hostEl = canvasElement.querySelector('smart-text-area');
    await expect(hostEl).toBeInTheDocument();

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you for cont', { delay: 0 });
    await expect(textarea.value).toBe('Thank you for cont');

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

    await waitFor(
      () => expect(textarea.value.length).toBeGreaterThan('Thank you for cont'.length),
      { timeout: 30000 },
    );

    const valueBeforeTab = textarea.value;

    await userEvent.keyboard('{Tab}');

    await expect(textarea.value).toBe(valueBeforeTab);
    await expect(textarea.selectionStart).toBe(textarea.selectionEnd);
    await expect(textarea.selectionStart).toBe(valueBeforeTab.length);

    textarea.blur();
  },
};
