import { type CstNode, type MaybePromise } from 'langium';
import { DefaultDefinitionProvider } from 'langium/lsp';
import { type DefinitionParams, LocationLink } from 'vscode-languageserver-protocol';
import type { Location } from '../metamodel/model.js';
import type { Metamodels } from '../metamodel/metamodels.js';
import type { AtlServices } from './atl-module.js';
import type { Typings } from '../typing/typings.js';
import { isBinding, isCollectionOperationCallExp, isNavigationOrAttributeCallExp, isOclModelElement, isOperationCallExp } from './generated/ast.js';

export class AtlDefinitionProvider extends DefaultDefinitionProvider {

    protected readonly metamodels: Metamodels;
    protected readonly typings: Typings;

    constructor(services: AtlServices) {
        super(services);
        this.metamodels = services.shared.metamodel.Metamodels;
        this.typings = services.typing.Typings;
    }

    protected override collectLocationLinks(source: CstNode, params: DefinitionParams): MaybePromise<LocationLink[] | undefined> {
        const location = this.findInMetamodel(source);
        return location
            ? [LocationLink.create(location.uri.toString(), location.range, location.range, source.range)]
            : super.collectLocationLinks(source, params);
    }

    /** The declaration of a name in a file that is not written in ATL. */
    protected findInMetamodel(source: CstNode): Location | undefined {
        const node = source.astNode;
        if (isOclModelElement(node) && isProperty(source, 'name')) {
            return this.metamodels.get(node, node.metamodel.$refText)?.find(node.name)?.location;
        }
        const typing = this.typings.get(node);
        const declaration = isBinding(node) && isProperty(source, 'propertyName') ? typing.boundProperty(node)?.declaration
            : isNavigationOrAttributeCallExp(node) && isProperty(source, 'feature') ? typing.property(node)?.declaration
            : (isOperationCallExp(node) || isCollectionOperationCallExp(node)) && isProperty(source, 'operation') ? typing.callTarget(node)
            : undefined;
        return declaration && !('$type' in declaration) ? declaration.location : undefined;
    }
}

/** Whether a leaf gives the value of a property of its node. */
export function isProperty(source: CstNode, name: string): boolean {
    for (let element = source.grammarSource?.$container; element; element = element.$container) {
        if (element.$type === 'Assignment') {
            return (element as unknown as { feature: string }).feature === name;
        }
    }
    // The name of a property can be a keyword, through a rule of its own
    const parent = source.container;
    return parent !== undefined && parent.astNode === source.astNode && parent.length === source.length && isProperty(parent, name);
}
