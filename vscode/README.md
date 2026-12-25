# ATL for Visual Studio Code

Language support for [ATL](https://eclipse.dev/atl/), the model transformation language of Eclipse:
modules, queries, libraries and refining transformations, and its extensions ATOL and ATLc.

- Syntax highlighting
- Completion and go to definition: rules, helpers, variables, and the classes and features of the metamodels
- Types of the expressions on hover
- Errors and warnings: syntax, unknown names, types, and the rules checked by the ATL compilers

## Metamodels

The extension reads the metamodels, `.ecore` or `.xcore`, that a transformation declares:

```atl
-- @path Families=/Families/model/Families.ecore
-- @nsURI UML=http://www.eclipse.org/uml2/5.0.0/UML
```

With `@nsURI`, the metamodel is looked for in the files of the workspace. Metamodels that the
transformation does not declare can be given in the setting `atl.metamodels`:

```json
"atl.metamodels": {
    "Constraints": "model/constraints.xcore"
}
```

## Compilers

A comment `-- @atlcompiler emftvm` selects the compiler, and with it the rules that are checked.
Without one, the operations of ATOL and ATLc are known too, and the constraints follow the rules of ATLc 3.

## License

MIT, except the metamodels `Constraints` and `SVG` of ATLc, which the extension contains: they come from
[ATOL](https://git.kher.nl/aof/atol) and are under the [EPL 2.0](https://www.eclipse.org/legal/epl-2.0/).
