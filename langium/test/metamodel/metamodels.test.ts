import { URI } from 'langium';
import { describe, expect, test } from 'vitest';
import { FileChangeType } from 'vscode-languageserver-protocol';
import { MemoryWorkspace } from '../memory-file-system.js';

const ecore = (name: string, ...classifiers: string[]) => `<ecore:EPackage xmlns:xsi="x" name="${name}" nsURI="http://${name}">
${classifiers.map(c => `<eClassifiers xsi:type="ecore:EClass" ${c}/>`).join('\n')}
</ecore:EPackage>`;

const module = (header: string, body: string) => `${header}
module M; create OUT : A from IN : A;
helper def : x : OclAny = ${body};`;

async function check(header: string, files: Record<string, string> = {}): Promise<string[]> {
    const workspace = new MemoryWorkspace({ '/w/project/src/M.atl': module(header, 'Sequence{A!C, A!Unknown}'), ...files });
    return (await workspace.open()).diagnostics('/w/project/src/M.atl');
}

const FOUND = ["3: The metamodel 'A' has no class 'Unknown'."];
const A = ecore('a', 'name="C"');

describe('Finding metamodels', () => {
    test.each([
        ['/project/model/A.ecore', '/w/project/model/A.ecore'],
        ['/other/model/A.ecore', '/w/sub/other/model/A.ecore'],
        ['platform:/resource/project/model/A.ecore', '/w/project/model/A.ecore'],
        ['A.ecore', '/w/project/src/A.ecore'],
        ['model/A.ecore', '/w/project/model/A.ecore']
    ])('path %s', async (path, file) => {
        expect(await check(`-- @path A=${path}`, { [file]: A })).toEqual(FOUND);
    });
    test('URI', async () => {
        expect(await check('-- @nsURI A=http://a', { '/w/x/A.ecore': A })).toEqual(FOUND);
    });
    test('Xcore', async () => {
        expect(await check('-- @path A=A.xcore', { '/w/project/A.xcore': 'package a class C {}' })).toEqual(FOUND);
    });
    test('Ecore itself', async () => {
        expect((await check('-- @nsURI A=http://www.eclipse.org/emf/2002/Ecore')).map(m => m.slice(3))).toEqual([
            "The metamodel 'A' has no class 'C'.", "The metamodel 'A' has no class 'Unknown'."
        ]);
    });
    test('nothing is reported on the classes of an unknown metamodel', async () => {
        expect(await check('')).toEqual([]);
    });
    test('a file of another project with the same name is not used', async () => {
        expect(await check('-- @path A=/project/model/A.ecore', { '/w/other/model/A.ecore': A }))
            .toEqual(["1: The metamodel 'A' cannot be read: this file is not found."]);
        expect(await check('-- @nsURI A=http://b', { '/w/A.ecore': A }))
            .toEqual(["1: The metamodel 'A' cannot be read: no file of the workspace has this URI."]);
    });
    test('a file that is not a metamodel', async () => {
        expect(await check('-- @path A=A.ecore', { '/w/A.ecore': '<a>' }))
            .toEqual(["1: The metamodel 'A' cannot be read: <a> is not closed."]);
    });
});

test('a metamodel refers to others', async () => {
    const workspace = await new MemoryWorkspace({
        '/w/M.atl': module('-- @path A=A.ecore', 'A!C'),
        '/w/A.ecore': ecore('a', 'name="C" eSuperTypes="B.ecore#//D http://c#//E missing.ecore#//F"'),
        '/w/B.ecore': ecore('b', 'name="D" eSuperTypes="A.ecore#//C"'),
        '/w/C.ecore': ecore('c', 'name="E" eSuperTypes="http://www.eclipse.org/emf/2002/Ecore#//EModelElement"')
    }).open();
    const c = workspace.services.shared.metamodel.Metamodels.get(workspace.document('/w/M.atl').parseResult.value, 'A')!.find('C')!;
    expect(c.hierarchy.map(s => s.name)).toEqual(['C', 'D', 'E', 'EModelElement']);
    expect(c.isIncomplete).toBe(true);
    expect(c.property('eAnnotations')?.many).toBe(true);
});

test('a change of a metamodel updates the transformations', async () => {
    const workspace = await new MemoryWorkspace({ '/w/M.atl': module('-- @path A=A.ecore', 'A!C') }).open();
    const { DocumentUpdateHandler } = workspace.services.shared.lsp;
    const change = async (type: FileChangeType, content: string) => {
        workspace.files['/w/A.ecore'] = content;
        const built = new Promise<void>(resolve => {
            const listener = workspace.services.shared.workspace.DocumentBuilder.onBuildPhase(6, () => {
                listener.dispose();
                resolve();
            });
        });
        DocumentUpdateHandler.didChangeWatchedFiles!({ changes: [{ type, uri: 'file:///w/A.ecore' }] });
        await built;
    };
    expect(workspace.diagnostics('/w/M.atl')).toHaveLength(1);
    await change(FileChangeType.Created, A);
    expect(workspace.diagnostics('/w/M.atl')).toEqual([]);
    await change(FileChangeType.Changed, ecore('a', 'name="D"'));
    expect(workspace.diagnostics('/w/M.atl')).toEqual(["3: The metamodel 'A' has no class 'C'."]);
});

describe('Editor', () => {
    const files = { '/w/M.atl': module('-- @path A=A.ecore', 'A!C'), '/w/A.ecore': ecore('a', 'name="C"', 'name="D" abstract="true"') };

    test('go to the declaration of a class', async () => {
        const workspace = await new MemoryWorkspace(files).open();
        const [link] = (await workspace.services.Atl.lsp.DefinitionProvider!.getDefinition(workspace.document('/w/M.atl'), {
            textDocument: { uri: 'file:///w/M.atl' }, position: { line: 2, character: 28 }
        }))!;
        expect(URI.parse(link.targetUri).path).toBe('/w/A.ecore');
        expect(link.targetRange.start).toEqual({ line: 1, character: 44 });
    });

    test('complete the name of a class', async () => {
        const workspace = await new MemoryWorkspace(files).open();
        const completion = await workspace.services.Atl.lsp.CompletionProvider!.getCompletion(workspace.document('/w/M.atl'), {
            textDocument: { uri: 'file:///w/M.atl' }, position: { line: 2, character: 28 }
        });
        expect(completion!.items.map(i => `${i.label}: ${i.detail}`)).toEqual(expect.arrayContaining(['C: class of a', 'D: abstract class of a']));
    });
});
