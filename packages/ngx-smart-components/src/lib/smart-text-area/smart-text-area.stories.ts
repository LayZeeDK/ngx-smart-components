import { MediaMatcher } from '@angular/cdk/layout';
import { moduleMetadata, type Meta, type StoryObj } from '@storybook/angular';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { SmartTextArea } from './smart-text-area';

function createMockLanguageModel(suggestion: string) {
  return {
    availability: async () => 'available',
    create: async () => ({
      prompt: async (
        _input: string,
        options?: { signal?: AbortSignal },
      ): Promise<string> => {
        if (options?.signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        return `OK:[${suggestion}]END_INSERTION`;
      },
      destroy: () => undefined,
    }),
  };
}

function createMockMediaMatcher(coarse: boolean) {
  return {
    matchMedia: () => ({
      matches: coarse,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  };
}

const meta: Meta<SmartTextArea> = {
  component: SmartTextArea,
  title: 'SmartTextArea',
  tags: ['autodocs', 'ai'],
  args: {
    value: '',
  },
  async beforeEach() {
    (globalThis as Record<string, unknown>)['LanguageModel'] = createMockLanguageModel(
      ' for your help',
    );

    return () => {
      delete (globalThis as Record<string, unknown>)['LanguageModel'];
    };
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

export const CustomerServiceAgent: Story = {
  args: {
    userRole: 'Customer service agent',
    userPhrases: [
      'Thank you for contacting us',
      'I will look into that for you',
      'I apologize for the inconvenience',
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;
    const hostEl = canvasElement.querySelector('smart-text-area');
    await expect(hostEl).toBeInTheDocument();
    const host = hostEl as HTMLElement;

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you for cont', { delay: 0 });

    await waitFor(
      () => {
        expect(host).toHaveAttribute('data-ai-available', 'true');
        expect(textarea.value).toContain(' for your help');
      },
      { timeout: 2000 },
    );
  },
};

export const CasualFriend: Story = {
  args: {
    userRole: 'Casual friend texting',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;
    const hostEl = canvasElement.querySelector('smart-text-area');
    await expect(hostEl).toBeInTheDocument();
    const host = hostEl as HTMLElement;

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Hey, how are', { delay: 0 });

    await waitFor(
      () => {
        expect(host).toHaveAttribute('data-ai-available', 'true');
        expect(textarea.value).toContain(' for your help');
      },
      { timeout: 2000 },
    );
  },
};

export const EmptyState: Story = {
  args: {
    userRole: 'Writer',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;
    const hostEl = canvasElement.querySelector('smart-text-area');
    await expect(hostEl).toBeInTheDocument();
    const host = hostEl as HTMLElement;

    await expect(textarea).toBeInTheDocument();
    await expect(textarea.value).toBe('');
    await expect(
      canvasElement.querySelector('.smart-textarea-suggestion-overlay'),
    ).toBeNull();
    await expect(host).toHaveAttribute('data-ai-available', 'false');
  },
};

export const TabAccept: Story = {
  args: { userRole: 'Customer service agent' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you', { delay: 0 });

    await waitFor(
      () => expect(textarea.value).toContain(' for your help'),
      { timeout: 2000 },
    );

    await userEvent.keyboard('{Tab}');

    await expect(textarea.value).toBe('Thank you for your help');
    await expect(textarea.selectionStart).toBe(textarea.value.length);
    await expect(textarea.selectionStart).toBe(textarea.selectionEnd);

    // Blur cancels the 350ms debounce that handleKeyUp(Tab) starts once suggestion
    // clears -- requestSuggestion's focus guard does not block a focused textarea.
    textarea.blur();
  },
};

export const CharAdvance: Story = {
  args: { userRole: 'Customer service agent' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you', { delay: 0 });

    await waitFor(
      () => expect(textarea.value).toContain(' for your help'),
      { timeout: 2000 },
    );

    // Space is the first char of ' for your help'; onKeyDown advances:
    // value += ' ', suggestion = 'for your help'.
    await userEvent.keyboard('{Space}');

    await waitFor(() => {
      expect(textarea.value).toContain('for your help');
      // Ghost text still active: selection spans the remaining suggestion.
      expect(textarea.selectionStart).toBeLessThan(textarea.selectionEnd!);
    }, { timeout: 2000 });

    // Blur for defensive consistency: if the suggestion were ever sliced to
    // empty, handleKeyUp would arm a debounce -- blur cancels it.
    textarea.blur();
  },
};

export const Dismiss: Story = {
  args: { userRole: 'Customer service agent' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you', { delay: 0 });

    await waitFor(
      () => expect(textarea.value).toContain(' for your help'),
      { timeout: 2000 },
    );

    // Escape: ' for your help'.startsWith('Escape') = false -> dismissSuggestion().
    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(textarea.value).toBe('Thank you');
      expect(textarea.selectionStart).toBe(textarea.selectionEnd);
    }, { timeout: 2000 });

    // Blur cancels the 350ms debounce that handleKeyUp(Escape) starts once
    // suggestion clears -- same pattern as TabAccept.
    textarea.blur();
  },
};

export const OverlayMode: Story = {
  args: { userRole: 'Customer service agent' },
  decorators: [
    moduleMetadata({
      providers: [
        { provide: MediaMatcher, useValue: createMockMediaMatcher(true) },
      ],
    }),
  ],
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;

    await step('Type and wait for overlay', async () => {
      await userEvent.click(textarea);
      await userEvent.type(textarea, 'Thank you', { delay: 0 });

      // In overlay mode: textarea holds only user text; overlay div shows suggestion.
      await waitFor(
        () => {
          const overlay = canvasElement.querySelector(
            '.smart-textarea-suggestion-overlay',
          );
          expect(overlay).not.toBeNull();
          expect(overlay!.textContent).toContain('for your help');
          expect(textarea.value).toBe('Thank you');
        },
        { timeout: 2000 },
      );
    });

    await step('Click overlay to accept', async () => {
      // Click overlay to accept suggestion. acceptSuggestion calls event.preventDefault()
      // to keep textarea focused, so execCommand inserts at caret position 9 (end of 'Thank you').
      const overlay = canvasElement.querySelector(
        '.smart-textarea-suggestion-overlay',
      )!;
      await userEvent.click(overlay);
    });

    await step('Assert acceptance', async () => {
      await waitFor(
        () => {
          expect(textarea.value).toBe('Thank you for your help');
          expect(
            canvasElement.querySelector('.smart-textarea-suggestion-overlay'),
          ).toBeNull();
        },
        { timeout: 2000 },
      );
    });
  },
};

export const OnInputClear: Story = {
  args: { userRole: 'Customer service agent' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textarea = canvas.getByRole('textbox') as HTMLTextAreaElement;

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you', { delay: 0 });

    await waitFor(
      () => expect(textarea.value).toContain(' for your help'),
      { timeout: 2000 },
    );

    // Simulate speech-to-text / autofill: browser sets textarea value directly
    // and fires an input event without keyboard events. Exercises onInput() which
    // clears stale ghost text (smart-text-area.ts:234-236).
    textarea.value = 'Speech-to-text result';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));

    await waitFor(() => {
      expect(textarea.value).toBe('Speech-to-text result');
      expect(textarea.selectionStart).toBe(textarea.selectionEnd);
    }, { timeout: 2000 });
  },
};
