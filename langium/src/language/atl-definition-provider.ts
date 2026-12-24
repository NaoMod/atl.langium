import { type CstNode, type MaybePromise } from 'langium';
import { DefaultDefinitionProvider } from 'langium/lsp';
import { type DefinitionParams, LocationLink } from 'vscode-languageserver-protocol';
import type { Location } from '../metamodel/model.js';
import type { Metamodels } from '../metamodel/metamodels.js';
import type { AtlServices } from './atl-module.js';
import { isOclModelElement } from './generated/ast.js';

export class AtlDefinitionProvider extends DefaultDefinitionProvider {

    protected readonly metamodels: Metamodels;

    constructor(services: AtlServices) {
        super(services);
        this.metamodels = services.shared.metamodel.Metamodels;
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
        return isOclModelElement(node) && isProperty(source, 'name')
            ? this.metamodels.get(node, node.metamodel.$refText)?.find(node.name)?.location
            : undefined;
    }
}

function isProperty(source: CstNode, name: string): boolean {
    for (let element = source.grammarSource?.$container; element; element = element.$container) {
        if (element.$type === 'Assignment') {
            return (element as unknown as { feature: string }).feature === name;
        }
    }
    return false;
}
