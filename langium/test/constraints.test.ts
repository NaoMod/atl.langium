/****************************************************************
 *  Copyright (C) 2026 IMT Atlantique
 *
 *  This program and the accompanying materials are made
 *  available under the terms of the Eclipse Public License 2.0
 *  which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 *  Contributors:
 *    - Théo Le Calvar
 *
 *  SPDX-License-Identifier: EPL-2.0
 ****************************************************************/

// The cases, and the metamodel, come from ConstraintErrorsTest in the repository atol, which gives them to the compiler
// of ATLc 3

import { describe, expect, test } from 'vitest';
import { MemoryWorkspace } from './memory-file-system.js';

const PROBLEM = `@Ecore(nsURI="http://eseo.fr/atol/conformance/problem")
package fr.eseo.atol.conformance.problem

class Calc {
	int k
	int a
	int b
	contains Item[0..*] items
	refers Item[0..1] chosen
	refers Item[0..*] picked opposite pickedBy
	refers Item[0..1] first
	refers Item[0..1] other
	refers Item[1] main
	refers Item[0..*] several
}

enum Kind { SMALL BIG }

class Item {
	int v
	int w
	boolean flag
	String name
	Kind kind
	refers Item[0..1] next
	refers Item[0..*] friends
	refers Item[0..1] linked
	refers Calc[0..1] pickedBy opposite picked
	refers Calc[0..*] sharedBy
}`;

/** The constraints start on this line. */
const LINE = 6;

/** The diagnostics, each with its line and its severity: E for an error, W for a warning. */
async function report(constraints: string, others = '', files: Record<string, string> = {}): Promise<string[]> {
    const workspace = await new MemoryWorkspace({
        '/w/Problem.xcore': PROBLEM,
        '/w/M.atl': `-- @path S=/w/Problem.xcore
module M; create OUT : S, C : Constraints refining IN : S; ${files['/w/L.atl'] ? 'uses L;' : ''}
rule Calc {
    from s : S!Calc
    to t : S!Calc, cstr : Constraints!ExpressionGroup (expressions <- Sequence {
${constraints}
    })
}
${others}`,
        ...files
    }).open();
    const document = workspace.document('/w/M.atl');
    expect(document.parseResult.parserErrors).toEqual([]);
    return (document.diagnostics ?? []).map(d => `${d.range.start.line + 1} ${d.severity === 1 ? 'E' : 'W'} ${d.message}`);
}

async function accepts(constraints: string, others = ''): Promise<void> {
    expect(await report(constraints, others)).toEqual([]);
}

async function fails(expected: string, constraints: string, others = ''): Promise<void> {
    const problems = await report(constraints, others);
    expect(problems.filter(p => p.includes(expected) && p.includes(' E ')), problems.join('\n')).toHaveLength(1);
}

const VARIABLE = 's.chosen.var().w > 1, ';
const CONSTANT = "'Calc.chosen' is a constant here, but a variable at line 6: use var(), or toConstant() for its value before the resolution.";

describe('References in the constraints', () => {
    test.each([
        VARIABLE + 's.other.var() = s.chosen',
        's.other.var() = s.chosen, ' + VARIABLE + 's.a > 1',
        VARIABLE + 's.chosen.w.toConstant() > 1, s.chosen.v > 1',
        VARIABLE + 's.items->select(i | i = s.chosen).v > 1'
    ])('a constant and a variable: %s', constraints => fails(CONSTANT, constraints));

    test.each([
        VARIABLE + 's.other.var() = s.chosen.toConstant()',
        VARIABLE + 's.chosen.toConstant().v > 1',
        VARIABLE + 's.items->select(i | i = s.chosen.toConstant()).v > 1',
        's.chosen.var().w.toConstant() > 1',
        's.items->select(i | i.pickedBy.var() = s)->size() > 1, s.chosen.var().sharedBy.var()->size() > 1',
        "s.several.var(Tuple{max = 2})->size() > 1, s.other.var(Tuple{encoding = 'links', max = 1}).w > 1"
    ])('accepted: %s', constraints => accepts(constraints));

    const item = (code: string) => `rule Item { from s : S!Item to t : S!Item ${code} }`;

    test('in another rule', async () => {
        await fails(CONSTANT, VARIABLE + 's.a > 1', item(', cstr : Constraints!Constraint (value <- s.pickedBy.chosen.v > 1)'));
        // the solver does not see this one
        await accepts(VARIABLE + 's.a > 1', item('(v <- s.pickedBy.chosen.w)'));
    });

    test('in a helper', async () => {
        const helpers = `helper context S!Calc def: target : S!Item = self.chosen;
            helper context S!Calc def: targets() : OrderedSet(S!Item) = self.items->select(i | i = self.chosen);`;
        await fails(CONSTANT, VARIABLE + 's.target.v > 1', helpers);
        await fails(CONSTANT, VARIABLE + 's.targets().v > 1', helpers);
        await accepts(VARIABLE + 's.a > 1', helpers);
        await accepts(VARIABLE + 's.targets().toConstant().v > 1', helpers);
    });

    test.each([
        ["'var' must be called on a reference, but 'Calc.a' is an attribute: it is already a variable.", 's.a.var() > 1'],
        ["'var' must be called on a reference, but 'Item.name' is an attribute that is neither a number, nor a boolean, nor an enumeration: the solver cannot change it.",
            "s.items->exists(i | i.name.var() = 'x')"],
        ["'var' must be called on a reference.", 's.items->first().var() = s.first'],
        ["'var' is only supported in the constraints", 's.chosen.var().stay(s.main.var().name)'],
        ["'var' is only supported in the constraints", 's.chosen.var().toConstant() = s.first'],
        ["The options of 'var' are a tuple", 's.picked.var(true)->size() > 1'],
        ["The options of 'var' are max", "s.picked.var(Tuple{encoding = 'other'})->size() > 1"],
        ["The options of 'var' are max", 's.picked.var(Tuple{maximum = 2})->size() > 1'],
        ["The options of 'var' are max", 's.picked.var(Tuple{max = s.k})->size() > 1']
    ])('%s', (expected, constraints) => fails(expected, constraints));
});

describe('Operations in the constraints', () => {
    const PREFERENCE = "'stay' is a constraint: it cannot be a part of a condition, or depend on the variables.";
    const SINGLE = ' needs a single value, and not a collection that the solver computes';
    const UNSUPPORTED = ' is not supported in a constraint on what depends on the solver';
    const NESTED = 'The collections in a collection are not supported in a constraint: use flatten() on it.';

    test.each([
        ["'stay' needs a variable: use var() before it.", "s.chosen.stay('WEAK')"],
        ["'oclIsUndefined' is only supported on references in a constraint.", 's.a.oclIsUndefined()'],
        [PREFERENCE, "s.a > 1 or s.chosen.var().stay('WEAK')"],
        [PREFERENCE, "s.several.var()->forAll(i | i.v.stay('WEAK'))"],
        [PREFERENCE, "if s.a > 1 then s.chosen.var().stay('WEAK') else s.b > 1 endif"],
        ["'stay' is only supported on a reference or on a number", "s.several.var()->select(i | i.w > 1).stay('WEAK')"],
        [`'>'${SINGLE}`, 's.several.var().w > 1'],
        [`'+'${SINGLE}`, '(s.several.var().w + 1)->sum() > 1'],
        [`'or'${SINGLE}`, 's.several.var()->collect(i | i.w > 1) or s.a > 1'],
        [`'>'${SINGLE}`, 's.items->select(i | i.v > s.b).w > 1, s.items.v > 1'],
        [`'startsWith'${UNSUPPORTED}`, "s.chosen.var().name.startsWith('x')"],
        [`'size'${UNSUPPORTED}`, 's.chosen.var().name.size() > 1'],
        [`'+'${UNSUPPORTED}`, "s.chosen.var().name + 'x' = 'xx'"],
        [`'<'${UNSUPPORTED}`, "s.chosen.var().name < 'xx'"],
        [`'closure'${UNSUPPORTED}`, 's.several.var()->closure(i | i.friends)->size() > 1'],
        [NESTED, 's.several.var()->collect(i | i.friends)->size() > 1'],
        [NESTED, 'Sequence{s.several.var(), s.items}->size() > 1'],
        ['ATLc cannot compile this expression in a constraint.', 's.several.var()->iterate(i; n : Integer = 0 | n + i.w) > 1']
    ])('%s: %s', (expected, constraints) => fails(expected, constraints));

    test.each([
        "s.chosen.var().stay('WEAK'), s.a.stay('WEAK'), s.first.flag.stay(), s.first.kind.stay(#weak, 2)",
        "s.items->forAll(i | i.v.stay('WEAK')), s.items->forAll(i | i.linked.var().stay('WEAK'))",
        "if s.k.toConstant() > 1 then s.chosen.var().stay('WEAK') else s.a.stay('WEAK') endif",
        "let i : S!Item = s.first in i.linked.var().stay('WEAK')",
        's.several.var()->forAll(i | i.w > 1), s.items.w.toConstant() > 1',
        "s.items->exists(i | i.name.startsWith('x') and i.v > 1), s.items->closure(i | i.friends)->size() > s.a",
        'Sequence{s.several.var(), s.items}->flatten()->size() > 1',
        'not s.chosen.var().oclIsUndefined() and s.chosen.var() <> OclUndefined',
        's.first.flag implies s.first.kind = #BIG',
        'if s.a > 1 then s.b = 1 else s.b = 2 endif',
        's.several.var()->select(i | i.w > 2)->collect(i | i.v)->sum() < s.k.toConstant()',
        's.several.var()->indexOf(s.chosen.var()) >= 2',
        's.several.var()->union(s.items)->asSet()->size() = s.a',
        's.several.var().w->max() > s.a and s.items.v->min() = 1',
        's.a <= s.items.v, (s.a - s.items.v)->sum() = 2, s.items.v >= s.a and s.a <= 2',
        'let l : Set(S!Item) = s.several.var() in l->size() > s.b'
    ])('accepted: %s', constraints => accepts(constraints));
});

describe('Helpers in the constraints', () => {
    const helpers = `helper context S!Calc def: target : S!Item = self.chosen.var();
        helper context S!Calc def: stays(level : String) : Boolean = self.a.stay(level) and not self.target.oclIsUndefined();
        helper context S!Calc def: selected : OrderedSet(S!Item) = self.items->select(i | i.pickedBy.var() = self);
        helper context S!Calc def: targets : Sequence(S!Item) = self.several.var();
        helper context S!Calc def: each : Boolean = self.items.v > 1 and self.targets->notEmpty();
        helper context S!Item def: isX : Boolean = self.name.startsWith('x');
        helper context S!Item def: total() : Integer = self.w;
        helper context S!Item def: total : Integer = self.v;
        helper def: twice(value : Integer) : Integer = value + value;`;

    test.each([
        "s.target.v > 1, s.stays('WEAK'), s.selected->size() > 1, s.each, s.targets->notEmpty()",
        's.items->forAll(i | i.total() + i.total > i.v)',
        's.several.var()->forAll(i | i.isX and i.total > 1)',
        's.items.total->sum() > thisModule.twice(thisModule.twice(s.a))'
    ])('accepted: %s', constraints => accepts(constraints, helpers));

    test('that the solver cannot compute', async () => {
        await fails("'startsWith' is not supported", 's.chosen.var().isX', helpers);
        await fails("'var' is only supported in the constraints", 's.target.toConstant() = s.first', helpers);
        // the problem is in the helper, or on the call if it is in another file
        const helper = 'helper context S!Calc def: bad : Boolean = self.a.oclIsUndefined();';
        expect(await report('s.bad', helper)).toEqual([expect.stringMatching(/^9 E 'oclIsUndefined' is only supported/)]);
        expect(await report('\ns.bad', '', { '/w/L.atl': `library L; ${helper}` })).toEqual([expect.stringMatching(new RegExp(`^${LINE + 1} E 'oclIsUndefined'`))]);
    });

    test('recursive', async () => {
        expect(await report('s.first.length() > s.a',
            'helper context S!Item def: length() : Integer = if self.next.oclIsUndefined() then self.v else self.next.length() endif;'))
            .toEqual([`${LINE} W 'length' is recursive: it is computed before the resolution, with the current values of the attributes. Use toConstant() on it if this is intended.`]);
        await accepts('s.first.length() > s.a',
            'helper context S!Item def: length() : Integer = if self.next.oclIsUndefined() then 0 else self.next.length() + 1 endif;');
        await fails("'last' is recursive: it cannot use 'var'", 's.first.last() = s.first',
            'helper context S!Item def: last() : S!Item = if self.linked.var().oclIsUndefined() then self else self.linked.var().last() endif;');
    });

    test('nested many times', async () => {
        const nested = Array.from({ length: 40 }, (_, i) => `helper def: f${i + 1}(x : Integer) : Integer = thisModule.f${i}(x) + thisModule.f${i}(x);`);
        await accepts('thisModule.f40(s.a) > 1', ['helper def: f0(x : Integer) : Integer = x;', ...nested].join('\n'));
    });
});

describe('Attributes in the constraints', () => {
    const helper = 'helper context S!Item def: total : Integer = self.v;';

    test('a constant and a variable', async () => {
        const warning = (name: string) => `${LINE} W '${name}' is a constant here, but a variable at line 6: the constraint uses its value before the resolution.`;
        expect(await report('s.a > 1, s.b = s.a.toConstant()')).toEqual([warning('Calc.a')]);
        expect(await report('s.items->forAll(i | i.flag), s.items->exists(i | i.flag.toConstant())')).toEqual([warning('Item.flag')]);
    });

    test.each([
        's.items.v > 1, s.items->select(i | i.total > 1)->size() > 1',
        's.items.v > 1, s.items->select(i | i.v > 1)->size() > 1',
        's.a > 1, s.b = s.k.toConstant()'
    ])('accepted: %s', constraints => accepts(constraints, helper));
});

test('other files are not checked as ATLc', async () => {
    const workspace = await new MemoryWorkspace({
        '/w/Problem.xcore': PROBLEM,
        '/w/M.atl': `-- @atlcompiler emftvm
-- @path S=/w/Problem.xcore
module M; create OUT : Constraints from IN : S;
rule Calc { from s : S!Calc to c : Constraints!Constraint (value <- s.items->iterate(i; n : Integer = 0 | n + i.w)) }`
    }).open();
    expect(workspace.diagnostics('/w/M.atl').filter(d => /constraint/.test(d))).toEqual([]);
});
