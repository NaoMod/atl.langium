import { EmptyFileSystem } from 'langium';
import { parseHelper } from 'langium/test';
import { expect, test } from 'vitest';
import { createAtlServices } from '../../src/language/atl-module.js';
import type { Library } from '../../src/language/generated/ast.js';
import { ENGINE_SIGNATURES } from '../../src/typing/engine-signatures.js';
import { ATLC_SIGNATURES, ATOL_SIGNATURES, OCL_SIGNATURES } from '../../src/typing/signatures.js';
import { signatureLibrary } from '../../src/typing/typings.js';

test.each(Object.entries({ OCL_SIGNATURES, ATOL_SIGNATURES, ATLC_SIGNATURES, ENGINE_SIGNATURES }))('%s can be parsed', async (name, signatures) => {
    const { parseResult } = await parseHelper<Library>(createAtlServices(EmptyFileSystem).Atl)(signatureLibrary(name, signatures));
    expect(parseResult.parserErrors).toEqual([]);
    expect(parseResult.value.helpers.length).toBe(signatures.trim().split('\n').length);
});
