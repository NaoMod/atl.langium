import { readFileSync } from 'node:fs';
import { AstUtils, EmptyFileSystem } from 'langium';
import { parseHelper } from 'langium/test';
import { expect, test } from 'vitest';
import { createAtlServices } from '../../src/language/atl-module.js';
import { isAttribute } from '../../src/language/generated/ast.js';
import { typeToString } from '../../src/typing/types.js';

// In this file, which comes from the repository atol, each helper declares the type that the OCL specification gives to its value
test('the types of the OCL specification', async () => {
    const services = createAtlServices(EmptyFileSystem).Atl;
    const code = readFileSync(new URL('OclSpecTypes.atl', import.meta.url), 'utf8');
    const { parseResult } = await parseHelper(services)(code);
    expect(parseResult.parserErrors).toEqual([]);
    const typing = services.typing.Typings.get(parseResult.value);
    const attributes = AstUtils.streamAst(parseResult.value).filter(isAttribute).toArray();
    const types = (typeOf: (a: typeof attributes[0]) => string) => Object.fromEntries(attributes.map(a => [a.name, typeOf(a)]));
    expect(attributes.length).toBeGreaterThan(100);
    expect(types(a => typeToString(typing.inferredType(a.initExpression)))).toEqual(types(a => typeToString(typing.declaredType(a.type))));
});
