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
            "The module does not declare the model 'IN3'.",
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
        const message = "An element or a variable named 'b' is already declared in this rule.";
        expect(await diagnose(`${HEADER}
            rule A { from a : MMA!C to b : MMB!D, b : distinct MMB!D foreach (e in a.x) }`)).toEqual([message, message]);
    });
    test('called rules count in the unique names', async () => {
        const message = 'Rule names must be unique.';
        expect(await diagnose(`${HEADER} entrypoint rule A() { } rule A { from a : MMA!C }`)).toEqual([message, message]);
    });
});

/** The diagnostics, each with its severity: E for an error, W for a warning. */
async function report(source: string): Promise<string[]> {
    const document = await parse(source, { validation: true });
    expect(document.parseResult.parserErrors).toEqual([]);
    return (document.diagnostics ?? []).map(d => `${d.severity === 1 ? 'E' : 'W'} ${d.message}`);
}

const RULE = 'rule A { from a : MMA!C to b : MMB!D';

describe('Rules of the compilers', () => {
    test.each([
        // names
        ['module M; create OUT : MMB, OUT : MMB from IN : MMA;', Array(2).fill("E The model 'OUT' is already declared.")],
        [`${HEADER} helper def : f(i : Integer) : Integer = 1; helper def : f(j : Integer) : Integer = 2;`,
            Array(2).fill("E The helper 'f' is already declared with the same context and parameters.")],
        [`${HEADER} helper def : f(i : Integer, i : Integer) : Integer = 1;`, Array(2).fill("E The parameter 'i' is already declared in this operation.")],
        [`${HEADER} rule A { from a : MMA!C using { a : Integer = 1; } to b : MMB!D }`,
            Array(2).fill("E An element or a variable named 'a' is already declared in this rule.")],
        ['query Q = Sequence {1}->forAll(e, e | true);', Array(2).fill("E A variable named 'e' is already declared in this loop.")],
        ['query Q = Sequence {1}->select(e, f | true);', ["E The iterator 'select' accepts a single variable."]],
        ['query Q = let self : Integer = 1 in 2;', ["E 'self' is not a valid name for a variable."]],
        ['query Q = let x : Integer = 1 in Sequence {1}->collect(x | x);', ["W The variable 'x' hides another one."]],
        // self and super
        [`${HEADER} ${RULE} (x <- self) }`, ["E 'self' cannot be used in a rule."]],
        ['library L; helper def : f() : OclAny = self;', ["W 'self' should only be used in a helper with a context."]],
        ['-- @atlcompiler emftvm\nlibrary L; helper def : f() : OclAny = self;', ["E 'self' should only be used in a helper with a context."]],
        ['library L; helper def : f() : OclAny = super.f();', ["E 'super' can only be used in a helper with a context."]],
        // resolveTemp
        [`${HEADER} rule A { from a : MMA!C (thisModule.resolveTemp(a, 'b').oclIsUndefined()) to b : MMB!D }`,
            ["E 'resolveTemp' cannot be called in a source pattern: the rules are not applied yet."]],
        [`${HEADER} helper context MMA!C def : r : OclAny = thisModule.resolveTemp(self, 'b');`, ["E 'resolveTemp' cannot be called in an attribute."]],
        [`-- @atlcompiler emftvm\n${HEADER} helper context MMA!C def : r : OclAny = thisModule.resolveTemp(self, 'b');`, []],
        // rules
        [`${HEADER} ${RULE} do { 1 <- 2; } }`, ['E Only a property, an attribute or a variable can be assigned.']],
        [`${HEADER} rule A { from a : MMA!C to b : MMA!D }`, ["E No target model of the module has the metamodel 'MMA'."]],
        [`-- @atlcompiler emftvm\n${HEADER} rule A { from a : MMA!C to b : distinct MMB!D foreach (e in a.x) }`,
            ["E EMFTVM does not support 'distinct … foreach'."]],
        [`-- @atlcompiler atl2010\n${HEADER} rule A { from a : MMA!C to b : distinct MMB!D foreach (e in a.x) }`,
            ["W 'distinct … foreach' is deprecated: use a lazy rule."]],
        ['-- @atlcompiler atl2010\nlibrary L; helper context Sequence(Integer) def : f() : Integer = 1;',
            ['E This compiler does not support helpers on collections.']]
    ])('%s', async (source, expected) => {
        expect(await report(source)).toEqual(expected);
    });
    test.each([
        'library L; helper context MMA!C def : f() : Integer = 1; helper context MMA!D def : f() : Integer = 2;',
        'library L; helper def : f(i : Integer) : Integer = 1; helper def : f(s : String) : Integer = 2;',
        'library L; helper def : a : Integer = 1; helper def : a() : Integer = 1;',
        'library L; helper context Sequence(Integer) def : f() : Integer = 1;',
        'query Q = Sequence {1}->collect(x | x)->collect(x | x);',
        `${HEADER} ${RULE} do { b.x <- 1; } }`,
        `${HEADER} rule A { from a : MMA!C to b : distinct MMB!D foreach (e in a.x) }`,
        'library L; helper def : f() : Integer = thisModule.definedByTheModule();'
    ])('accepted: %s', async source => {
        expect(await report(source)).toEqual([]);
    });
});

describe('Types', () => {
    test.each([
        ["helper def : f() : Integer = 'x';", ["E The result of 'f' is a String, but an Integer is expected."]],
        ['helper def : a : String = 1;', ["E The value of 'a' is an Integer, but a String is expected."]],
        ['helper def : f() : Integer = if 1 then 2 else 3 endif;', ['E The condition is an Integer, but a Boolean is expected.']],
        // only the branch that is wrong
        ["helper def : f() : Integer = if true then 2 else 'x' endif;", ["E The result of 'f' is a String, but an Integer is expected."]],
        ["helper def : f() : Integer = let x : Integer = 'x' in x;", ["E The value of 'x' is a String, but an Integer is expected."]],
        ["helper def : f() : Sequence(Integer) = Sequence {1, 'x'};", ["E An element of the result of 'f' is a String, but an Integer is expected."]],
        ['helper def : f() : Sequence(Integer) = Sequence {1}->select(e | e);', ["E The body of 'select' is an Integer, but a Boolean is expected."]],
        // a Set is not a Sequence, but a Collection may be one
        ['helper def : f() : Sequence(Integer) = Set {1};', ["E The result of 'f' is a Set(Integer), but a Sequence(Integer) is expected."]],
        ['helper def : f(c : Collection(Integer)) : Sequence(Integer) = c;', ["W The result of 'f' is a Collection(Integer), but a Sequence(Integer) is expected."]],
        // ATOL has this operation, but ATL does not
        ['helper def : f() : Integer = Set {1}->first();', []],
        ['helper def : f() : Integer = Set {1}->first(); -- comment\n-- @atlcompiler emftvm\n',
            ["E Operation 'first' is called with Set(Integer), but expects Sequence(OclAny) or OrderedSet(OclAny)."]],
        ["helper def : f() : Integer = 'x'.unknown();", ["W There is no operation 'unknown()' on String."]],
        ['helper def : f() : Integer = 1;', []],
        ['helper def : f() : Real = 1;', []],
        ["helper def : f() : Integer = 'only for typing';", []]
    ])('%s', async (source, expected) => {
        expect(await report(`${HEADER} ${source}`)).toEqual(expected);
    });
});

describe('Operations of ATOL', () => {
    const helper = (type: string, value: string) => `library L; helper def : f(i : Integer, s : Sequence(Integer)) : ${type} = ${value};`;
    test.each([
        ['Integer', 'Tuple {left = i, right = s->size()}->zipWith(l, r | l - r)'],
        ['Sequence(Integer)', 'Tuple {left = s, right = s}->zipWith(l, r | l + r)'],
        ['Integer', "Tuple {a = i, b = 'x'}.get('a')"],
        ['Sequence(Integer)', 's->selectBy(e | e = i)'],
        ['Sequence(Integer)', 'Sequence {1, i}.__immutable()'],
        ['Integer', 's->first().asOne(100)'],
        ['String', "Sequence {'a'}->join(', ')"],
        ['Integer', 'i.first()']
    ])('%s: %s', async (type, value) => {
        expect(await report(helper(type, value))).toEqual([]);
        expect(await report(helper('Boolean', value))).toHaveLength(1);
    });
});

describe('Constraints of ATLc', () => {
    const constraint = (value: string) => `${HEADER} rule A { from a : MMA!C using { i : Integer = 1; r : Real = 1.5; ok : Boolean = true; s : Sequence(Integer) = Sequence {1}; }
        to b : MMB!D, c : Constraints!Constraint (value <- ${value}) }`;
    test.each([
        "i.stay('WEAK')", "i.stay('strong', 2)", 'i.stay(#MEDIUM)', 'r.suggest(2)',
        'r.dist(i) + i.sqr() + r.mod(3) <= i.neg()', '(i = 1).reify() + 1 = 2', 'ok.imp(ok)',
        's.allDifferent()', 's.toConstant().allDifferentExcept0()', 'i.allDifferent(r, 3)', 'i.elementOf(2, 5, 7)',
        's.".*"(s.toConstant()).sum() = 3', 's.product() = i.".+"(2)', 's.".<="(3)',
        'let x : Integer = i + 1 in x >= 2 and x <= 5', 'a.x.asExp() = a.y.var()'
    ])('accepted: %s', async value => {
        expect(await report(constraint(value))).toEqual([]);
    });
    test.each([
        ["i.stay('WEEK')", ["E 'WEEK' is not a strength: use REQUIRED, STRONG, MEDIUM, WEAK."]],
        ["i.stay('WEAK', i)", ["E The weight of 'stay' must be a literal."]],
        ['i.var() = 1', ["E 'var' can only be called on a property."]],
        ['(i + 1).asExp() = 1', ["E 'asExp' can only be called on a property or a variable."]],
        ['if ok then i = 1 else i = 2 endif', ['E ATLc cannot compile this expression in a constraint.']],
        ['i = s->select(e | e > 1)->first()', ['E ATLc cannot compile this expression in a constraint.']]
    ])('%s', async (value, expected) => {
        expect(await report(constraint(value))).toEqual(expected);
    });
    test('the metamodels of ATLc need no declaration', async () => {
        expect(await report(`${HEADER} rule A { from a : MMA!C to b : SVG!Group, c : Constraints!ExpressionGroup (solver <- 'choco') }`)).toEqual([]);
        expect(await report(`${HEADER} rule A { from a : MMA!C to b : Constraints!Constrain }`))
            .toEqual(["E The metamodel 'Constraints' has no class 'Constrain'."]);
        expect(await report(`-- @atlcompiler emftvm\n${HEADER} rule A { from a : MMA!C to b : Constraints!Constraint }`))
            .toContain("W The module does not declare the metamodel 'Constraints'.");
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
