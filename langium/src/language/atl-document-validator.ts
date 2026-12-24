import { DefaultDocumentValidator, type LangiumDocument, type ValidationOptions } from 'langium';
import { type Diagnostic, DiagnosticSeverity } from 'vscode-languageserver-types';
import { isModule, OclModelElement } from './generated/ast.js';

/** ATOL infers the types that are written `INFER!…`. */
const INFERRED = 'INFER';

export class AtlDocumentValidator extends DefaultDocumentValidator {

    /**
     * ATL does not require the declaration of a metamodel. Queries and libraries have no place for it, and a module of
     * ATOL or ATLc can use metamodels that it does not declare, such as `Constraints`: a warning still finds the typos.
     */
    protected override processLinkingErrors(document: LangiumDocument, diagnostics: Diagnostic[], options: ValidationOptions): void {
        const errors: Diagnostic[] = [];
        super.processLinkingErrors(document, errors, options);
        for (const error of errors) {
            if (error.data?.containerType !== OclModelElement || error.data?.property !== 'metamodel') {
                diagnostics.push(error);
            } else if (isModule(document.parseResult.value) && error.data.refText !== INFERRED) {
                diagnostics.push({
                    ...error,
                    severity: DiagnosticSeverity.Warning,
                    message: `The module does not declare the metamodel '${error.data.refText}'.`
                });
            }
        }
    }
}
