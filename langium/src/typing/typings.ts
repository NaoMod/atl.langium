import { type AstNode, AstUtils, DocumentState, URI } from 'langium';
import type { AtlServices } from '../language/atl-module.js';
import { compilerOf, SIGNATURES_SCHEME, visibleUnits } from '../language/atl-scope-provider.js';
import * as ast from '../language/generated/ast.js';
import type { Metamodel } from '../metamodel/model.js';
import { ENGINE_SIGNATURES } from './engine-signatures.js';
import { ATLC_SIGNATURES, ATOL_SIGNATURES, OCL_SIGNATURES } from './signatures.js';
import { Typing } from './typing.js';

/** Gives the types of the units. They are inferred again after each change of the workspace. */
export class Typings {

    private typings = new WeakMap<AstNode, Typing>();
    private libraries?: Record<'atl' | 'atol' | 'atlc', ast.Library>;

    constructor(private readonly services: AtlServices) {
        services.shared.workspace.DocumentBuilder.onBuildPhase(DocumentState.IndexedContent, () => {
            this.typings = new WeakMap();
        });
    }

    /** The types of the unit that contains a node. */
    get(node: AstNode): Typing {
        const unit = AstUtils.findRootNode(node) as ast.Unit;
        let typing = this.typings.get(unit);
        if (!typing) {
            typing = this.create(unit);
            this.typings.set(unit, typing);
        }
        return typing;
    }

    private create(unit: ast.Unit): Typing {
        this.libraries ??= {
            atl: this.parse('ATL', OCL_SIGNATURES + ENGINE_SIGNATURES.trimStart()),
            atol: this.parse('ATOL', ATOL_SIGNATURES),
            atlc: this.parse('ATLc', ATLC_SIGNATURES)
        };
        const { atl, atol, atlc } = this.libraries;
        // The compilers of ATL do not have the operations of ATOL and ATLc
        const isAtl = compilerOf(unit) !== undefined;
        const signatures = isAtl ? [atl] : [atl, atol, atlc];
        return new Typing({
            units: visibleUnits(unit),
            signatures,
            fallback: isAtl ? undefined : atlc,
            metamodel: (node, name) => this.metamodel(node, name, unit, signatures)
        });
    }

    /** A library often relies on the metamodels of the units that use it. */
    private metamodel(node: AstNode, name: string, unit: ast.Unit, signatures: ast.Unit[]): Metamodel | undefined {
        const { Metamodels } = this.services.shared.metamodel;
        return signatures.includes(AstUtils.findRootNode(node) as ast.Unit)
            ? name === 'Ecore' ? Metamodels.ecore : undefined
            : Metamodels.get(node, name) ?? Metamodels.get(unit, name);
    }

    private parse(name: string, signatures: string): ast.Library {
        const document = this.services.shared.workspace.LangiumDocumentFactory
            .fromString<ast.Library>(signatureLibrary(name, signatures), URI.parse(`${SIGNATURES_SCHEME}:/${name}.atl`));
        return document.parseResult.value;
    }
}

/** The code of a library with an operation for each line. */
export function signatureLibrary(name: string, signatures: string): string {
    return [`library ${name};`, ...signatures.trim().split('\n').map(s => `helper ${s} = OclUndefined;`)].join('\n');
}
