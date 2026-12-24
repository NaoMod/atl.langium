import { type AstNode, AstUtils, DefaultScopeProvider, EMPTY_SCOPE, type ReferenceInfo, type Scope, stream, StreamScope, type URI, UriUtils } from 'langium';
import * as ast from './generated/ast.js';

/** The variables that ATL defines, without any declaration. */
export const PREDEFINED_VARIABLES: readonly string[] = ['self', 'thisModule'];

export class AtlScopeProvider extends DefaultScopeProvider {

    override getScope(context: ReferenceInfo): Scope {
        const { container, property } = context;
        switch (`${container.$type}.${property}`) {
            case 'VariableExp.referredVariable':
                return this.variables(container);
            case 'SimpleOutPatternElement.sourceElement':
            case 'ForEachOutPatternElement.sourceElement':
                return this.createScopeForNodes(superRules(AstUtils.getContainerOfType(container, isAnyMatchedRule)).flatMap(r => r.inPattern?.elements ?? []));
            case 'MatchedRule.superRule':
            case 'LazyMatchedRule.superRule':
                return this.createScopeForNodes(rules(container).filter(r => isAnyMatchedRule(r) && r !== container));
            case 'InPatternElement.models':
            case 'SimpleOutPatternElement.model':
                return this.createScopeForNodes(models(container));
            case 'OclModelElement.metamodel':
                return this.createScopeForNodes(models(container).map(m => m.metamodel).filter(m => m !== undefined));
            case 'LibraryRef.unit':
                return this.libraries(context);
            case 'NavigationOrAttributeCallExp.feature':
            case 'OperationCallExp.operation':
                return this.membersOfThisModule(container as ast.NavigationOrAttributeCallExp | ast.OperationCallExp);
            default:
                return EMPTY_SCOPE;
        }
    }

    /** The variables that an expression can use, the closest ones first. */
    protected variables(expression: AstNode): Scope {
        const variables: ast.Variable[] = [];
        for (let node = expression; node.$container; node = node.$container) {
            variables.push(...declaredVariables(node.$container, node));
        }
        return this.createScopeForNodes(variables);
    }

    /** The libraries of the workspace. Several can have the same name: the closest file is preferred. */
    protected libraries(context: ReferenceInfo): Scope {
        const from = AstUtils.getDocument(context.container).uri;
        const libraries = this.indexManager.allElements(ast.Library).toArray();
        return new StreamScope(stream(libraries.sort((a, b) => distance(from, a.documentUri) - distance(from, b.documentUri))));
    }

    /** The helpers without a context and the rules that can be called. The members of other values depend on their type. */
    protected membersOfThisModule(call: ast.NavigationOrAttributeCallExp | ast.OperationCallExp): Scope {
        if (!isThisModule(call.source)) {
            return EMPTY_SCOPE;
        }
        const features = visibleUnits(AstUtils.findRootNode(call) as ast.Unit)
            .flatMap(helpers)
            .filter(h => h.definition && !h.definition.context)
            .map(h => h.definition.feature);
        return ast.isOperationCallExp(call)
            ? this.createScopeForNodes([...features.filter(ast.isOperation), ...rules(call).filter(r => !ast.isMatchedRule(r))])
            : this.createScopeForNodes(features.filter(ast.isAttribute));
    }
}

export function isThisModule(expression: ast.OclExpression | undefined): boolean {
    return ast.isVariableExp(expression) && expression.referredVariable?.$refText === 'thisModule';
}

export function isAnyMatchedRule(node: unknown): node is ast.AnyMatchedRule {
    return ast.isMatchedRule(node) || ast.isLazyMatchedRule(node);
}

/** The variables that a node declares for one of its children. */
function declaredVariables(container: AstNode, child: AstNode): ast.Variable[] {
    if (ast.isLetExp(container)) {
        return child === container.in_ ? [container.variableDeclaration] : [];
    }
    if (ast.isIteratorExp(container)) {
        return child === container.body ? container.iterators : [];
    }
    if (ast.isIterateExp(container)) {
        return child === container.body ? [container.result, ...container.iterators] : [];
    }
    if (ast.isOperation(container)) {
        return container.parameters;
    }
    if (ast.isForStat(container) || ast.isForEachOutPatternElement(container)) {
        return child === container.collection || !container.iterator ? [] : [container.iterator];
    }
    if (ast.isCalledRule(container)) {
        return [...container.parameters, ...ruleVariables(container)];
    }
    if (isAnyMatchedRule(container)) {
        return superRules(container).flatMap(r => [...r.inPattern?.elements ?? [], ...ruleVariables(r)]);
    }
    return [];
}

function ruleVariables(rule: ast.Rule): ast.Variable[] {
    return [...rule.variables, ...rule.outPattern?.elements ?? []];
}

/** A rule and those that it extends, directly or not. */
export function superRules(rule: ast.AnyMatchedRule | undefined): ast.AnyMatchedRule[] {
    const result = new Set<ast.AnyMatchedRule>();
    for (let r = rule; r && !result.has(r); r = r.superRule?.ref) {
        result.add(r);
    }
    return [...result];
}

function moduleOf(node: AstNode): ast.Module | undefined {
    const root = AstUtils.findRootNode(node);
    return ast.isModule(root) ? root : undefined;
}

function models(node: AstNode): ast.OclModel[] {
    const module = moduleOf(node);
    return module ? [...module.outModels, ...module.inModels] : [];
}

function rules(node: AstNode): ast.Rule[] {
    return moduleOf(node)?.elements.filter(ast.isRule) ?? [];
}

export function helpers(unit: ast.Unit): ast.Helper[] {
    return ast.isModule(unit) ? unit.elements.filter(ast.isHelper) : unit.helpers;
}

/** A unit and the libraries that it uses, directly or not. */
export function visibleUnits(unit: ast.Unit): ast.Unit[] {
    const result = new Set<ast.Unit>([unit]);
    for (const u of result) {
        u.libraries.forEach(l => l.unit?.ref && result.add(l.unit.ref));
    }
    return [...result];
}

/** The number of directories to go through between two files. */
function distance(from: URI, to: URI): number {
    return UriUtils.relative(UriUtils.dirname(from), to).split('/').length;
}

const IDENTIFIERS = /<[^<>]*?\sid\s*=\s*(["'])\.?(.*?)\1/g;

/**
 * Whether a variable is an element of the SVG that is the content of a target element of its rule. ATLc defines a
 * variable for each of those that have an id.
 */
export function isSvgElement(expression: ast.VariableExp): boolean {
    const rule = AstUtils.getContainerOfType(expression, ast.isRule);
    const contents = rule?.outPattern?.elements.flatMap(e => e.bindings).filter(b => b.propertyName === 'content').map(b => b.value) ?? [];
    return contents.some(c => ast.isStringExp(c)
        && [...c.stringSymbol.matchAll(IDENTIFIERS)].some(m => m[2] === expression.referredVariable.$refText));
}
