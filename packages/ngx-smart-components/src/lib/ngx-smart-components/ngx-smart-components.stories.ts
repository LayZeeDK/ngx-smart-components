import type { Meta, StoryObj } from '@storybook/angular';
import { NgxSmartComponents } from './ngx-smart-components';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<NgxSmartComponents> = {
  component: NgxSmartComponents,
  title: 'NgxSmartComponents',
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj<NgxSmartComponents>;

export const Primary: Story = {
  args: {
    label: 'Hello',
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Hello')).toBeInTheDocument();
  },
};

export const WithActivated: Story = {
  args: {
    label: 'Test',
    activated: fn(),
  },
  render: (args) => ({
    props: args,
    template: `<smart-ngx-smart-components (activated)="activated()" [label]="label"></smart-ngx-smart-components>`,
  }),
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: /activate/i }));
    await expect(args.activated).toHaveBeenCalledTimes(1);
  },
};

export const Heading: Story = {
  args: {},
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText(/NgxSmartComponents works!/gi),
    ).toBeInTheDocument();
  },
};
