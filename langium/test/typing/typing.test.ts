import { AstUtils } from 'langium';
import { describe, expect, test } from 'vitest';
import type { Hover } from 'vscode-languageserver-protocol';
import * as ast from '../../src/language/generated/ast.js';
import { typeToString } from '../../src/typing/types.js';
import { MemoryWorkspace } from '../memory-file-system.js';

const ECORE = `<ecore:EPackage xmi:version="2.0" xmlns:xmi="http://www.omg.org/XMI" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xmlns:ecore="http://www.eclipse.org/emf/2002/Ecore" name="mm" nsURI="http://mm">
  <eClassifiers xsi:type="ecore:EClass" name="Named" abstract="true">
    <eStructuralFeatures xsi:type="ecore:EAttribute" name="name" eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
  </eClassifiers>
  <eClassifiers xsi:type="ecore:EClass" name="Node" eSuperTypes="#//Named">
    <eOperations name="depth" eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EInt">
      <eParameters name="from" eType="#//Node"/>
    </eOperations>
    <eStructuralFeatures xsi:type="ecore:EReference" name="children" upperBound="-1" eType="#//Node"/>
    <eStructuralFeatures xsi:type="ecore:EReference" name="tags" ordered="false" upperBound="-1" eType="#//Tag"/>
    <eStructuralFeatures xsi:type="ecore:EAttribute" name="color" eType="#//Color"/>
  </eClassifiers>
  <eClassifiers xsi:type="ecore:EClass" name="Tag" eSuperTypes="#//Named"/>
  <eClassifiers xsi:type="ecore:EEnum" name="Color"><eLiterals name="red"/><eLiterals name="blue" value="1"/></eClassifiers>
</ecore:EPackage>`;

const HEADER = `-- @path MM=/w/mm.ecore
module M; create OUT : MM from IN : MM;
`;

async function open(code: string, others: Record<string, string> = {}): Promise<MemoryWorkspace> {
    return new MemoryWorkspace({ '/w/mm.ecore': ECORE, '/w/M.atl': HEADER + code, ...others }).open();
}

/** The type of the value of each helper without parameters. */
async function valueTypes(code: string): Promise<Record<string, string>> {
    const workspace = await open(code);
    const root = workspace.document('/w/M.atl').parseResult.value;
    const typing = workspace.services.Atl.typing.Typings.get(root);
    return Object.fromEntries(AstUtils.streamAst(root).filter(ast.isAttribute).map(a => [a.name, typeToString(typing.inferredType(a.initExpression))]));
}

/** The types of expressions on `self`, which is a Node. */
async function typesOf(...expressions: string[]): Promise<string[]> {
    return Object.values(await valueTypes(expressions.map((e, i) => `helper context MM!Node def : h${i} : OclAny = ${e};`).join('\n')));
}

describe('Types of expressions', () => {
    test('properties and operations of a metamodel', async () => {
        expect(await typesOf('self.name', 'self.children', 'self.tags', 'self.color', 'self.depth(self)', 'self.unknown'))
            .toEqual(['String', 'OrderedSet(mm!Node)', 'Set(mm!Tag)', 'mm!Color', 'Integer', '?']);
    });

    test('the implicit collect of a navigation', async () => {
        expect(await typesOf('self.children.name', 'self.children.children', 'self.tags.name'))
            .toEqual(['Sequence(String)', 'Sequence(mm!Node)', 'Bag(String)']);
    });

    test('iterators', async () => {
        expect(await typesOf('self.tags->select(t | t.name = 1)', 'self.tags->collect(t | t.name)', 'self.tags->sortedBy(t | t.name)',
            'self.children->any(c | true)', 'self.children->exists(c | true)', "self.tags->iterate(t; acc : String = '' | acc + t.name)"))
            .toEqual(['Set(mm!Tag)', 'Bag(String)', 'OrderedSet(mm!Tag)', 'mm!Node', 'Boolean', 'String']);
    });

    test('common supertype', async () => {
        expect(await typesOf('if true then self else self.tags->any(t | true) endif', 'Sequence {1, 2.5}', 'Set {}', 'Sequence {1, true}'))
            .toEqual(['mm!Named', 'Sequence(Real)', 'Set(OclVoid)', 'Sequence(OclAny)']);
    });

    test('types as values', async () => {
        expect(await typesOf('MM!Tag.allInstances()', 'self.oclAsType(MM!Tag)', 'MM!Tag', 'MM!Tag.newInstance()', 'self.oclIsKindOf(MM!Tag)'))
            .toEqual(['Set(mm!Tag)', 'mm!Tag', 'OclType(mm!Tag)', 'mm!Tag', 'Boolean']);
    });

    test('tuples, maps and let', async () => {
        expect(await typesOf('Tuple {a = 1, b : Real = 2}', 'Tuple {a = 1}.a', "Map {(1, 'a')}.get(1)", "let x : String = 'a' in x.size()"))
            .toEqual(['TupleType(a : Integer, b : Real)', 'Integer', 'String', 'Integer']);
    });

    test('helpers, by the type of their context and of their arguments', async () => {
        expect(await valueTypes(`helper context MM!Named def : f() : Integer = 1;
helper context MM!Node def : f() : String = '';
helper context MM!Node def : f(x : Integer) : Real = 1.0;
helper context MM!Node def : a : Integer = self.f();
helper context MM!Tag def : b : Integer = self.f();
helper context MM!Node def : c : Integer = self.f(1);
helper def : d : INFER!T = Sequence {1};
helper def : e : INFER!T = thisModule.d->first();`)).toEqual({ a: 'String', b: 'Integer', c: 'Real', d: 'Sequence(Integer)', e: 'Integer' });
    });

    test('the result of rules', async () => {
        expect(await valueTypes(`helper context MM!Node def : a : OclAny = thisModule.L(self);
helper context MM!Node def : b : OclAny = thisModule.L(self).u.name;
helper context MM!Node def : c : OclAny = thisModule.L(self).children;
helper context MM!Node def : d : OclAny = thisModule.resolveTemp(self, 'v');
helper context MM!Node def : e : OclAny = self.children->collectTo('L');
lazy rule L { from s : MM!Node to t : MM!Node, u : MM!Tag }
rule R { from s : MM!Node to t : MM!Node, v : distinct MM!Tag foreach (x in s.tags) (name <- x.name) }`)).toEqual({
            a: 'L(t : mm!Node, u : mm!Tag)', b: 'String', c: 'OrderedSet(mm!Node)', d: 'Sequence(mm!Tag)',
            e: 'Sequence(L(t : mm!Node, u : mm!Tag))'
        });
    });

    test('a type that depends on itself', async () => {
        expect(await valueTypes('helper def : a : INFER!T = thisModule.b; helper def : b : INFER!T = thisModule.a;')).toEqual({ a: '?', b: '?' });
    });

    test('a library uses the metamodels of the module', async () => {
        const workspace = await open('uses L; helper context MM!Node def : a : OclAny = self.nameSize;',
            { '/w/L.atl': 'library L; helper context MM!Named def : nameSize : Integer = self.name.size();' });
        const [a] = AstUtils.streamAst(workspace.document('/w/M.atl').parseResult.value).filter(ast.isAttribute);
        expect(typeToString(workspace.services.Atl.typing.Typings.get(a).inferredType(a.initExpression))).toBe('Integer');
    });

    test('the operations of ATOL, unless a compiler of ATL is chosen', async () => {
        const code = `helper def : a : OclAny = Set {'a'}->join(', ');`;
        expect(await valueTypes(code)).toEqual({ a: 'String' });
        expect(await valueTypes(`-- @atlcompiler emftvm\n${code}`)).toEqual({ a: '?' });
    });
});

/** The position of `@` in a code, and the code without it. */
function cursor(code: string) {
    const lines = (HEADER + code).slice(0, (HEADER + code).indexOf('@', HEADER.length)).split('\n');
    return { code: code.replace('@', ''), params: { textDocument: { uri: 'file:///w/M.atl' }, position: { line: lines.length - 1, character: lines.at(-1)!.length } } };
}

describe('Editor', () => {
    async function hover(marked: string): Promise<string | undefined> {
        const { code, params } = cursor(marked);
        const workspace = await open(code);
        const result = await workspace.services.Atl.lsp.HoverProvider!.getHoverContent(workspace.document('/w/M.atl'), params) as Hover | undefined;
        return (result?.contents as { value: string } | undefined)?.value.split('\n').slice(1, -1).join('\n');
    }

    test.each([
        ['helper context MM!Node def : a : OclAny = s@elf;', 'self : mm!Node'],
        ['helper context MM!Node def : a : OclAny = self.na@me;', 'mm!Named.name : String'],
        ['helper context MM!Node def : a : OclAny = self.children.na@me;', 'mm!Named.name : String\n-- Sequence(String)'],
        ['helper context MM!Node def : a : OclAny = self.de@pth(self);', 'mm!Node.depth(from : mm!Node) : Integer'],
        ['helper context MM!Node def : a : OclAny = self.children->fi@rst();', 'helper context OrderedSet(E) def: first() : E\n-- mm!Node'],
        ['helper def : a : OclAny = 1 @+ 2;', 'helper context Integer def: +(o : Integer) : Integer'],
        ['helper def : a : OclAny = Set {1}->sel@ect(x | true);', 'Set(Integer)'],
        ['helper def : a : OclAny = Set {1}->select(@x | true);', 'x : Integer'],
        ['helper def : a : INFER!T = 1; helper def : b : OclAny = thisModule.@a;', 'helper def: a : Integer'],
        ['helper def : @a : INFER!T = 1;', 'helper def: a : Integer'],
        ['rule R { from s : MM!Node to t : MM!Node (chil@dren <- s) }', 'mm!Node.children : OrderedSet(mm!Node)'],
        ['rule R { from s : MM!No@de to t : MM!Node }', 'class MM!Node extends Named'],
        ['rule @R { from s : MM!Node to t : MM!Node }', 'rule R(t : mm!Node)'],
        ['h@elper def : a : Integer = 1;', undefined]
    ])('hover: %s', async (code, expected) => {
        expect(await hover(code)).toBe(expected);
    });

    async function complete(marked: string): Promise<string[]> {
        const { code, params } = cursor(marked);
        const workspace = await open(code);
        const list = await workspace.services.Atl.lsp.CompletionProvider!.getCompletion(workspace.document('/w/M.atl'), params);
        return list!.items.map(i => i.label);
    }

    test('completion of members', async () => {
        const members = await complete('helper context MM!Node def : a : Integer = 1; helper context MM!Node def : b : Integer = self.@;');
        expect(members).toEqual(expect.arrayContaining(['a', 'b', 'name', 'children', 'depth', 'oclIsKindOf']));
        expect(members).not.toContain('toUpper');
        expect(members).not.toContain('=');
        expect(await complete('helper context MM!Node def : a : Integer = self.children.na@ + 1;')).toEqual(expect.arrayContaining(['name', 'tags']));
        expect(await complete('helper context MM!Node def : a : Integer = self.children->@')).toEqual(expect.arrayContaining(['select', 'size', 'first']));
        expect(await complete('rule R { from s : MM!Node to t : MM!Node (name <- s.@) }')).toEqual(expect.arrayContaining(['name', 'tags']));
        expect(await complete('helper def : a : Integer = thisModule.@; lazy rule L { from s : MM!Node to t : MM!Node }')).toEqual(expect.arrayContaining(['a', 'L']));
    });

    test('definition of a property', async () => {
        const { code, params } = cursor('helper context MM!Node def : a : String = self.@name;');
        const workspace = await open(code);
        const links = await workspace.services.Atl.lsp.DefinitionProvider!.getDefinition(workspace.document('/w/M.atl'), params);
        expect(links).toMatchObject([{ targetUri: 'file:///w/mm.ecore', targetRange: { start: { line: 3 } } }]);
    });
});
