import { type AstNode, AstUtils, type LangiumDocuments, type ValidationAcceptor, type ValidationChecks } from 'langium';
import type { Metamodels } from '../metamodel/metamodels.js';
import { ConstraintChecker } from '../typing/constraint-checker.js';
import { TypeChecker } from '../typing/type-checker.js';
import type { Problem } from '../typing/typing.js';
import type { Typings } from '../typing/typings.js';
import type { AtlServices } from './atl-module.js';
import { compilerOf, declaredVariables, helpers, isAnyMatchedRule, isThisModule, PREDEFINED_VARIABLES, visibleUnits } from './atl-scope-provider.js';
import * as ast from './generated/ast.js';

/** The iterators that accept a single variable. */
const SINGLE_ITERATORS = ['any', 'collect', 'collectNested', 'isUnique', 'one', 'reject', 'select', 'sortedBy'];

/** The strengths that ATLc gives to a constraint. */
const STRENGTHS = ['required', 'strong', 'medium', 'weak'];

/**
 * Register custom validation checks.
 */
export function registerValidationChecks(services: AtlServices) {
    const registry = services.validation.ValidationRegistry;
    const validator = services.validation.AtlValidator;
    const checks: ValidationChecks<ast.AtlAstType> = {
        Module: [validator.checkModels, validator.checkRuleNames, validator.checkHelperSignatures, validator.checkTypes, validator.checkConstraints],
        Library: [validator.checkHelperSignatures, validator.checkTypes],
        Query: [validator.checkHelperSignatures, validator.checkTypes],
        OclModelElement: validator.checkThatClassExists,
        Helper: validator.checkContextOfHelper,
        Operation: validator.checkParameters,
        Rule: [validator.checkThatRuleStartsWithCapital, validator.checkRuleVariables, validator.checkRefining],
        OutPatternElement: validator.checkOutPatternElement,
        Variable: [validator.checkThatNameIsNotPredefined, validator.checkThatNameIsNotDeclaredAround],
        IteratorExp: validator.checkIterators,
        IterateExp: validator.checkIterators,
        VariableExp: [validator.checkSelf, validator.checkTargetInSourcePattern, validator.checkInheritedVariable],
        SuperExp: validator.checkSuper,
        OperationCallExp: validator.checkResolveTemp,
        BindingStat: validator.checkAssignment,
        Binding: validator.checkStrengths
    };
    registry.register(checks, validator);
}

/** The rules of the official compilers (ATL-WFR.atl, and ATLWFR.atl for EMFTVM), and the types. */
export class AtlValidator {

    private readonly documents: LangiumDocuments;
    private readonly metamodels: Metamodels;
    private readonly typings: Typings;

    constructor(services: AtlServices) {
        this.documents = services.shared.workspace.LangiumDocuments;
        this.metamodels = services.shared.metamodel.Metamodels;
        this.typings = services.typing.Typings;
    }

    // ---- names

    checkModels(module: ast.Module, accept: ValidationAcceptor): void {
        for (const model of duplicates([...module.outModels, ...module.inModels], m => m.name)) {
            accept('error', `The model '${model.name}' is already declared.`, { node: model, property: 'name' });
        }
    }

    checkRuleNames(module: ast.Module, accept: ValidationAcceptor): void {
        for (const rule of duplicates(module.elements.filter(ast.isRule), r => r.name)) {
            accept('error', 'Rule names must be unique.', { node: rule, property: 'name' });
        }
    }

    checkThatRuleStartsWithCapital(rule: ast.Rule, accept: ValidationAcceptor): void {
        const firstChar = rule.name?.substring(0, 1) ?? '';
        if (firstChar.toUpperCase() !== firstChar) {
            accept('warning', 'Rule name should start with a capital.', { node: rule, property: 'name' });
        }
    }

    /** Helpers can share a name if they have other contexts or, for operations, other types of parameters. */
    checkHelperSignatures(unit: ast.Unit, accept: ValidationAcceptor): void {
        const features = helpers(unit).map(h => h.definition?.feature).filter(f => f?.name);
        const signature = (feature: ast.OclFeature) => [
            feature.$type, feature.name, textOf(feature.$container.context?.type),
            ...ast.isOperation(feature) ? feature.parameters.map(p => textOf(p.type)) : []
        ].join('\n');
        for (const feature of duplicates(features, signature)) {
            accept('error', `The helper '${feature.name}' is already declared with the same context and parameters.`, { node: feature, property: 'name' });
        }
    }

    checkParameters(operation: ast.Operation, accept: ValidationAcceptor): void {
        for (const parameter of duplicates(operation.parameters, p => p.varName)) {
            accept('error', `The parameter '${parameter.varName}' is already declared in this operation.`, { node: parameter, property: 'varName' });
        }
    }

    checkRuleVariables(rule: ast.Rule, accept: ValidationAcceptor): void {
        const elements = [...isAnyMatchedRule(rule) ? rule.inPattern?.elements ?? [] : [], ...rule.variables, ...rule.outPattern?.elements ?? []];
        for (const element of duplicates(elements, e => e.varName)) {
            accept('error', `An element or a variable named '${element.varName}' is already declared in this rule.`, { node: element, property: 'varName' });
        }
    }

    checkIterators(loop: ast.IteratorExp | ast.IterateExp, accept: ValidationAcceptor): void {
        const variables = ast.isIterateExp(loop) && loop.result ? [...loop.iterators, loop.result] : loop.iterators;
        for (const variable of duplicates<ast.Iterator | ast.VariableDeclaration>(variables, v => v.varName)) {
            accept('error', `A variable named '${variable.varName}' is already declared in this loop.`, { node: variable, property: 'varName' });
        }
        if (ast.isIteratorExp(loop) && loop.iterators.length > 1 && SINGLE_ITERATORS.includes(loop.name)) {
            accept('error', `The iterator '${loop.name}' accepts a single variable.`, { node: loop.iterators[1] });
        }
    }

    checkThatNameIsNotPredefined(variable: ast.Variable, accept: ValidationAcceptor): void {
        if (PREDEFINED_VARIABLES.includes(variable.varName)) {
            accept('error', `'${variable.varName}' is not a valid name for a variable.`, { node: variable, property: 'varName' });
        }
    }

    checkThatNameIsNotDeclaredAround(variable: ast.Variable, accept: ValidationAcceptor): void {
        const owner = variable.$container;
        if (!variable.varName || !ast.isLetExp(owner) && !ast.isIteratorExp(owner) && !ast.isIterateExp(owner)) {
            return;
        }
        for (let node: AstNode = owner; node.$container && !ast.isRule(node); node = node.$container) {
            if (declaredVariables(node.$container, node).some(v => v !== variable && v.varName === variable.varName)) {
                accept('warning', `The variable '${variable.varName}' hides another one.`, { node: variable, property: 'varName' });
                return;
            }
        }
    }

    // ---- constructs that are not allowed everywhere

    checkContextOfHelper(helper: ast.Helper, accept: ValidationAcceptor): void {
        const type = helper.definition?.context?.type;
        if (ast.isCollectionType(type) && compilerOf(helper)?.startsWith('atl')) {
            accept('error', 'This compiler does not support helpers on collections.', { node: type });
        }
    }

    checkSelf(variable: ast.VariableExp, accept: ValidationAcceptor): void {
        if (variable.referredVariable?.$refText !== 'self' || variable.referredVariable.ref) {
            return;
        }
        const feature = AstUtils.getContainerOfType(variable, ast.isOclFeature);
        if (AstUtils.getContainerOfType(variable, ast.isRule)) {
            accept('error', "'self' cannot be used in a rule.", { node: variable });
        } else if (feature && !feature.$container.context) {
            // The other compilers accept it, as another name of thisModule
            accept(compilerOf(variable) === 'emftvm' ? 'error' : 'warning', "'self' should only be used in a helper with a context.", { node: variable });
        }
    }

    checkSuper(expression: ast.SuperExp, accept: ValidationAcceptor): void {
        if (!AstUtils.getContainerOfType(expression, ast.isOclFeature)?.$container.context) {
            accept('error', "'super' can only be used in a helper with a context.", { node: expression });
        }
    }

    checkResolveTemp(call: ast.OperationCallExp, accept: ValidationAcceptor): void {
        if (call.operation?.$refText !== 'resolveTemp' || !isThisModule(call.source)) {
            return;
        }
        if (AstUtils.getContainerOfType(call, ast.isInPattern)) {
            accept('error', "'resolveTemp' cannot be called in a source pattern: the rules are not applied yet.", { node: call, property: 'operation' });
        } else if (AstUtils.getContainerOfType(call, ast.isAttribute) && compilerOf(call) !== 'emftvm') {
            accept('error', "'resolveTemp' cannot be called in an attribute.", { node: call, property: 'operation' });
        }
    }

    checkTargetInSourcePattern(variable: ast.VariableExp, accept: ValidationAcceptor): void {
        if (AstUtils.getContainerOfType(variable, ast.isInPattern) && ast.isOutPatternElement(variable.referredVariable?.ref)) {
            accept('error', `The target element '${variable.referredVariable.$refText}' cannot be used in a source pattern.`, { node: variable });
        }
    }

    checkInheritedVariable(variable: ast.VariableExp, accept: ValidationAcceptor): void {
        const declaration = variable.referredVariable?.ref;
        const rule = declaration && AstUtils.getContainerOfType(declaration, ast.isRule);
        if (rule && rule !== AstUtils.getContainerOfType(variable, ast.isRule) && compilerOf(variable) === 'emftvm') {
            accept('error', `EMFTVM cannot use '${variable.referredVariable.$refText}', which is declared in the rule '${rule.name}'.`, { node: variable });
        }
    }

    checkAssignment(statement: ast.BindingStat, accept: ValidationAcceptor): void {
        const { source } = statement;
        const isVariable = ast.isVariableExp(source) && !(PREDEFINED_VARIABLES.includes(source.referredVariable?.$refText) && !source.referredVariable.ref);
        if (!isVariable && !ast.isNavigationOrAttributeCallExp(source)) {
            accept('error', 'Only a property, an attribute or a variable can be assigned.', { node: statement, property: 'source' });
        }
    }

    checkRefining(rule: ast.Rule, accept: ValidationAcceptor): void {
        const isRefiningModule = rule.$container.isRefining;
        if (isAnyMatchedRule(rule) && rule.isRefining && !isRefiningModule) {
            accept('error', 'A refining rule needs a module in refining mode.', { node: rule, property: 'isRefining' });
        }
        if (isRefiningModule && compilerOf(rule) === 'atl2010') {
            if (ast.isLazyMatchedRule(rule)) {
                accept('error', 'This compiler does not support lazy rules in refining mode.', { node: rule, property: 'name' });
            }
            if (rule.actionBlock) {
                accept('error', "This compiler does not support 'do' in refining mode.", { node: rule, property: 'actionBlock' });
            }
        }
    }

    checkOutPatternElement(element: ast.OutPatternElement, accept: ValidationAcceptor): void {
        const compiler = compilerOf(element);
        if (ast.isForEachOutPatternElement(element) && compiler === 'emftvm') {
            accept('error', "EMFTVM does not support 'distinct … foreach'.", { node: element, property: 'varName' });
        } else if (ast.isForEachOutPatternElement(element) && compiler === 'atl2010') {
            const isRefining = AstUtils.getContainerOfType(element, ast.isModule)?.isRefining;
            accept(isRefining ? 'error' : 'warning', `'distinct … foreach' is ${isRefining ? 'not supported in refining mode' : 'deprecated'}: use a lazy rule.`,
                { node: element, property: 'varName' });
        }
        // The rules of ATOL and ATLc also create elements of metamodels that the module does not declare
        const module = AstUtils.getContainerOfType(element, ast.isModule);
        const metamodel = ast.isOclModelElement(element.type) ? element.type.metamodel?.$refText : undefined;
        const declares = (models: ast.OclModel[]) => models.some(m => m.metamodel?.name === metamodel);
        if (module && metamodel && !declares(module.outModels) && (declares(module.inModels) || compiler === 'emftvm')) {
            accept('error', `No target model of the module has the metamodel '${metamodel}'.`, { node: element, property: 'type' });
        }
    }

    // ---- constraints of ATLc

    /** The strengths of the constraints, for both compilers of ATLc. */
    checkStrengths(binding: ast.Binding, accept: ValidationAcceptor): void {
        const { type } = binding.$container;
        if (!ast.isOclModelElement(type) || type.metamodel?.$refText !== 'Constraints' || compilerOf(binding)) {
            return;
        }
        for (const call of AstUtils.streamAst(binding).filter(ast.isOperationCallExp)) {
            if (call.operation?.$refText === 'stay') {
                this.checkStay(call, accept);
            }
        }
    }

    /** The values of the bindings that give constraints are not computed: the solvers of ATLc use what they describe. */
    checkConstraints(module: ast.Module, accept: ValidationAcceptor): void {
        if (compilerOf(module)) {
            return;
        }
        for (const { severity, node, message } of new ConstraintChecker(this.typings.get(module), module).check()) {
            accept(severity, message, { node });
        }
    }

    private checkStay(call: ast.OperationCallExp, accept: ValidationAcceptor): void {
        const [strength, weight] = call.arguments;
        const name = ast.isStringExp(strength) ? strength.stringSymbol : ast.isEnumLiteralExp(strength) ? strength.name : undefined;
        if (name !== undefined && !STRENGTHS.includes(name.toLowerCase())) {
            accept('error', `'${name}' is not a strength: use ${STRENGTHS.map(s => s.toUpperCase()).join(', ')}.`, { node: strength });
        }
        if (weight && !ast.isIntegerExp(weight) && !ast.isRealExp(weight) && !ast.isStringExp(weight)) {
            accept('error', "The weight of 'stay' must be a literal.", { node: weight });
        }
    }

    // ---- types

    checkThatClassExists(element: ast.OclModelElement, accept: ValidationAcceptor): void {
        const metamodel = this.metamodels.get(element, element.metamodel?.$refText);
        if (metamodel && element.name && !metamodel.find(element.name)) {
            accept('error', `The metamodel '${element.metamodel.$refText}' has no class '${element.name}'.`, { node: element, property: 'name' });
        }
    }

    checkTypes(unit: ast.Unit, accept: ValidationAcceptor): void {
        const typing = this.typings.get(unit);
        const constraints = compilerOf(unit) ? undefined : new ConstraintChecker(typing, unit);
        const problems = new TypeChecker(typing, constraints).check(unit);
        const isKnown = this.membersOutside(unit);
        for (const problem of problems) {
            const { severity, node, message } = problem;
            if (!isKnown(problem)) {
                accept(severity, message, { node, property: nameProperty(problem) });
            }
        }
    }

    /**
     * Tells the unknown members that a unit cannot see, but that exist when it runs: a library can call the helpers and
     * the rules of the units that use it, and any helper may come from a library that is not in the workspace.
     */
    private membersOutside(unit: ast.Unit): (problem: Problem) => boolean {
        const isMissing = visibleUnits(unit).some(u => u.libraries.some(l => !l.unit?.ref));
        const names = new Set<string>();
        const users = !ast.isLibrary(unit) ? [] : this.documents.all.map(d => d.parseResult.value as ast.Unit)
            .filter(u => u !== unit && visibleUnits(u).includes(unit)).toArray();
        for (const user of users.flatMap(visibleUnits)) {
            helpers(user).forEach(h => h.definition?.feature && names.add(h.definition.feature.name));
            if (ast.isModule(user)) {
                user.elements.filter(ast.isRule).forEach(r => names.add(r.name));
            }
        }
        const isUnused = ast.isLibrary(unit) && users.length === 0;
        return ({ kind, node }) => {
            if (kind === 'unknown-rule') {
                return isMissing || ast.isLibrary(unit);
            }
            if (kind !== 'unknown-property' && kind !== 'unknown-operation' || ast.isBinding(node)) {
                return false;
            }
            const name = memberName(node);
            return isMissing || name !== undefined && names.has(name)
                || isUnused && 'source' in node && isThisModule(node.source as ast.OclExpression);
        };
    }
}

function memberName(node: AstNode): string | undefined {
    return ast.isNavigationOrAttributeCallExp(node) ? node.feature?.$refText
        : ast.isOperationCallExp(node) || ast.isCollectionOperationCallExp(node) ? node.operation?.$refText
        : undefined;
}

/** What to underline: the name that is not known, rather than the whole expression. */
function nameProperty({ kind, node }: Problem): string | undefined {
    if (!kind.startsWith('unknown') && kind !== 'collection-kind') {
        return undefined;
    }
    return ast.isNavigationOrAttributeCallExp(node) ? 'feature'
        : ast.isOperationCallExp(node) || ast.isCollectionOperationCallExp(node) ? 'operation'
        : ast.isOperatorCallExp(node) ? 'operationName'
        : ast.isIteratorExp(node) ? 'name'
        : ast.isBinding(node) ? 'propertyName'
        : undefined;
}

/** The elements that share their key with another one. */
function duplicates<T>(elements: readonly T[], key: (element: T) => string | undefined): T[] {
    const counts = new Map<string, number>();
    for (const k of elements.map(key)) {
        if (k !== undefined) {
            counts.set(k, (counts.get(k) ?? 0) + 1);
        }
    }
    return elements.filter(e => (counts.get(key(e) ?? '') ?? 0) > 1);
}

/** The code of a type, without its spaces. */
function textOf(type: ast.OclType | undefined): string {
    return type?.$cstNode?.text.replace(/\s+/g, '') ?? '';
}
