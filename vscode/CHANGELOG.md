# Changelog

## 0.2.0

- Follow ATLc 3 in the constraints: `var()` on every kind of reference and its options, `if`, `let`, the iterators and
  the operations on collections, the helpers, the booleans and the enumerations.
- Report what the compiler of ATLc 3 rejects there, such as `stay` on a reference without `var()`, or a reference that is
  a constant in a constraint and a variable in another one.
- Read the references `[0..1]` of the `.xcore` metamodels as single values.

## 0.1.0

- Support the whole syntax of ATL.
- Read the `.ecore` and `.xcore` metamodels of the transformations.
- Resolve names, with completion and go to definition.
- Infer the types of expressions, and show them on hover.
- Report the errors of the ATL compilers and of types.
- Support the operations of ATOL and the constraints of ATLc.
