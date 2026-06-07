import type { Meta, StoryObj } from '@storybook/angular';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { SmartTextArea } from './smart-text-area';

type LMAvailabilityCheck = {
  availability(): Promise<string>;
};

const meta: Meta<SmartTextArea> = {
  component: SmartTextArea,
  title: 'SmartTextArea/RealAI',
  tags: ['ai'],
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

  return (await lm.availability()) === 'available';
}

export const RealAISuggestion: Story = {
  args: {
    userRole: 'Customer service agent',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;
    const host = canvasElement.querySelector('smart-text-area')!;

    if (!(await isRealAIAvailable())) {
      return;
    }

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you for cont', { delay: 0 });

    expect(document.activeElement).toBe(textarea);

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
    const host = canvasElement.querySelector('smart-text-area')!;

    if (!(await isRealAIAvailable())) {
      return;
    }

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you for cont', { delay: 0 });

    expect(document.activeElement).toBe(textarea);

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

    expect(textarea.value).toBe(valueBeforeTab);
    expect(textarea.selectionStart).toBe(textarea.selectionEnd);
    expect(textarea.selectionStart).toBe(valueBeforeTab.length);

    textarea.blur();
  },
};
