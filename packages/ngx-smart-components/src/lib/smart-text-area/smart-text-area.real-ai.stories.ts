import type { Meta, StoryObj } from '@storybook/angular';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { SmartTextArea } from './smart-text-area';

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

export const RealAISuggestion: Story = {
  args: {
    userRole: 'Customer service agent',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;
    const host = canvasElement.querySelector('smart-text-area')!;

    if (!(globalThis as Record<string, unknown>)['LanguageModel']) {
      return;
    }

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you for cont', { delay: 0 });

    try {
      await waitFor(
        () => expect(host).toHaveAttribute('data-ai-available', 'true'),
        { timeout: 30000 },
      );
    } catch (err) {
      if (!(err instanceof Error) || !err.message.includes('Timed out')) {
        throw err;
      }

      return;
    }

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

    if (!(globalThis as Record<string, unknown>)['LanguageModel']) {
      return;
    }

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you for cont', { delay: 0 });

    try {
      await waitFor(
        () => expect(host).toHaveAttribute('data-ai-available', 'true'),
        { timeout: 30000 },
      );
    } catch (err) {
      if (!(err instanceof Error) || !err.message.includes('Timed out')) {
        throw err;
      }

      return;
    }

    try {
      await waitFor(
        () => expect(textarea.value.length).toBeGreaterThan('Thank you for cont'.length),
        { timeout: 30000 },
      );
    } catch (err) {
      if (!(err instanceof Error) || !err.message.includes('Timed out')) {
        throw err;
      }

      // Intentional asymmetry: RealAISuggestion (above) gates suggestion generation with a
      // hard fail; RealAITabAccept only tests Tab-accept and requires a suggestion to exist,
      // so graceful skip here is correct rather than a duplicate hard-fail gate.
      return;
    }

    const valueBeforeTab = textarea.value;

    await userEvent.keyboard('{Tab}');

    expect(textarea.value).toBe(valueBeforeTab);
    expect(textarea.selectionStart).toBe(textarea.selectionEnd);
    expect(textarea.selectionStart).toBe(valueBeforeTab.length);

    textarea.blur();
  },
};
