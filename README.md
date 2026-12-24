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
2. Once it is merged, push the tag `vX.Y.Z` on `main`. The CI publishes the extension to the
   [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=naomod.atl-vscode) and to
   [Open VSX](https://open-vsx.org/extension/naomod/atl-vscode). A job that failed can be run again.

### Credentials

CI/CD variables of the project. Make the tokens masked and protected, and protect the tags `v*`:
only the pipelines of protected tags get protected variables.

| Variable | Use |
| --- | --- |
| `OVSX_PAT` | [Access token of Open VSX](https://open-vsx.org/user-settings/tokens). The first time, create the namespace: `npx ovsx create-namespace naomod` |
| `VSCE_PAT` | [Token of Azure DevOps](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#get-a-personal-access-token), for all organizations, with the scope Marketplace > Manage. Azure DevOps retires these tokens on 27 January 2027 |
| `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` | Replace `VSCE_PAT`: a Microsoft Entra identity that trusts this GitLab project. They are not secrets |

The Entra identity must be a
[member of the publisher](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publish-from-azure-pipelines-with-microsoft-entra-id)
`naomod`, and have a federated credential with:

- Issuer: `https://git.kher.nl`
- Audience: `api://AzureADTokenExchange`
- Subject: `project_path:aof/atl.langium:ref_type:tag`

Entra compares the whole subject, and by default GitLab ends it with the name of the tag. Remove it once:

```sh
glab api --method PUT projects/aof%2Fatl.langium \
  -f 'ci_id_token_sub_claim_components[]=project_path' -f 'ci_id_token_sub_claim_components[]=ref_type'
```
