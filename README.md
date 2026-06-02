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

## Documentation

Run Storybook locally to explore interactive component examples and the full API:

```sh
npm start
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) (c) 2026 Lars Gyrup Brink Nielsen
