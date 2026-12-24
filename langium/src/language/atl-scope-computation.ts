import { type AstNode, DefaultScopeComputation, type LangiumDocument, type PrecomputedScopes } from 'langium';
import { isMetamodel } from './generated/ast.js';

export class AtlScopeComputation extends DefaultScopeComputation {

    /** A metamodel is named inside a model declaration, but the whole unit can use it. */
    protected override processNode(node: AstNode, document: LangiumDocument, scopes: PrecomputedScopes): void {
        if (isMetamodel(node)) {
            scopes.add(document.parseResult.value, this.descriptions.createDescription(node, node.name, document));
        } else {
            super.processNode(node, document, scopes);
        }
    }
}
