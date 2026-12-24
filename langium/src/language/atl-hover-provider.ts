import { AstUtils, CstUtils, type LangiumDocument, type AstNode, type CstNode, type MaybePromise } from 'langium';
import type { HoverProvider } from 'langium/lsp';
import type { Hover, HoverParams } from 'vscode-languageserver-protocol';
import type { ClassOperation } from '../metamodel/model.js';
import type { Metamodels } from '../metamodel/metamodels.js';
import { type CallTarget, operationName, type Property, type Typing } from '../typing/typing.js';
import type { Typings } from '../typing/typings.js';
import { type Type, typeOfElement, typeToString } from '../typing/types.js';
import { isProperty } from './atl-definition-provider.js';
import type { AtlServices } from './atl-module.js';
import * as ast from './generated/ast.js';

/** Shows the type of what is under the cursor. */
export class AtlHoverProvider implements HoverProvider {

    protected readonly metamodels: Metamodels;
    protected readonly typings: Typings;

    constructor(services: AtlServices) {
        this.metamodels = services.shared.metamodel.Metamodels;
        this.typings = services.typing.Typings;
    }

    getHoverContent(document: LangiumDocument, params: HoverParams): MaybePromise<Hover | undefined> {
        const root = document.parseResult.value.$cstNode;
        const leaf = root && CstUtils.findLeafNodeAtOffset(root, document.textDocument.offsetAt(params.position));
        const content = leaf && this.describe(leaf);
        return content ? { contents: { kind: 'markdown', value: '```atl\n' + content.text + '\n```' }, range: content.range.range } : undefined;
    }

    protected describe(leaf: CstNode): { text: string, range: CstNode } | undefined {
        const node = leaf.astNode;
        const typing = this.typings.get(node);
        const name = this.describeName(leaf, node, typing);
        if (name) {
            return { text: name, range: leaf };
        }
        // The other tokens stand for the expression that they are part of
        const expression = AstUtils.getContainerOfType(node, ast.isOclExpression);
        return expression === node && expression.$cstNode && !ast.isOclType(expression)
            ? { text: typeToString(typing.inferredType(expression)), range: expression.$cstNode }
            : undefined;
    }

    /** What a name denotes, if the leaf is one. */
    protected describeName(leaf: CstNode, node: AstNode, typing: Typing): string | undefined {
        if (ast.isVariableExp(node)) {
            return `${node.referredVariable.$refText} : ${typeToString(typing.inferredType(node))}`;
        }
        if ((ast.isVariable(node) || ast.isTuplePart(node)) && isProperty(leaf, 'varName')) {
            return `${node.varName} : ${typeToString(typing.variableType(node))}`;
        }
        if (ast.isNavigationOrAttributeCallExp(node) && isProperty(leaf, 'feature')) {
            const property = typing.property(node);
            return withResult(property ? propertyToString(property, typing) : node.feature.$refText, typing.inferredType(node));
        }
        if (ast.isBinding(node) && isProperty(leaf, 'propertyName')) {
            const property = typing.boundProperty(node);
            return property && propertyToString(property, typing);
        }
        if ((ast.isOperationCallExp(node) || ast.isCollectionOperationCallExp(node)) && isProperty(leaf, 'operation')
            || ast.isOperatorCallExp(node) && isProperty(leaf, 'operationName')) {
            const target = typing.callTarget(node);
            return withResult(target ? targetToString(target, typing) : `${operationName(node)}(…)`, typing.inferredType(node));
        }
        if (ast.isOclFeature(node) && isProperty(leaf, 'name')) {
            return typing.helperToString(node);
        }
        if (ast.isRule(node) && isProperty(leaf, 'name')) {
            return targetToString(node, typing);
        }
        if (ast.isOclModelElement(node)) {
            const classifier = this.metamodels.get(node, node.metamodel.$refText)?.find(node.name);
            const superTypes = classifier?.superTypeRefs.map(ref => ref()?.name).filter(n => n !== undefined) ?? [];
            return classifier && `${classifier.abstract ? 'abstract ' : ''}${classifier.kind} ${node.metamodel.$refText}!${node.name}`
                + (superTypes.length ? ` extends ${superTypes.join(', ')}` : '');
        }
        return undefined;
    }
}

/** Adds the type of a call, unless the declaration already ends with it. */
function withResult(declaration: string, type: Type): string {
    const result = ` : ${typeToString(type)}`;
    return declaration.endsWith(result) ? declaration : `${declaration}\n-- ${typeToString(type)}`;
}

export function propertyToString({ name, type, declaration }: Property, typing: Typing): string {
    if (ast.isAttribute(declaration)) {
        return typing.helperToString(declaration);
    }
    const owner = declaration && 'owner' in declaration ? `${declaration.owner.owner.name}!${declaration.owner.name}.` : '';
    return `${owner}${name} : ${typeToString(type)}`;
}

export function targetToString(target: CallTarget, typing: Typing): string {
    if (ast.isOperation(target)) {
        return typing.helperToString(target);
    }
    if (ast.isRule(target)) {
        return `rule ${typeToString(typing.ruleResultType(target))}`;
    }
    return operationToString(target);
}

function operationToString(operation: ClassOperation): string {
    const { name, owner } = operation;
    const parameters = operation.parameters.map(p => `${p.name} : ${typeToString(typeOfElement(p))}`);
    return `${owner.owner.name}!${owner.name}.${name}(${parameters.join(', ')}) : ${typeToString(typeOfElement(operation))}`;
}
