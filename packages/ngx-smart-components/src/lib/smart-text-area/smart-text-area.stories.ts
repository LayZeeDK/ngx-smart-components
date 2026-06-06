import type { Meta, StoryObj } from '@storybook/angular';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SmartTextArea } from './smart-text-area';

const meta: Meta<SmartTextArea> = {
  component: SmartTextArea,
  title: 'SmartTextArea',
  tags: ['autodocs', 'ai'],
  render: (args) => ({
    props: args,
    template: `
      <smart-text-area
        [userRole]="userRole"
        [userPhrases]="userPhrases"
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
    const textarea = canvas.getByRole('textbox');

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Thank you for cont', { delay: 50 });

    // In an AI-capable environment, a suggestion may appear within 2 seconds.
    // In a non-capable environment, the textarea should remain functional.
    await waitFor(
      () => {
        expect(textarea).toBeInTheDocument();
        expect(textarea).toBeVisible();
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
    const textarea = canvas.getByRole('textbox');

    await userEvent.click(textarea);
    await userEvent.type(textarea, 'Hey, how are', { delay: 50 });

    await waitFor(
      () => {
        expect(textarea).toBeInTheDocument();
        expect(textarea).toBeVisible();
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
    const textarea = canvas.getByRole('textbox');
    await expect(textarea).toBeInTheDocument();
    await expect(textarea).toBeVisible();
  },
};
