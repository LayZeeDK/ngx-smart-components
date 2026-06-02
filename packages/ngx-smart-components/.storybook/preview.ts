import type { Preview } from '@storybook/angular';
import { setCompodocJson } from '@storybook/addon-docs/angular';
import docJson from '../documentation.json';

if (docJson !== null && typeof docJson === 'object') {
  setCompodocJson(docJson);
}

const preview: Preview = {};

export default preview;
