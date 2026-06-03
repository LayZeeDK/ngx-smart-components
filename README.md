# ngx-smart-components

An Angular component library with smart, configurable components.

## Install

```sh
npm install ngx-smart-components
```

Peer dependency: `@angular/core ^21.2.0`.

## Usage

Import the standalone component directly:

```ts
import { NgxSmartComponents } from 'ngx-smart-components';

@Component({
  imports: [NgxSmartComponents],
  template: ` <smart-ngx-smart-components [label]="'Hello'" (activated)="onActivated()" /> `,
})
export class AppComponent {
  onActivated() {
    console.log('activated');
  }
}
```

### API

| Member      | Kind   | Type     | Description                                           |
| ----------- | ------ | -------- | ----------------------------------------------------- |
| `label`     | input  | `string` | Label text displayed in the component. Default: `''`. |
| `activated` | output | `void`   | Emitted when the user activates the component.        |

## Browser Built-in AI utilities

The package also exports two helpers for graceful degradation with any Browser Built-in AI API (LanguageModel, Summarizer, Writer, Rewriter, Translator, LanguageDetector):

```ts
import { isModelReady, tryCreateSession } from 'ngx-smart-components';
```

### `isModelReady(availability)`

```ts
function isModelReady(availability: string): boolean
```

Returns `true` only when `availability === 'available'` -- the model is on-device and ready for immediate use. `'downloadable'` and `'downloading'` return `false` because calling `create()` in those states triggers a multi-hour model download as a side effect. Provisioning belongs to the bootstrap script, not UI components.

### `tryCreateSession(ApiGlobal, options?)`

```ts
async function tryCreateSession<TSession, TCreateOptions>(
  ApiGlobal: { availability(options?: TCreateOptions): Promise<string>; create(options?: TCreateOptions): Promise<TSession> } | undefined,
  options?: TCreateOptions,
): Promise<TSession | null>
```

Creates a session if and only if the model is already `'available'`. Returns `null` when the API global is `undefined` (browser does not support the API), or when the model is not yet ready. Use this in Angular components to degrade gracefully without triggering unexpected downloads:

```ts
import { tryCreateSession } from 'ngx-smart-components';

// LanguageModel is a browser global; @types/dom-chromium-ai adds the type declarations
const session = await tryCreateSession(
  typeof LanguageModel !== 'undefined' ? LanguageModel : undefined,
  { expectedInputs: [{ type: 'text' }] },
);

if (session) {
  const result = await session.prompt('Hello');
  session.destroy();
} else {
  // Hide or disable the AI feature
}
```

## Documentation

Run Storybook locally to explore interactive component examples and the full API:

```sh
npm start
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) (c) 2026 Lars Gyrup Brink Nielsen
