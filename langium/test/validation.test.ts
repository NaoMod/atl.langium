import { EmptyFileSystem } from 'langium';
import { parseHelper } from 'langium/test';
import { describe, expect, test } from 'vitest';
import { createAtlServices } from '../src/language/atl-module.js';
import type { Module, Query, StringExp, Unit } from '../src/language/generated/ast.js';

const parse = parseHelper<Unit>(createAtlServices(EmptyFileSystem).Atl);

async function diagnose(source: string): Promise<string[]> {
    const document = await parse(source, { validation: true });
    return (document.diagnostics ?? []).map(d => d.message);
}

const HEADER = 'module M; create OUT : MMB from IN : MMA, IN2 : MMA;';

describe('Models and metamodels', () => {
    test('a module uses its models and metamodels', async () => {
        expect(await diagnose(`${HEADER}
            rule A { from a : MMA!C in IN, IN2 to b : MMB!D in OUT }`)).toEqual([]);
    });
    test('unknown metamodel and model in a module', async () => {
        expect(await diagnose(`${HEADER}
            rule A { from a : MMC!C in IN3 to b : MMB!D }`)).toEqual([
            "Could not resolve reference to OclModel named 'IN3'.",
            "The module does not declare the metamodel 'MMC'."
        ]);
    });
    test('the name of a model is not the one of a metamodel', async () => {
        expect(await diagnose(`${HEADER} rule A { from a : IN!C to b : MMB!D }`)).toHaveLength(1);
    });
    test.each([
        'library L; helper context MMA!C def : f() : Integer = 1;',
        'query Q = MMA!C.allInstances()->size();',
        `${HEADER} helper def : a : INFER!TYPE = 1;`
    ])('no declaration needed: %s', async source => {
        expect(await diagnose(source)).toEqual([]);
    });
});

describe('Rules', () => {
    test('the target patterns of a rule have distinct names', async () => {
        const message = 'Out patterns in a rule must have a unique variable name.';
        expect(await diagnose(`${HEADER}
            rule A { from a : MMA!C to b : MMB!D, b : distinct MMB!D foreach (e in a.x) }`)).toEqual([message, message]);
    });
    test('called rules count in the unique names', async () => {
        const message = 'Rule names must be unique.';
        expect(await diagnose(`${HEADER} entrypoint rule A() { } rule A { from a : MMA!C }`)).toEqual([message, message]);
    });
});

describe('Names and strings', () => {
    // Eclipse ATL accepts octal escapes but then loses the helper: they are not in the conformance cases
    test('octal escapes', async () => {
        const query = (await parse(String.raw`query Q = '\101\7\0419\\';`)).parseResult.value as Query;
        expect((query.body as StringExp).stringSymbol).toBe('A\u0007!9\\');
    });
    test('a quoted name is the same as the plain one', async () => {
        const { parseResult, references } = await parse('module "M x"; create OUT : "MMB" from IN : MMA; helper context MMB!"A::B" def : a : Integer = 1;');
        expect((parseResult.value as Module).name).toBe('M x');
        expect(references[0].ref).toBeDefined();
    });
});
