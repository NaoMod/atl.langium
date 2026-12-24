import { type AstNode, type CstNode, DefaultNameProvider, DefaultScopeComputation, GrammarUtils, type LangiumDocument, type AstNodeDescription, type PrecomputedScopes, MultiMap } from 'langium';

/** ATL calls the name of a variable `varName`, as its metamodel does. */
export class AtlNameProvider extends DefaultNameProvider {

    override getName(node: AstNode): string | undefined {
        const { varName } = node as { varName?: unknown };
        return typeof varName === 'string' ? varName : super.getName(node);
    }

    override getNameNode(node: AstNode): CstNode | undefined {
        return GrammarUtils.findNodeForProperty(node.$cstNode, 'varName') ?? super.getNameNode(node);
    }
}

/** Only units are visible from other files, through `uses`. AtlScopeProvider finds the names of a unit in its tree. */
export class AtlScopeComputation extends DefaultScopeComputation {

    override async computeExports(document: LangiumDocument): Promise<AstNodeDescription[]> {
        return this.computeExportsForNode(document.parseResult.value, document, () => []);
    }

    override async computeLocalScopes(): Promise<PrecomputedScopes> {
        return new MultiMap();
    }
}
