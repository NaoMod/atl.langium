import { type AstNode, AstUtils, DefaultDocumentValidator, type DiagnosticInfo, type LangiumDocument, type LinkingError, type ValidationOptions } from 'langium';
import { type Diagnostic, DiagnosticSeverity } from 'vscode-languageserver-types';
import { isModule } from './generated/ast.js';
import { type Metamodels, metamodelDeclarations } from '../metamodel/metamodels.js';
import { INFERRED } from '../typing/typing.js';
import type { AtlServices } from './atl-module.js';
import { svgElements, PREDEFINED_VARIABLES } from './atl-scope-provider.js';

export class AtlDocumentValidator extends DefaultDocumentValidator {

    private readonly metamodels: Metamodels;

    constructor(services: AtlServices) {
        super(services);
        this.metamodels = services.shared.metamodel.Metamodels;
    }

    protected override processLinkingErrors(document: LangiumDocument, diagnostics: Diagnostic[], _options: ValidationOptions): void {
        for (const { error } of document.references) {
            if (error?.property === 'metamodel' && this.metamodels.isPredefined(error.container, error.reference.$refText)) {
                continue;
            }
            const problem = error && describe(error, document.parseResult.value);
            if (problem) {
                const info: DiagnosticInfo<AstNode, string> = { node: error.container, property: error.property, index: error.index };
                diagnostics.push(this.toDiagnostic(problem[0], problem[1], info));
            }
        }
        for (const { message, range } of this.metamodels.getProblems(document)) {
            diagnostics.push({ message, range, severity: DiagnosticSeverity.Warning, source: this.getSource() });
        }
    }
}

function isDeclaredInComment(node: AstNode, metamodel: string): boolean {
    return metamodelDeclarations(AstUtils.getDocument(node).textDocument).some(d => d.name === metamodel);
}

/** How to report a name without a target, or nothing if ATL accepts it. */
export function describe({ container, property, reference }: LinkingError, root: AstNode): ['error' | 'warning', string] | undefined {
    const name = reference.$refText;
    switch (property) {
        case 'referredVariable':
            return PREDEFINED_VARIABLES.includes(name) || svgElements(container).has(name)
                ? undefined
                : ['error', `Variable '${name}' is not defined.`];
        // ATL does not require the declaration of a metamodel. Queries and libraries have no place for it, and a module
        // of ATOL or ATLc can use metamodels that it does not declare, such as Constraints. The warning finds the typos.
        case 'metamodel':
            return isModule(root) && name !== INFERRED && !isDeclaredInComment(container, name)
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
