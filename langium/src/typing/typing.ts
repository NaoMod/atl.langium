/****************************************************************
 *  Copyright (C) 2026 IMT Atlantique
 *
 *  This program and the accompanying materials are made
 *  available under the terms of the Eclipse Public License 2.0
 *  which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 *  Contributors:
 *    - Théo Le Calvar
 *
 *  SPDX-License-Identifier: EPL-2.0
 ****************************************************************/

// Translated from fr.eseo.atl.typing, in the repository atol

import { type AstNode, AstUtils } from 'langium';
import * as ast from '../language/generated/ast.js';
import { isAnyMatchedRule, superRules, svgElements } from '../language/atl-scope-provider.js';
import type { ClassOperation, Metamodel, Property as ClassProperty } from '../metamodel/model.js';
import {
    ANY, BOOLEAN, collectionOf, type CollectionKind, type CollectionType, collectKind, commonSupertype, conformsTo, INTEGER, isUnknownOrVoid,
    mayConformTo, metaType, MODULE, partsOf, REAL, type RuleResultType, sameType, STRING, substitute, type Type, typeOfClassifier, typeOfElement, typeToString, unify,
    UNKNOWN, VOID, withoutVariables
} from './types.js';

export type ProblemKind = 'incompatible-types'
    /** Only the kinds of collections differ, such as a Set where a Sequence is expected. */
    | 'collection-kind'
    | 'unknown-property' | 'unknown-operation' | 'unknown-iterator' | 'unknown-rule'
    /** A type to infer depends on itself. */
    | 'cycle';

export interface Problem {
    severity: 'error' | 'warning'
    kind: ProblemKind
    node: AstNode
    message: string
}

/** What a name denotes on a value: the declaration is a helper, or an element of the metamodel, if there is one. */
export interface Property {
    name: string
    type: Type
    declaration?: ast.Attribute | ClassProperty
}

export type CallTarget = ast.Operation | ast.Rule | ClassOperation;

/** A type with this metamodel name is a type variable of a signature, in ATOL too. */
const TYPE_VARIABLES = 'TP';
/** A type with this metamodel name is to be inferred from the value. */
export const INFERRED = 'INFER';

const SVG_CLASSES: Record<string, string> = {
    line: 'Line', rect: 'Rectangle', text: 'Text', circle: 'Circle', polygon: 'Polygon', title: 'Title', clipPath: 'ClipPath', pattern: 'Pattern'
};

export interface TypingContext {
    /** The unit to type, then its libraries. */
    units: readonly ast.Unit[]
    /** The libraries that only declare signatures: their contents are not typed. */
    signatures: readonly ast.Unit[]
    /** Which of them is only used when no other operation matches. Its operations can be variadic. */
    fallback?: ast.Unit
    metamodel(node: AstNode, name: string): Metamodel | undefined
}

/**
 * Infers the types of the expressions of a unit, from the signatures of the operations, the helpers and the
 * metamodels. An ill-typed or incomplete unit has problems, but never makes it fail.
 */
export class Typing {

    private readonly attributes = new Map<string, ast.Attribute[]>();
    private readonly operations = new Map<string, ast.Operation[]>();
    private readonly rulesByName = new Map<string, ast.Rule>();

    private readonly types = new Map<ast.OclExpression, Type>();
    private readonly declaredTypes = new Map<ast.OclType, Type>();
    private readonly properties = new Map<ast.OclExpression, Property>();
    private readonly callTargets = new Map<ast.OclExpression, CallTarget>();
    private readonly ruleResults = new Map<ast.Rule, RuleResultType>();
    private readonly inProgress = new Set<AstNode>();
    private readonly foundProblems = new Map<string, Problem>();
    private readonly problemIds = new Map<AstNode, number>();

    constructor(private readonly context: TypingContext) {
        // the helpers of the units come first: they are preferred to equivalent signatures
        for (const unit of [...context.units, ...context.signatures]) {
            const elements: AstNode[] = ast.isModule(unit) ? unit.elements : unit.helpers;
            for (const element of elements) {
                if (ast.isHelper(element)) {
                    const feature = element.definition?.feature;
                    if (ast.isAttribute(feature)) {
                        add(this.attributes, feature);
                    } else if (feature) {
                        add(this.operations, feature);
                    }
                } else if (ast.isRule(element) && !this.rulesByName.has(element.name)) {
                    this.rulesByName.set(element.name, element);
                }
            }
        }
    }

    /** The problems found so far, while inferring types. */
    get problems(): Problem[] {
        return [...this.foundProblems.values()];
    }

    get rules(): ast.Rule[] {
        return [...this.rulesByName.values()];
    }

    report(severity: Problem['severity'], kind: ProblemKind, node: AstNode, message: string): void {
        const id = this.problemIds.get(node) ?? this.problemIds.size;
        this.problemIds.set(node, id);
        this.foundProblems.set(`${id} ${message}`, { severity, kind, node, message });
    }

    private unknown(kind: ProblemKind, node: AstNode, message: string): Type {
        this.report('warning', kind, node, message);
        return UNKNOWN;
    }

    // ---- declared types

    /** The type that the code denotes. A type variable is OclAny, and a type to infer is unknown. */
    declaredType(type: ast.OclType | undefined): Type {
        return withoutVariables(this.signatureType(type));
    }

    /** Keeps the type variables. */
    private signatureType(type: ast.OclType | undefined): Type {
        if (!type) {
            return UNKNOWN;
        }
        let result = this.declaredTypes.get(type);
        if (!result) {
            result = this.computeDeclaredType(type);
            this.declaredTypes.set(type, result);
        }
        return result;
    }

    private computeDeclaredType(type: ast.OclType): Type {
        if (ast.isOclModelElement(type)) {
            return this.modelElementType(type);
        }
        if (ast.isCollectionType(type)) {
            return collectionOf(type.name as CollectionKind, this.signatureType(type.elementType));
        }
        if (ast.isMapType(type)) {
            return { kind: 'map', key: this.signatureType(type.keyType), value: this.signatureType(type.valueType) };
        }
        if (ast.isTupleType(type)) {
            return { kind: 'tuple', parts: new Map(type.attributes.map(a => [a.name, this.signatureType(a.type)])) };
        }
        switch (type.name) {
            case 'Integer': return INTEGER;
            case 'Real': return REAL;
            case 'Boolean': return BOOLEAN;
            case 'String': return STRING;
            case 'OclAny': return ANY;
            case 'OclType': return metaType(ANY);
            default: return UNKNOWN;
        }
    }

    private modelElementType(element: ast.OclModelElement): Type {
        const metamodel = element.metamodel?.$refText;
        if (!metamodel || !element.name || metamodel === INFERRED) {
            return UNKNOWN;
        }
        return metamodel === TYPE_VARIABLES
            ? { kind: 'variable', name: element.name }
            : typeOfClassifier(this.context.metamodel(element, metamodel)?.find(element.name));
    }

    /** The context of a helper, or thisModule if it has none. */
    contextType(feature: ast.OclFeature): Type {
        return withoutVariables(this.contextSignature(feature));
    }

    private contextSignature(feature: ast.OclFeature): Type {
        const context = feature.$container.context;
        return context ? this.signatureType(context.type) : MODULE;
    }

    /** The declared type of a helper, or the type of its value if it is to be inferred. */
    resultType(feature: ast.OclFeature): Type {
        return withoutVariables(this.resultSignature(feature));
    }

    private resultSignature(feature: ast.OclFeature): Type {
        return ast.isAttribute(feature)
            ? this.declaredOrInferred(feature, feature.type, feature.initExpression)
            : this.declaredOrInferred(feature, feature.returnType, feature.body);
    }

    /** The code that declares a helper, or a signature with its type variables. */
    helperToString(feature: ast.OclFeature): string {
        const context = this.contextSignature(feature);
        const parameters = ast.isOperation(feature)
            ? `(${feature.parameters.map(p => `${p.varName} : ${typeToString(this.signatureType(p.type))}${this.isVariadic(feature) ? '…' : ''}`).join(', ')})`
            : '';
        return `helper ${context === MODULE ? '' : `context ${typeToString(context)} `}def: ${feature.name}${parameters} : ${typeToString(this.resultSignature(feature))}`;
    }

    /** Whether a helper only declares an operation of the language. */
    isSignature(feature: ast.OclFeature): boolean {
        return this.context.signatures.includes(AstUtils.findRootNode(feature) as ast.Unit);
    }

    /** Whether a helper has another definition for some of the values of its context. */
    isRedefined(feature: ast.OclFeature): boolean {
        const context = this.contextType(feature);
        const others: ast.OclFeature[] = ast.isAttribute(feature) ? this.attributes.get(feature.name) ?? []
            : (this.operations.get(feature.name) ?? []).filter(o => o.parameters.length === feature.parameters.length);
        return !isUnknownOrVoid(context) && others.some(o => {
            const other = this.contextType(o);
            return !this.isSignature(o) && !isUnknownOrVoid(other) && !sameType(other, context) && conformsTo(other, context);
        });
    }

    /** Guards against a type that depends on itself. */
    private declaredOrInferred(declaration: AstNode, type: ast.OclType | undefined, value: ast.OclExpression | undefined): Type {
        if (type && !(ast.isOclModelElement(type) && type.metamodel?.$refText === INFERRED)) {
            return this.signatureType(type);
        }
        if (this.inProgress.has(declaration)) {
            return this.unknown('cycle', declaration, 'The type to infer depends on itself: declare it.');
        }
        this.inProgress.add(declaration);
        try {
            return this.inferredType(value);
        } finally {
            this.inProgress.delete(declaration);
        }
    }

    variableType(variable: ast.Variable | ast.TuplePart): Type {
        if (ast.isIterator(variable)) {
            const owner = variable.$container;
            return ast.isForStat(owner) || ast.isForEachOutPatternElement(owner)
                ? elementOf(this.inferredType(owner.collection))
                : this.iteratorType(owner as ast.IteratorExp | ast.IterateExp, variable);
        }
        const value = 'initExpression' in variable ? variable.initExpression : undefined;
        return withoutVariables(this.declaredOrInferred(variable, variable.type, value));
    }

    private iteratorType(loop: ast.IteratorExp | ast.IterateExp, iterator: ast.Iterator): Type {
        const element = this.sourceCollectionType(loop).element;
        if (!ast.isIteratorExp(loop) || loop.name !== 'zipWith') {
            return element;
        }
        // the source is a collection of pairs, or a pair of collections
        const part = loop.iterators.indexOf(iterator) === 0 ? 'left' : 'right';
        const zipped = this.zippedCollections(loop);
        const type = zipped ? elementOf(zipped[part]) : partsOf(element).get(part);
        return type ?? (element === UNKNOWN ? element : this.unknown('unknown-property', loop,
            `zipWith expects tuples with parts left and right, not ${typeToString(element)}.`));
    }

    /** What zipWith gets as Tuple {left = …, right = …}: collections, or single values, which are boxes in ATOL. */
    private zippedCollections(loop: ast.IteratorExp): Record<'left' | 'right', Type> | undefined {
        const parts = partsOf(this.inferredType(loop.source));
        const left = parts.get('left');
        const right = parts.get('right');
        return left && right && { left, right };
    }

    // ---- expressions

    /** The type of an expression. A type used as an expression has a MetaType: see declaredType. */
    inferredType(expression: ast.OclExpression | undefined): Type {
        if (!expression) {
            return UNKNOWN;
        }
        const known = this.types.get(expression);
        if (known) {
            return known;
        }
        if (this.inProgress.has(expression)) {
            return this.unknown('cycle', expression, 'The type of this expression depends on itself.');
        }
        this.inProgress.add(expression);
        try {
            const result = this.infer(expression);
            this.types.set(expression, result);
            return result;
        } finally {
            this.inProgress.delete(expression);
        }
    }

    private infer(expression: ast.OclExpression): Type {
        if (ast.isOclType(expression)) {
            return metaType(this.declaredType(expression));
        }
        if (ast.isCollectionExp(expression)) {
            const kind = expression.$type.slice(0, -'Exp'.length) as CollectionKind;
            return collectionOf(kind, this.commonSupertypeOf(expression.elements));
        }
        switch (expression.$type) {
            case 'OclUndefinedExp': return VOID;
            case 'IntegerExp': return INTEGER;
            case 'RealExp': return REAL;
            case 'BooleanExp': return BOOLEAN;
            case 'StringExp': return STRING;
            case 'EnumLiteralExp': return { kind: 'literal', literals: [(expression as ast.EnumLiteralExp).name] };
            case 'LetExp': return this.inferredType((expression as ast.LetExp).in_);
            case 'IfExp': {
                const { thenExpression, elseExpression } = expression as ast.IfExp;
                return commonSupertype(this.inferredType(thenExpression), this.inferredType(elseExpression));
            }
            case 'MapExp': {
                const { elements } = expression as ast.MapExp;
                return { kind: 'map', key: this.commonSupertypeOf(elements.map(e => e.key)), value: this.commonSupertypeOf(elements.map(e => e.value)) };
            }
            case 'TupleExp':
                return { kind: 'tuple', parts: new Map((expression as ast.TupleExp).elements.map(p => [p.varName, this.variableType(p)])) };
            // super only changes the helper that is called, not its type
            case 'SuperExp': return this.selfType(expression);
            case 'VariableExp': return this.inferVariable(expression as ast.VariableExp);
            case 'IterateExp': {
                const { result } = expression as ast.IterateExp;
                return result ? this.variableType(result) : UNKNOWN;
            }
            case 'IteratorExp': return this.inferIterator(expression as ast.IteratorExp);
            case 'NavigationOrAttributeCallExp': {
                const { source, feature } = expression as ast.NavigationOrAttributeCallExp;
                return this.navigate(expression, this.inferredType(source), feature?.$refText);
            }
            case 'OperationCallExp':
            case 'CollectionOperationCallExp':
            case 'OperatorCallExp': return this.inferCall(expression as Call);
            default: return UNKNOWN;
        }
    }

    private commonSupertypeOf(expressions: readonly ast.OclExpression[]): Type {
        return expressions.map(e => this.inferredType(e)).reduce(commonSupertype, VOID);
    }

    /** The type of self in the helper that contains an expression. */
    private selfType(expression: ast.OclExpression): Type {
        const feature = AstUtils.getContainerOfType(expression, ast.isOclFeature);
        return feature ? this.contextType(feature) : UNKNOWN;
    }

    private inferVariable(expression: ast.VariableExp): Type {
        const name = expression.referredVariable?.$refText;
        if (name === 'thisModule') {
            return MODULE;
        }
        const variable = expression.referredVariable?.ref;
        if (variable) {
            return this.variableType(variable);
        }
        return name === 'self' ? this.selfType(expression) : this.svgType(expression, svgElements(expression).get(name));
    }

    /** ATLc defines a variable for each element with an id in the SVG that a rule contains. */
    private svgType(node: AstNode, element: string | undefined): Type {
        return typeOfClassifier(element === undefined ? undefined : this.context.metamodel(node, 'SVG')?.find(SVG_CLASSES[element]));
    }

    // ---- iterators

    /** The type of the source, as a collection. With `->`, a single value is seen as an ordered collection of it. */
    private sourceCollectionType(loop: ast.IteratorExp | ast.IterateExp): CollectionType {
        return asCollection(this.inferredType(loop.source));
    }

    private inferIterator(iterator: ast.IteratorExp): Type {
        const source = this.sourceCollectionType(iterator);
        switch (iterator.name) {
            case 'select':
            case 'selectBy':
            case 'reject':
            case 'closure': return source;
            // there is no flattening in ATL
            case 'collect': return collectionOf(collectKind(source.collection), this.inferredType(iterator.body));
            case 'zipWith': {
                const zipped = this.zippedCollections(iterator);
                const body = this.inferredType(iterator.body);
                const zippedTypes: Type[] = zipped ? [zipped.left, zipped.right] : [source];
                if (zippedTypes.includes(UNKNOWN)) {
                    return UNKNOWN;
                }
                const kinds = zippedTypes.flatMap(t => t.kind === 'collection' ? [collectKind(t.collection)] : []);
                if (kinds.length === 0) {
                    return body;
                }
                return collectionOf(kinds.every(k => k === kinds[0]) ? kinds[0] : 'Collection', body);
            }
            case 'any': return source.element;
            case 'forAll':
            case 'exists':
            case 'one':
            case 'isUnique': return BOOLEAN;
            // OCL 2.3.1, 11.9: the result is ordered
            case 'sortedBy':
                return collectionOf(source.collection === 'Set' || source.collection === 'OrderedSet' ? 'OrderedSet' : 'Sequence', source.element);
            default: return this.unknown('unknown-iterator', iterator, `There is no iterator '${iterator.name}'.`);
        }
    }

    // ---- navigation

    /** The helper or the property of a metamodel that an expression navigates. */
    property(expression: ast.NavigationOrAttributeCallExp): Property | undefined {
        this.inferredType(expression);
        return this.properties.get(expression);
    }

    private navigate(expression: ast.OclExpression, source: Type, name: string | undefined): Type {
        if (isUnknownOrVoid(source) || !name) {
            return UNKNOWN;
        }
        const property = this.findProperty(source, name);
        if (property) {
            this.properties.set(expression, property);
            return property.type;
        }
        if (source.kind === 'collection') {
            // implicit collect, which flattens its result
            return collectionOf(collectKind(source.collection), elementOf(this.navigate(expression, source.element, name)));
        }
        return isIncomplete(source) ? UNKNOWN : this.unknown('unknown-property', expression, `There is no property '${name}' on ${typeToString(source)}.`);
    }

    /** A helper or a property of a type itself, not of the elements of a collection. */
    private findProperty(source: Type, name: string): Property | undefined {
        const helpers = (this.attributes.get(name) ?? []).filter(a => this.accepts(source, this.contextSignature(a)));
        const helper = mostSpecific(helpers, a => [this.contextSignature(a)]);
        if (helper) {
            const bindings = new Map<string, Type>();
            unify(this.contextSignature(helper), source, bindings);
            return { name, type: substitute(this.resultSignature(helper), bindings, UNKNOWN), declaration: helper };
        }
        const part = partsOf(source).get(name);
        if (part) {
            return { name, type: part };
        }
        if (source.kind === 'rule') {
            return source.defaultType === UNKNOWN ? undefined : this.findProperty(source.defaultType, name);
        }
        const declaration = source.kind === 'class' ? source.classifier.property(name) : undefined;
        return declaration && { name, type: typeOfElement(declaration), declaration };
    }

    /** The property to which a binding of a target element gives a value. */
    boundProperty(binding: ast.Binding): Property | undefined {
        const target = this.declaredType(binding.$container.type);
        const declaration = target.kind === 'class' ? target.classifier.property(binding.propertyName) : undefined;
        return declaration && { name: declaration.name, type: typeOfElement(declaration), declaration };
    }

    /** Whether a helper with this context can be called on a source. */
    private accepts(source: Type, contextType: Type): boolean {
        // a helper without a context is only called on thisModule, which is also an OclAny
        if (contextType === MODULE) {
            return source === MODULE;
        }
        return conformsTo(source, contextType) && !(source === MODULE && contextType === UNKNOWN);
    }

    /** What can follow a value and a dot, or an arrow. The most specific helpers come first. */
    members(source: Type): { properties: Property[], operations: CallTarget[] } {
        const helpers = [...this.attributes.values()].flat().filter(a => this.accepts(source, this.contextSignature(a)));
        const operations = [...this.operations.values()].flat().filter(o => this.accepts(source, this.contextSignature(o)));
        const receiver = source.kind === 'rule' ? source.defaultType : source;
        const classifier = receiver.kind === 'class' ? receiver.classifier : undefined;
        return {
            properties: [
                ...helpers.map(h => ({ name: h.name, type: this.resultType(h), declaration: h })),
                ...[...partsOf(source)].map(([name, type]) => ({ name, type })),
                ...(classifier?.allProperties ?? []).map(p => ({ name: p.name, type: typeOfElement(p), declaration: p }))
            ],
            operations: [
                ...operations,
                ...(source === MODULE ? this.rules.filter(r => !ast.isMatchedRule(r)) : []),
                ...classifier?.allOperations ?? []
            ]
        };
    }

    // ---- operations

    /** The helper, the operation of a metamodel or the rule that is called. */
    callTarget(call: Call): CallTarget | undefined {
        this.inferredType(call);
        return this.callTargets.get(call);
    }

    private inferCall(call: Call): Type {
        const name = operationName(call);
        const sourceType = this.inferredType(call.source);
        const args = call.arguments.map(a => this.inferredType(a));
        if (!name) {
            return UNKNOWN;
        }
        if (sourceType === MODULE) {
            const rule = this.rulesByName.get(name);
            if (rule && !ast.isMatchedRule(rule)) {
                this.callTargets.set(call, rule);
                return this.ruleResultType(rule);
            }
        }
        // the engines of ATL do not distinguish the arrow from the dot: a single value also has its own operations
        const sources = ast.isCollectionOperationCallExp(call) ? new Set([asCollection(sourceType), sourceType]) : [sourceType];
        for (const source of sources) {
            const result = this.callHelper(call, source, args)
                ?? this.callMetamodelOperation(call, source, args)
                ?? this.callSpecialOperation(call, source, args)
                ?? this.callWithWrongArguments(call, source, args);
            if (result) {
                return result;
            }
        }
        return isUnknownOrVoid(sourceType) || isIncomplete(sourceType) ? UNKNOWN : this.unknown('unknown-operation', call,
            `There is no operation '${name}(${args.map(typeToString).join(', ')})' on ${typeToString(sourceType)}.`);
    }

    /** The helpers with the name and the number of arguments of a call. */
    private candidates(call: Call): ast.Operation[] {
        return (this.operations.get(operationName(call)!) ?? []).filter(o => o.parameters.length === call.arguments.length || this.isVariadic(o));
    }

    private isFallback(operation: ast.Operation): boolean {
        return this.context.fallback !== undefined && AstUtils.findRootNode(operation) === this.context.fallback;
    }

    /** Whether the only parameter of an operation of ATLc stands for any number of arguments. */
    private isVariadic(operation: ast.Operation): boolean {
        return operation.parameters[0]?.varName === 'others' && this.isFallback(operation);
    }

    private callHelper(call: Call, source: Type, args: Type[]): Type | undefined {
        const candidates = this.candidates(call);
        const count = args.length;
        const actual = [source, ...args];
        let matching = candidates.filter(o => this.accepts(source, this.contextSignature(o)) && allConformTo(args, this.parameterSignatures(o, count)));
        if (matching.some(o => !this.isFallback(o))) {
            matching = matching.filter(o => !this.isFallback(o));
        }
        if (matching.length === 0) {
            matching = candidates.filter(o => (this.contextSignature(o) !== MODULE || source === MODULE) && allConformTo(actual, this.signature(o, count), true));
            if (matching.length === 0) {
                return undefined;
            }
            // the kind of an unknown source is not known either
            if (this.inferredType(call.source) !== UNKNOWN) {
                const toString = (types: Type[]) => types.map(t => typeToString(withoutVariables(t))).join(', ');
                const expected = new Set(matching.map(o => toString(this.signature(o, count))));
                const isPossible = matching.some(o => this.signature(o, count).every((type, i) => mayConformTo(actual[i], type)));
                this.report(isPossible ? 'warning' : 'error', 'collection-kind', call,
                    `Operation '${operationName(call)}' is called with ${toString(actual)}, but expects ${[...expected].join(' or ')}.`);
            }
        }
        const hasUnknownKind = source.kind === 'collection' && source.collection === '?';
        if (hasUnknownKind && matching.some(o => this.contextSignature(o).kind === 'collection')) {
            // but it is not one of those that any value has
            matching = matching.filter(o => this.contextSignature(o).kind === 'collection');
        }
        if (!hasUnknownKind && !isUnknownOrVoid(source)) {
            // only the type of the arguments can make the choice uncertain
            const context = (o: ast.Operation) => withoutVariables(this.contextSignature(o));
            const best = context(mostSpecific(matching, o => [context(o)])!);
            matching = matching.filter(o => sameType(context(o), best));
        }
        if (matching.length > 1 && (hasUnknownKind || actual.some(isUnknownOrVoid))) {
            // which one is called is not known
            const results = matching.map(o => this.callResult(o, actual));
            const result = results.reduce(commonSupertype);
            if (hasUnknownKind && result.kind === 'collection' && results.some(r => r.kind === 'collection' && r.collection !== result.collection)) {
                return collectionOf('?', result.element);
            }
            // an operation on an Integer and an unknown number does not always give a Real
            const isUncertain = result === ANY || result === REAL;
            return !isUncertain || results.every(t => t === result) ? result : UNKNOWN;
        }
        const operation = mostSpecific(matching, o => this.signature(o, count))!;
        this.callTargets.set(call, operation);
        return this.callResult(operation, actual);
    }

    /** If only one helper or operation can be meant, its arguments are wrong, but its result is known. */
    private callWithWrongArguments(call: Call, source: Type, args: Type[]): Type | undefined {
        if (isUnknownOrVoid(source)) {
            return undefined;
        }
        const candidates = this.candidates(call).filter(o => this.accepts(source, this.contextSignature(o)));
        const classOperations = metamodelOperations(call, source);
        if (candidates.length + classOperations.length !== 1) {
            return undefined;
        }
        const [operation] = candidates;
        const target = operation ?? classOperations[0];
        const expected = operation ? this.parameterSignatures(operation, args.length) : classOperations[0].parameters.map(typeOfElement);
        args.forEach((actual, i) => {
            if (!conformsTo(actual, expected[i], true)) {
                const parameter = operation ? (operation.parameters[i] ?? operation.parameters[0]).varName : classOperations[0].parameters[i].name;
                this.report(mayConformTo(actual, expected[i]) ? 'warning' : 'error', 'incompatible-types', call.arguments[i], `The argument '${parameter}' of '${operationName(call)}' is `
                    + `${withArticle(actual)}, but ${withArticle(withoutVariables(expected[i]))} is expected.`);
            }
        });
        this.callTargets.set(call, target);
        return operation ? this.callResult(operation, [source, ...args]) : typeOfElement(classOperations[0]);
    }

    /** The types of the parameters for a number of arguments. */
    private parameterSignatures(operation: ast.Operation, count: number): Type[] {
        const types = operation.parameters.map(p => this.signatureType(p.type));
        return this.isVariadic(operation) ? Array.from({ length: count }, () => types[0]) : types;
    }

    /** The types of the source and of the arguments. */
    private signature(operation: ast.Operation, count: number): Type[] {
        return [this.contextSignature(operation), ...this.parameterSignatures(operation, count)];
    }

    private callResult(operation: ast.Operation, actual: Type[]): Type {
        const bindings = new Map<string, Type>();
        this.signature(operation, actual.length - 1).forEach((expected, i) => unify(expected, actual[i], bindings));
        return substitute(this.resultSignature(operation), bindings, UNKNOWN);
    }

    private callMetamodelOperation(call: Call, source: Type, args: Type[]): Type | undefined {
        const parameters = (o: ClassOperation) => o.parameters.map(typeOfElement);
        const operation = mostSpecific(metamodelOperations(call, source).filter(o => allConformTo(args, parameters(o))), parameters);
        if (!operation) {
            return undefined;
        }
        this.callTargets.set(call, operation);
        return typeOfElement(operation);
    }

    /** The operations whose type depends on the value of their arguments, or that take types. */
    private callSpecialOperation(call: Call, source: Type, args: Type[]): Type | undefined {
        // the type of the source itself: a single value stays a single value, even with "->"
        const actualSource = this.inferredType(call.source);
        const sourceMeta = source.kind === 'meta' ? source.type : undefined;
        const argumentMeta = args[0]?.kind === 'meta' ? args[0].type : undefined;
        const strings = call.arguments.map(a => ast.isStringExp(a) ? a.stringSymbol : undefined);
        switch (operationName(call)) {
            case 'oclAsType': return argumentMeta;
            // ATL returns a set (ATL Language guide, "Model elements")
            case 'allInstances':
            case 'allInstancesFrom': return sourceMeta && collectionOf('Set', sourceMeta);
            case 'newInstance':
            case 'newInstanceIn':
            case 'getInstanceById': return sourceMeta;
            // nothing to flatten
            case 'flatten': return actualSource.kind === 'collection' ? actualSource : undefined;
            case 'resolveTemp':
                return source === MODULE && args.length === 2 ? strings[1] === undefined ? UNKNOWN : this.resolvedType(args[0], strings[1]) : undefined;
            // ATOL: select(type)
            case 'select': return argumentMeta && actualSource.kind === 'collection' ? collectionOf(actualSource.collection, argumentMeta) : argumentMeta;
            // ATOL: the part of a tuple
            case 'get': return strings[0] === undefined ? undefined : partsOf(source).get(strings[0]);
            // ATOL: collectTo('Rule')
            case 'collectTo': {
                const rule = this.rulesByName.get(strings[0] ?? '');
                if (!rule) {
                    return this.unknown('unknown-rule', call, "'collectTo' expects the name of a rule.");
                }
                this.callTargets.set(call, rule);
                const result = this.ruleResultType(rule);
                return actualSource.kind === 'collection' ? collectionOf(collectKind(actualSource.collection), result) : result;
            }
            // imperative extensions
            case '__then': return args[0];
            case '__block':
            case 'assertEquals':
            case 'refWriteValue': return actualSource;
            case '__loop':
            case '__until': return VOID;
            case 'refRemoveAt': return this.navigate(call, actualSource, strings[0]);
            default: return undefined;
        }
    }

    // ---- rules

    /** The type of a target element of the matched rules that a source element may match. */
    private resolvedType(source: Type, name: string): Type {
        const types = this.rules.filter(r => this.matches(r, source)).map(r => this.ruleResultType(r).parts.get(name));
        return types.filter((t): t is Type => t !== undefined).reduce(commonSupertype, UNKNOWN);
    }

    /** Whether ATL applies a rule by itself to some of the elements of a type. */
    matches(rule: ast.Rule, type: Type): boolean {
        const element = ast.isMatchedRule(rule) ? rule.inPattern?.elements[0] : undefined;
        const source = this.declaredType(element?.type);
        return element?.type !== undefined && (conformsTo(type, source) || conformsTo(source, type));
    }

    /** The target elements of a rule, including those that it inherits. */
    ruleResultType(rule: ast.Rule): RuleResultType {
        let result = this.ruleResults.get(rule);
        if (!result) {
            result = this.computeRuleResultType(rule);
            this.ruleResults.set(rule, result);
        }
        return result;
    }

    private computeRuleResultType(rule: ast.Rule): RuleResultType {
        const parts = new Map<string, Type>();
        for (const r of isAnyMatchedRule(rule) ? superRules(rule).reverse() : [rule]) {
            for (const e of r.outPattern?.elements ?? []) {
                const type = this.declaredType(e.type);
                parts.set(e.varName, ast.isForEachOutPatternElement(e) ? collectionOf('Sequence', type) : type);
            }
        }
        // the first element of the rule itself, if it has any
        const own = rule.outPattern?.elements[0]?.varName;
        const defaultType = (own === undefined ? [...parts.values()][0] : parts.get(own)) ?? UNKNOWN;
        for (const [name, type] of this.svgTargetElements(rule)) {
            if (!parts.has(name)) {
                parts.set(name, type);
            }
        }
        return { kind: 'rule', rule: rule.name, parts, defaultType };
    }

    private svgTargetElements(rule: ast.Rule, seen: readonly ast.Rule[] = []): Map<string, Type> {
        const result = new Map([...svgElements(rule)].map(([name, element]) => [name, this.svgType(rule, element)]));
        if (isAnyMatchedRule(rule) && rule.isAbstract && !seen.includes(rule)) {
            // what all the concrete rules have
            const [first, ...others] = this.rules.filter(r => isAnyMatchedRule(r) && r.superRule?.ref === rule)
                .map(r => this.svgTargetElements(r, [...seen, rule]));
            first?.forEach((type, name) => {
                if (others.every(o => o.has(name))) {
                    result.set(name, type);
                }
            });
        }
        return result;
    }
}

export type Call = ast.OperationCallExp | ast.CollectionOperationCallExp | ast.OperatorCallExp;

export function operationName(call: Call): string | undefined {
    return ast.isOperatorCallExp(call) ? call.operationName : call.operation?.$refText;
}

function add<T extends ast.OclFeature>(map: Map<string, T[]>, feature: T): void {
    const others = map.get(feature.name);
    if (others) {
        others.push(feature);
    } else {
        map.set(feature.name, [feature]);
    }
}

/** The type of the elements of a collection. Another value is seen as a collection of this value. */
function elementOf(type: Type): Type {
    return type.kind === 'collection' ? type.element : type;
}

export function asCollection(type: Type): CollectionType {
    if (type.kind === 'collection') {
        return type;
    }
    return isUnknownOrVoid(type) ? collectionOf('?', UNKNOWN) : collectionOf('OrderedSet', type);
}

/** Whether a class can have members that are not known, because one of its super types is not found. */
function isIncomplete(type: Type): boolean {
    const receiver = type.kind === 'rule' ? type.defaultType : type;
    return type.kind === 'rule' && receiver === UNKNOWN || receiver.kind === 'class' && receiver.classifier.isIncomplete;
}

/** `a String`, `an Integer`. */
export function withArticle(type: Type): string {
    const name = typeToString(type);
    return `${/^[AEIO]/.test(name) ? 'an' : 'a'} ${name}`;
}

/** The first element whose types conform to those of all the others, or else the first one. */
function mostSpecific<T>(candidates: readonly T[], signature: (candidate: T) => Type[]): T | undefined {
    const isLessSpecific = (a: Type[], b: Type[]) => allConformTo(b, a) && !allConformTo(a, b);
    const declared = (candidate: T) => signature(candidate).map(withoutVariables);
    return candidates.length < 2 ? candidates[0] : candidates.reduce((a, b) => isLessSpecific(declared(a), declared(b)) ? b : a);
}

function allConformTo(sub: readonly Type[], sup: readonly Type[], lenient = false): boolean {
    return sub.every((type, i) => conformsTo(type, sup[i], lenient));
}

/** The operations of the class of the source with the name and the number of arguments of a call. */
function metamodelOperations(call: Call, source: Type): ClassOperation[] {
    const receiver = source.kind === 'rule' ? source.defaultType : source;
    return receiver.kind === 'class'
        ? receiver.classifier.allOperations.filter(o => o.name === operationName(call) && o.parameters.length === call.arguments.length)
        : [];
}
