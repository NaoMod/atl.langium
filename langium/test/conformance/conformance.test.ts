import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EmptyFileSystem, type AstNode, isAstNode, isReference } from 'langium';
import { describe, expect, test } from 'vitest';
import { createAtlServices } from '../../src/language/atl-module.js';

/**
 * Compares our parser with the one of Eclipse ATL, whose results are in expected.jsonl. See README.md.
 */
interface Expected {
    name: string
    problems: string[]
    ast?: unknown
}

const parser = createAtlServices(EmptyFileSystem).Atl.parser.LangiumParser;

/** Eclipse ATL also reports name problems, such as an unknown super rule, when it parses. */
const isSyntaxProblem = (problem: string) => !/was not found for|found several/.test(problem);

function readExpected(file: string): Expected[] {
    return readFileSync(file, 'utf-8').split('\n').filter(line => line).map(line => JSON.parse(line));
}

function check(source: string, expected: Expected): void {
    const result = parser.parse(source);
    const errors = [...result.lexerErrors, ...result.parserErrors].map(e => e.message);
    if (expected.problems.some(isSyntaxProblem)) {
        expect(errors, `Eclipse ATL rejects it: ${expected.problems[0]}`).not.toEqual([]);
    } else {
        expect(errors).toEqual([]);
        if (expected.ast) {
            expect(toReference(result.value)).toEqual(expected.ast);
        }
    }
}

describe('Same result as Eclipse ATL', () => {
    const sources = new Map(('\n' + readFileSync(join(__dirname, 'cases.txt'), 'utf-8')).split('\n=== ').slice(1)
        .map(part => [part.slice(0, part.indexOf('\n')), part.slice(part.indexOf('\n') + 1)]));
    const expected = readExpected(join(__dirname, 'expected.jsonl'));

    test('every case has an expected result', () => {
        expect(expected.map(e => e.name)).toEqual([...sources.keys()]);
    });
    test.each(expected)('$name', e => check(sources.get(e.name)!, e));
});

const { ATL_CORPUS, ATL_CORPUS_EXPECTED } = process.env;
describe.runIf(ATL_CORPUS && ATL_CORPUS_EXPECTED)('Same result as Eclipse ATL on a corpus', () => {
    test.each(ATL_CORPUS_EXPECTED ? readExpected(ATL_CORPUS_EXPECTED) : [])('$name', e =>
        check(readFileSync(join(ATL_CORPUS!, e.name), 'utf-8'), e));
});

const TYPES: Record<string, string> = { GenericCollection: 'CollectionType', DefaultOclType: 'OclType', InPatternElement: 'SimpleInPatternElement' };

/** The properties whose name differs in the ATL metamodel. */
const PROPERTIES: Record<string, string> = {
    'OclFeatureDefinition.context': 'context_',
    'OclContextDefinition.type': 'context_',
    'LetExp.variableDeclaration': 'variable',
    'TupleExp.elements': 'tuplePart',
    'OclModelElement.metamodel': 'model',
    'LibraryRef.unit': 'name',
    'NavigationOrAttributeCallExp.feature': 'name',
    'OperationCallExp.operation': 'operationName',
    'CollectionOperationCallExp.operation': 'operationName'
};

/** Our references that are only names in the ATL metamodel. */
const NAMES = ['LibraryRef.unit', 'NavigationOrAttributeCallExp.feature', 'OperationCallExp.operation', 'CollectionOperationCallExp.operation'];

/** Gives our tree the shape of the ATL metamodel, where a property with its default value is absent. */
function toReference(node: AstNode): unknown {
    const type = TYPES[node.$type] ?? node.$type;
    const result: Record<string, unknown> = { $type: type };
    for (const [name, value] of Object.entries(node)) {
        const isTypeName = name === 'name' && type !== 'OclModelElement' && /^(Ocl|OclAny|Tuple|Map|Integer|Real|Boolean|String|Sequence|Set|OrderedSet|Bag|Collection)Type$/.test(type);
        const isDefault = value === undefined || value === false || value === 0 || Array.isArray(value) && value.length === 0;
        if (name.startsWith('$') || isTypeName || isDefault) {
            continue;
        }
        const key = `${node.$type}.${name}`;
        result[PROPERTIES[key] ?? name] = NAMES.includes(key) && isReference(value) ? value.$refText
            : Array.isArray(value) ? value.map(toValue) : toValue(value);
    }
    return result;
}

function toValue(value: unknown): unknown {
    if (isReference(value)) {
        return { $ref: value.$refText };
    }
    if (isAstNode(value)) {
        return value.$type === 'Metamodel' ? { $ref: (value as AstNode & { name: string }).name } : toReference(value);
    }
    return value;
}
