# Conformance with Eclipse ATL

`conformance.test.ts` checks that our parser accepts and rejects the same sources as the parser of Eclipse ATL 4.8.0, and
that both build the same syntax tree.

- `cases.txt`: the sources. Each one follows a line `=== name`.
- `expected.jsonl`: what the parser of Eclipse ATL returns, one line per case. Do not edit it.
- `ReferenceParser.java`: writes `expected.jsonl`.

After a change in `cases.txt`, generate the expected results again. `$CP` contains the jars `common`, `core`, `core.emf`,
`dsls`, `engine` and `engine.emfvm` of `org.eclipse.m2m.atl` 4.8.0, `antlr-runtime` 3.2 and EMF:

```
java -cp "$CP" ReferenceParser.java cases.txt expected.jsonl
```

The same comparison runs on any directory of transformations, such as a clone of the
[ATL zoo](https://github.com/NaoMod/ATL-zoo):

```
java -cp "$CP" ReferenceParser.java /path/to/ATL-zoo /tmp/zoo.jsonl
ATL_CORPUS=/path/to/ATL-zoo ATL_CORPUS_EXPECTED=/tmp/zoo.jsonl npm test
```
