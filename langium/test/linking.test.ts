import { EmptyFileSystem, type LangiumDocument, URI } from 'langium';
import { beforeEach, describe, expect, test } from 'vitest';
import { createAtlServices } from '../src/language/atl-module.js';

let services: ReturnType<typeof createAtlServices>;
beforeEach(() => {
    services = createAtlServices(EmptyFileSystem);
});

async function build(files: Record<string, string>): Promise<LangiumDocument[]> {
    const { LangiumDocumentFactory, LangiumDocuments, DocumentBuilder } = services.shared.workspace;
    const documents = Object.entries(files).map(([path, text]) => LangiumDocumentFactory.fromString(text, URI.file(path)));
    documents.forEach(d => LangiumDocuments.addDocument(d));
    await DocumentBuilder.build(documents, { validation: true });
    return documents;
}

/**
 * The names of a source are followed by `@` and the line of the declaration that they must refer to, or by `@?` if they
 * must not refer to anything. The first line is 0.
 */
async function checkTargets(marked: string): Promise<void> {
    const expected: string[] = [];
    const lines = marked.split('\n').map((line, i) => {
        let clean = '';
        for (const part of line.split(/(\w+@(?:\d+|\?))/)) {
            const [name, target] = part.split('@');
            if (target !== undefined) {
                expected.push(`${i}:${clean.length} ${name} -> ${target}`);
            }
            clean += target === undefined ? part : name;
        }
        return clean;
    });
    const [document] = await build({ '/M.atl': lines.join('\n') });
    expect(document.parseResult.parserErrors).toEqual([]);
    const actual = document.references.map(r => {
        const { start } = r.$refNode!.range;
        return `${start.line}:${start.character} ${r.$refText} -> ${r.ref?.$cstNode?.range.start.line ?? '?'}`;
    });
    expect(actual).toEqual(expect.arrayContaining(expected));
}

const HEADER = 'module M; create OUT : B from IN : A;';

describe('Variables', () => {
    test('let, iterators and parameters, the closest one first', () => checkTargets(`${HEADER}
helper def : f(
    x : Integer,
    y : Integer) : Integer =
    let
        z : Integer = x@2 in
        y@3->select(
            x | x@7 = z@5)->iterate(
            e;
            r : Integer = x@2 | r@9 + e@8 + x@2 + y@3);`));

    test('the source of an iterator and the value of a let do not see their variables', () => checkTargets(`${HEADER}
helper def : f : Integer =
    let x : Integer = x@? in e@?->collect(e | e@2);`));

    test('elements and variables of a rule', () => checkTargets(`${HEADER}
rule R {
    from
        s : A!C (s@3.a)
    using {
        v : Integer = s@3; }
    to
        t : B!D mapsTo s@3 (a <- v@5, b <- u@8),
        u : distinct B!D foreach (
            e in s@3.c) (a <- e@9)
    do {
        for (
            i in s@3.c) { t@7.a <- i@12; } }
}`));

    test('a rule sees the elements of its super rules', () => checkTargets(`${HEADER}
abstract rule R {
    from s : A!C
    to t : B!D
}
rule S extends R@1 {
    from s : A!C
    to u : B!D (a <- t@3, b <- s@6)
}`));

    test('parameters of a called rule', () => checkTargets(`${HEADER}
rule R(
    p : Integer) { to t : B!D (a <- p@2) do { t@2; } }`));
});

test('members of thisModule', () => checkTargets(`${HEADER}
helper def : a : Integer = thisModule.f@2(1) + thisModule.a@1 + self.a@1;
helper def : f(x : Integer) : Integer = thisModule.Lazy@4(1) + thisModule.Called@5() + thisModule.Matched@?(1);
helper context A!C def : b : Integer = thisModule.b@?;
lazy rule Lazy { from s : A!C to t : B!D }
rule Called() { }
rule Matched { from s : A!C to t : B!D }`));

describe('Libraries', () => {
    const LIBRARY = 'library L; helper def : a : Integer = 1;';

    test('the closest library, and those that it uses', async () => {
        const [module, , near, indirect] = await build({
            '/p/M.atl': `${HEADER} uses L; helper def : x : Integer = thisModule.a + thisModule.c;`,
            '/other/L.atl': LIBRARY,
            '/p/lib/L.atl': `library L; uses K; helper def : a : Integer = 1;`,
            '/p/lib/K.atl': 'library K; helper def : c : Integer = 1;'
        });
        const targets = module.references.filter(r => ['L', 'a', 'c'].includes(r.$refText)).map(r => r.ref?.$document ?? r.ref?.$container?.$container?.$container?.$document);
        expect(targets).toEqual([near, near, indirect]);
        expect(module.diagnostics).toEqual([]);
    });

    test('a library that is not in the workspace', async () => {
        const [module] = await build({ '/M.atl': `${HEADER} uses L; helper def : x : Integer = 1;` });
        expect(module.diagnostics?.map(d => `${d.severity} ${d.message}`)).toEqual(["2 Library 'L' is not in the workspace."]);
        await build({ '/L.atl': LIBRARY });
        await services.shared.workspace.DocumentBuilder.update([], []);
        expect(module.references.find(r => r.$refText === 'L')?.ref).toBeDefined();
    });
});

test('diagnostics', async () => {
    const [module] = await build({
        '/M.atl': `${HEADER}
rule R extends S { from s : A!C to t : B!D mapsTo u (a <- x, b <- thisModule, c <- s.unknown) }
rule T {
    from s : A!C
    to t : SVG!Group (content <- '<g><circle id=".c1"/><rect x="1" id="r2"/></g>', a <- c1.r, b <- r2, d <- c3)
}`
    });
    expect(module.diagnostics?.map(d => `${d.severity} ${d.message}`).sort()).toEqual([
        "1 The rule has no source element 'u'.",
        "1 There is no matched or lazy rule 'S' in this module.",
        "1 Variable 'c3' is not defined.",
        "1 Variable 'x' is not defined.",
        // ATLc provides this metamodel
        "2 There is no property 'a' on SVG!Group.",
        "2 There is no property 'b' on SVG!Group.",
        "2 There is no property 'd' on SVG!Group."
    ]);
});

test('rename a variable', async () => {
    const [document] = await build({ '/M.atl': `${HEADER}\nhelper def : f(x : Integer) : Integer = x + x;` });
    const edit = await services.Atl.lsp.RenameProvider!.rename(document, {
        textDocument: { uri: document.uri.toString() }, position: { line: 1, character: 15 }, newName: 'y'
    });
    expect(Object.values(edit!.changes!)[0].map(e => e.range.start.character).sort((a, b) => a - b)).toEqual([15, 40, 44]);
});
