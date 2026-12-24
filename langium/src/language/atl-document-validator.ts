import { type AstNode, DefaultDocumentValidator, type DiagnosticInfo, type LangiumDocument, type LinkingError, type ValidationOptions } from 'langium';
import type { Diagnostic } from 'vscode-languageserver-types';
import { isModule, isVariableExp } from './generated/ast.js';
import { isSvgElement, PREDEFINED_VARIABLES } from './atl-scope-provider.js';

/** ATOL infers the types that are written `INFER!…`. */
const INFERRED = 'INFER';

export class AtlDocumentValidator extends DefaultDocumentValidator {

    protected override processLinkingErrors(document: LangiumDocument, diagnostics: Diagnostic[], _options: ValidationOptions): void {
        for (const { error } of document.references) {
            const problem = error && describe(error, document.parseResult.value);
            if (problem) {
                const info: DiagnosticInfo<AstNode, string> = { node: error.container, property: error.property, index: error.index };
                diagnostics.push(this.toDiagnostic(problem[0], problem[1], info));
            }
        }
    }
}

/** How to report a name without a target, or nothing if ATL accepts it. */
export function describe({ container, property, reference }: LinkingError, root: AstNode): ['error' | 'warning', string] | undefined {
    const name = reference.$refText;
    switch (property) {
        case 'referredVariable':
            return PREDEFINED_VARIABLES.includes(name) || isVariableExp(container) && isSvgElement(container)
                ? undefined
                : ['error', `Variable '${name}' is not defined.`];
        // ATL does not require the declaration of a metamodel. Queries and libraries have no place for it, and a module
        // of ATOL or ATLc can use metamodels that it does not declare, such as Constraints. The warning finds the typos.
        case 'metamodel':
            return isModule(root) && name !== INFERRED
                ? ['warning', `The module does not declare the metamodel '${name}'.`]
                : undefined;
        // The library can be outside of the workspace: its path is given when the transformation is launched
        case 'unit':
            return ['warning', `Library '${name}' is not in the workspace.`];
        case 'superRule':
            return ['error', `There is no matched or lazy rule '${name}' in this module.`];
        case 'sourceElement':
            return ['error', `The rule has no source element '${name}'.`];
        case 'models':
        case 'model':
            return ['error', `The module does not declare the model '${name}'.`];
        // Finding the members of a value requires its type
        case 'feature':
        case 'operation':
            return undefined;
        default:
            return ['error', reference.error!.message];
    }
}
