# atl.langium

A language server for [ATL](https://eclipse.dev/atl/), ATOL and ATLc, made with
[Langium](https://langium.org), and its [extension for Visual Studio Code](vscode/README.md).

- `langium`: the grammar and the language server
- `vscode`: the extension
- `web`: an editor in the browser

```sh
npm ci
npm run build
npm test --workspace langium
npm run vscode:package   # vscode/atl-vscode.vsix; needs Node.js 22 or later
```

## Release the extension

1. In a merge request, set the version in `vscode/package.json`, run `npm install`, and describe
   the changes in `vscode/CHANGELOG.md`.
2. Once it is merged, push the tag `vX.Y.Z` on `main`. GitLab publishes the extension on
   [Open VSX](https://open-vsx.org/extension/naomod/atl-vscode), and GitHub, which mirrors this repository, on the
   [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=naomod.atl-vscode).
   A job that failed can be run again.

### Setup

Open VSX:

1. Create the namespace with an [access token](https://open-vsx.org/user-settings/tokens):
   `npx ovsx create-namespace naomod`.
2. Protect the tags `v*`, and put the token in the CI/CD variable `OVSX_PAT`, masked and protected.

Visual Studio Marketplace, which only accepts GitHub Actions and Azure Pipelines without a stored token:

1. Create an empty repository on GitHub, and [mirror](https://docs.gitlab.com/user/project/repository/mirror/push/)
   this one to it.
2. On the [page of the publisher](https://marketplace.visualstudio.com/manage) `naomod`, in Trusted Publishing, add a
   policy with the owner and the name of the GitHub repository, and the workflow `publish.yml`.
