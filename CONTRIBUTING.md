# Contributing

> **Documentation map**
>
> - [docs/development.md](docs/development.md) -- full setup, Nx targets, Storybook workflows, design decisions
> - [README.md](README.md) -- install and usage overview

Thank you for your interest in contributing to `ngx-smart-components`.

## Code of conduct

Please read and follow the [Code of Conduct](CODE_OF_CONDUCT.md). All participants are expected to uphold it.

## Ways to contribute

- **Report a bug** -- open a [GitHub issue](https://github.com/LayZeeDK/ngx-smart-components/issues/new) with a minimal reproduction.
- **Improve documentation** -- fix typos, clarify explanations, add examples. Documentation PRs are always welcome.
- **Submit a code contribution** -- open an issue first to discuss the change, then submit a PR referencing the issue.

## Development setup

Requirements: Node.js >= 24, npm >= 10.

```sh
git clone https://github.com/LayZeeDK/ngx-smart-components.git
cd ngx-smart-components
npm install
```

See [docs/development.md](docs/development.md) for the full reference: Nx targets, Storybook dev/build/test workflows, and design decisions.

## Commit conventions

This project uses [Conventional Commits](https://www.conventionalcommits.org/). The format is required because `nx release` reads commit messages to generate the changelog and determine the version bump automatically.

```
<type>(<scope>): <short description>

[optional body]

[optional footers]
```

Common types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`. For a full list with examples see [docs/development.md -- Commit conventions](docs/development.md#commit-conventions).

Commit messages not following this convention will be requested to change during review.

## Pull request process

1. Branch from `main`.
2. Reference the related issue in the PR description.
3. Before requesting review, verify that affected targets pass:
   ```sh
   npx nx affected -t test lint
   ```
   Browser AI tests (`test-chrome`, `test-edge`) require Chrome Beta and Edge Dev with pre-warmed models -- see [Browser AI test setup](docs/development.md#browser-ai-test-setup) in `docs/development.md` before running them locally.
4. Keep PRs focused -- one logical change per PR.
5. Story tests must pass:
   ```sh
   npm run test-static-storybook
   ```

PRs that introduce new component behaviour should include a corresponding story update.

## Coding style

Formatting and linting are automated:

- **Prettier** (config: [`.prettierrc`](.prettierrc)) -- run `npx prettier --write .` to format.
- **ESLint** (config: [`eslint.config.mjs`](eslint.config.mjs)) -- run `npm run lint` to check.

There is no separate style guide; the automated tools enforce all conventions.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
