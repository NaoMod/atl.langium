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

// Translated from fr.eseo.atlc.compiler, in the repository atol: ConstraintsCompiler, Dependencies, HelperCalls and
// VariableChecks

import { type AstNode, AstUtils } from 'langium';
import { isThisModule } from '../language/atl-scope-provider.js';
import * as ast from '../language/generated/ast.js';
import type { Property } from '../metamodel/model.js';
import * as operations from './constraint-operations.js';
import { ANY, BOOLEAN, INTEGER, REAL, STRING, type Type, UNKNOWN } from './types.js';
import { type Call, operationName, type Typing } from './typing.js';

export interface ConstraintProblem {
    severity: 'error' | 'warning'
    node: AstNode
    message: string
}

/** The bindings of the metamodel Constraints whose values are constraints. */
const PROPERTIES = ['expressions', 'exp', 'value'];
const ENCODINGS = ['links', 'pointers'];

/** The helpers whose calls are nested can make a constraint as large as an exponential of their number. */
const MAX_PLACES = 50_000;

/** Stands for an expression that a file that is being edited does not have yet. */
const MISSING = { $type: 'OclUndefinedExp' } as ast.OclUndefinedExp;

/** An expression where it is used in a constraint. ATLc replaces the calls of helpers with the bodies of the helpers. */
interface Place {
    node: ast.OclExpression
    /** The expression around it, which is in the constraint when this one is in a helper. */
    parent?: Place
    /** The child of the parent that this one replaces, or is. */
    position: AstNode
    /** The values of self and of the parameters, in a helper. */
    values: Values
    /** A helper that applies to each element of the source of this call. */
    collected?: Place
    readonly children: Map<AstNode, Place>
    isVariable?: boolean
}

interface Values {
    /** Or the call whose source has the elements that self is. */
    self?: Place | { elementsOf: Place }
    parameters: Map<AstNode, Place>
}

/** Where a property of a metamodel is read. */
interface Read {
    place: Place
    declaration: Property
    type: Type
}

/** How an expression is compiled. */
type Mode = 'constraint'
    /** Computed before the resolution by the active operations. */
    | 'computed'
    /** The same, with toConstant(). */
    | 'constant';

/** A constraint that is too large to be checked. */
class TooLarge extends Error {
}

/**
 * Checks the bindings of a module that give constraints, which ATLc does not compute: its solvers do. What depends on
 * neither a variable reference, which has var(), nor an attribute that the solver can change can be any expression. When
 * a type is not known, nothing is reported.
 */
export class ConstraintChecker {

    private readonly problems = new Map<string, ConstraintProblem>();
    private readonly nodeIds = new Map<AstNode, number>();
    private readonly variableAttributes = new Set<Property>();
    /** The helpers whose calls are not replaced, each with how it is compiled. */
    private readonly visitedHelpers = new Set<string>();
    private readonly dependentHelpers = new Map<AstNode, boolean>();
    private isInComputedHelper = false;
    private places = 0;

    constructor(private readonly typing: Typing, private readonly unit: ast.Unit) {
    }

    check(): ConstraintProblem[] {
        const bindings = AstUtils.streamAst(this.unit).filter(ast.isBinding)
            .filter(b => isConstraint(b) && b.value !== undefined).toArray();
        const roots = bindings.map(b => ({ binding: b, value: this.place(b.value, undefined, b, { parameters: new Map() }) }));
        try {
            this.checkUses(roots.map(r => r.value));
            for (const { binding, value } of roots) {
                this.checkBinding(value, binding.propertyName === 'expressions');
            }
        } catch (e) {
            if (!(e instanceof TooLarge)) {
                throw e;
            }
        }
        return [...this.problems.values()];
    }

    /** Whether an expression only describes constraints: its type is not the one of a value that is computed. */
    isInConstraint(node: AstNode): boolean {
        const binding = AstUtils.getContainerOfType(node, ast.isBinding);
        const helper = AstUtils.getContainerOfType(node, ast.isOclFeature);
        return binding !== undefined && isConstraint(binding) || helper !== undefined && this.isOnlyForConstraints(helper);
    }

    private report(severity: 'error' | 'warning', place: Place, message: string): void {
        // in a library, the problem is the one of the call
        let node: AstNode = place.node;
        for (let p: Place | undefined = place; p && AstUtils.findRootNode(node) !== this.unit; p = p.parent) {
            node = p.position;
        }
        const id = this.nodeIds.get(node) ?? this.nodeIds.size;
        this.nodeIds.set(node, id);
        this.problems.set(`${id} ${message}`, { severity, node, message });
    }

    private error(place: Place, message: string): void {
        this.report('error', place, message);
    }

    // ---- places

    private place(node: ast.OclExpression, parent: Place | undefined, position: AstNode, values: Values): Place {
        if (++this.places > MAX_PLACES) {
            throw new TooLarge();
        }
        return this.replaced({ node, parent, position, values, children: new Map() });
    }

    private child(parent: Place, node: ast.OclExpression = MISSING): Place {
        let child = parent.children.get(node);
        if (!child) {
            child = this.place(node, parent, node, parent.values);
            parent.children.set(node, child);
        }
        return child;
    }

    /** The expressions in another one. */
    private childrenOf(place: Place): Place[] {
        return expressionsIn(place.node).map(n => this.child(place, n));
    }

    private source(place: Place): Place {
        return this.child(place, (place.node as Call).source);
    }

    private operands(place: Place): Place[] {
        const { source, arguments: args } = place.node as Call;
        return [source, ...args].filter(n => n !== undefined).map(n => this.child(place, n));
    }

    /** Replaces a parameter with its argument, and the call of a helper that may depend on the solver with its body. */
    private replaced(place: Place): Place {
        const { node, values } = place;
        if (ast.isVariableExp(node)) {
            const declaration = node.referredVariable?.ref;
            const value = declaration ? values.parameters.get(declaration)
                : node.referredVariable?.$refText === 'self' && values.self && 'node' in values.self ? values.self : undefined;
            return value ? this.place(value.node, place.parent, place.position, value.values) : place;
        }
        const helper = this.helper(node);
        if (!helper || !this.isReplaced(node as HelperCall, helper)) {
            return place;
        }
        const body = this.bodyAt(place, helper);
        if (!body || !this.isOnElements(node as HelperCall, helper)) {
            return body ?? place;
        }
        place.collected = body;
        return place;
    }

    /** The body of a helper, where it is called. */
    private bodyAt(place: Place, helper: ast.OclFeature): Place | undefined {
        const call = place.node as HelperCall;
        const body = bodyOf(helper);
        const isOnElements = this.isOnElements(call, helper);
        const values: Values = {
            self: helper.$container.context && call.source ? isOnElements ? { elementsOf: place } : this.child(place, call.source) : undefined,
            parameters: new Map(ast.isOperation(helper) && !ast.isNavigationOrAttributeCallExp(call)
                ? helper.parameters.map((p, i) => [p, this.child(place, call.arguments[i])]) : [])
        };
        return body && this.place(body, isOnElements ? place : place.parent, isOnElements ? call : place.position, values);
    }

    // ---- helpers

    /** The helper that an expression calls. */
    private helper(node: AstNode): ast.OclFeature | undefined {
        const target = ast.isNavigationOrAttributeCallExp(node) ? this.typing.property(node)?.declaration
            : isCall(node) ? this.typing.callTarget(node) : undefined;
        return ast.isOclFeature(target) && !this.typing.isSignature(target) ? target : undefined;
    }

    /** Whether a call on a collection applies the helper to each element. */
    private isOnElements(call: HelperCall, helper: ast.OclFeature): boolean {
        const { context } = helper.$container;
        return context !== undefined && !ast.isCollectionType(context.type) && this.typing.inferredType(call.source).kind === 'collection';
    }

    private isReplaced(call: HelperCall, helper: ast.OclFeature): boolean {
        return bodyOf(helper) !== undefined && this.mayDependOnSolver(call) && !this.isRecursive(helper) && !this.typing.isRedefined(helper);
    }

    private isRecursive(helper: ast.OclFeature): boolean {
        return this.calls(bodyOf(helper), h => h === helper);
    }

    /** Whether an expression calls some helper, directly or not. */
    private calls(node: AstNode | undefined, isSearched: (helper: ast.OclFeature) => boolean, visited = new Set<ast.OclFeature>()): boolean {
        return node !== undefined && AstUtils.streamAst(node).some(n => {
            const helper = this.helper(n);
            if (!helper || visited.has(helper)) {
                return false;
            }
            visited.add(helper);
            return isSearched(helper) || this.calls(bodyOf(helper), isSearched, visited);
        });
    }

    /** Whether a helper uses operations that only exist in the constraints, itself or through other helpers. */
    private isOnlyForConstraints(helper: ast.OclFeature): boolean {
        const usesThem = (h: ast.OclFeature) => {
            const body = bodyOf(h);
            return body !== undefined && AstUtils.streamAst(body).some(n =>
                isCall(n) && !this.helper(n) && operations.isOnlyInConstraints(nameOf(n)));
        };
        return usesThem(helper) || this.calls(bodyOf(helper), usesThem);
    }

    /** Whether the value of an expression may depend on the solver. The type of an attribute may not be known. */
    private mayDependOnSolver(node: AstNode, visited = new Set<AstNode>()): boolean {
        if (isCallTo(node, 'toConstant')) {
            const { source } = node;
            return ast.isNavigationOrAttributeCallExp(source) && !this.helper(source) && this.mayReadVar(source.source, new Set());
        }
        const helper = this.helper(node);
        if (helper) {
            if (!visited.has(helper)) {
                visited.add(helper);
                const body = bodyOf(helper);
                const isDependent = this.dependentHelpers.get(helper) ?? (body !== undefined && this.mayDependOnSolver(body, visited));
                // a helper that calls itself gives an answer that is not complete to those that it calls
                if (isDependent) {
                    this.dependentHelpers.set(helper, true);
                    return true;
                }
            }
        } else if (isCall(node) ? operations.isOnlyInConstraints(nameOf(node))
            : ast.isNavigationOrAttributeCallExp(node) ? this.mayBeVariable(node)
            : this.isInValueOf(node, visited, n => this.mayDependOnSolver(n, visited))) {
            return true;
        }
        return expressionsIn(node).some(e => this.mayDependOnSolver(e, visited));
    }

    private mayReadVar(node: AstNode | undefined, visited: Set<AstNode>): boolean {
        if (!node) {
            return false;
        }
        if (isCallTo(node, 'toConstant')) {
            const { source } = node;
            return ast.isNavigationOrAttributeCallExp(source) && !this.helper(source) && this.mayReadVar(source.source, visited);
        }
        if (isCallTo(node, 'var') || this.isInValueOf(node, visited, n => this.mayReadVar(n, visited))) {
            return true;
        }
        const helper = this.helper(node);
        if (helper && !visited.has(helper)) {
            visited.add(helper);
            if (this.mayReadVar(bodyOf(helper), visited)) {
                return true;
            }
        }
        return expressionsIn(node).some(e => this.mayReadVar(e, visited));
    }

    /** Whether a condition is true for what gives the value of a variable of a loop or of a let. */
    private isInValueOf(node: AstNode, visited: Set<AstNode>, condition: (value: AstNode) => boolean): boolean {
        const variable = ast.isVariableExp(node) ? node.referredVariable?.ref : undefined;
        if (!variable || visited.has(variable)) {
            return false;
        }
        visited.add(variable);
        const { $container: owner } = variable;
        const value = ast.isIteratorExp(owner) || ast.isIterateExp(owner) ? owner.source
            : ast.isLetExp(owner) ? owner.variableDeclaration.initExpression : undefined;
        return value !== undefined && condition(value);
    }

    // ---- types

    private type(place: Place): Type {
        return this.typing.inferredType(place.node);
    }

    private isCollection(place: Place): boolean {
        return this.type(place).kind === 'collection';
    }

    private isOfUnknownType(node: ast.OclExpression): boolean {
        const type = elementType(this.typing.inferredType(node));
        return type === UNKNOWN || type === ANY || type.kind === 'class' && type.classifier.name === 'Number';
    }

    /** Undefined if the property is not known, or if it is not one of a metamodel. */
    private read(node: AstNode): Omit<Read, 'place'> | undefined {
        const property = ast.isNavigationOrAttributeCallExp(node) ? this.typing.property(node) : undefined;
        return property?.declaration && !ast.isOclFeature(property.declaration) ? { declaration: property.declaration, type: property.type } : undefined;
    }

    // ---- what depends on the solver

    private mayBeVariable(node: ast.NavigationOrAttributeCallExp): boolean {
        const read = this.read(node);
        return read ? isValueOfSolver(read.type) || this.isOfUnknownType(node) : this.isUnknownProperty(node);
    }

    private isUnknownProperty(node: ast.NavigationOrAttributeCallExp): boolean {
        return this.isOfUnknownType(node) && (this.read(node) !== undefined || !this.typing.property(node)) && !isThisModule(node.source);
    }

    /** What gives the elements of the variable of a loop, or the value of the one of a let. */
    private variable(place: Place): { elementsOf: Place, isIterate: boolean } | { value: Place, declaration: ast.VariableDeclaration } | undefined {
        const { node, values } = place;
        if (!ast.isVariableExp(node)) {
            return undefined;
        }
        const declaration = node.referredVariable?.ref;
        if (!declaration) {
            const isElement = node.referredVariable?.$refText === 'self' && values.self && 'elementsOf' in values.self;
            return isElement ? { elementsOf: this.source((values.self as { elementsOf: Place }).elementsOf), isIterate: false } : undefined;
        }
        for (let p = place.parent; p; p = p.parent) {
            if (p.node === declaration.$container) {
                if (ast.isLetExp(p.node)) {
                    const { initExpression } = p.node.variableDeclaration;
                    return initExpression && { value: this.child(p, initExpression), declaration: p.node.variableDeclaration };
                }
                if (ast.isIteratorExp(p.node) || ast.isIterateExp(p.node)) {
                    return ast.isIterator(declaration) ? { elementsOf: this.child(p, p.node.source), isIterate: ast.isIterateExp(p.node) } : undefined;
                }
            }
        }
        return undefined;
    }

    /** Whether an expression reads a variable reference. */
    private readsVar(place: Place): boolean {
        if (isCallTo(place.node, 'toConstant')) {
            return this.isOnTarget(place);
        }
        if (isCallTo(place.node, 'var')) {
            return true;
        }
        const variable = this.variable(place);
        if (variable) {
            return this.readsVar('value' in variable ? variable.value : variable.elementsOf);
        }
        return this.parts(place).some(p => this.readsVar(p));
    }

    /** The operands of a call, and the other expressions in this one. */
    private parts(place: Place): Place[] {
        return place.collected ? [this.source(place), place.collected] : this.childrenOf(place);
    }

    /** In a.relation.var().property.toConstant(), the solver chooses the object, but does not change its property. */
    private isOnTarget(toConstant: Place): boolean {
        const { source } = toConstant.node as Call;
        if (!ast.isNavigationOrAttributeCallExp(source) || this.helper(source)) {
            return false;
        }
        return this.readsVar(this.source(this.source(toConstant)));
    }

    /** Whether an attribute is only a variable when another constraint uses it as a variable. */
    private isIndirect(attribute: Place): boolean {
        return this.readsVar(this.source(attribute)) || this.isInFilter(attribute);
    }

    /** Whether an expression only chooses elements, or is an operand of something that the solver cannot compute. */
    private isInFilter(place: Place): boolean {
        for (let child = place, parent = place.parent; parent; child = parent, parent = parent.parent) {
            const { node } = parent;
            if (ast.isIterateExp(node)
                || ast.isIteratorExp(node) && (!operations.isIteratorSupported(node.name) || child.position === node.body && operations.isFilter(node.name))
                || isCall(node) && !parent.collected && !this.isSupported(parent)) {
                return true;
            }
        }
        return false;
    }

    /** Whether the solver can compute an operation. */
    private isSupported(call: Place): boolean {
        const name = nameOf(call.node as Call);
        return operations.isSupported(name) && !this.helper(call.node) && (operations.isOnAnyValue(name) || !this.isOnOtherValues(call));
    }

    /** Whether an operation reads the characters of strings, or the order of literals, which are only ids for the solver. */
    private isOnOtherValues(call: Place): boolean {
        const name = nameOf(call.node as Call);
        const isOnOrder = operations.isComparison(name) || operations.isArithmetic(name) || operations.isAggregate(name);
        const type = this.type(this.source(call));
        return elementType(type) === STRING ? isOnOrder || type.kind !== 'collection' : isOnOrder && isEnumeration(type);
    }

    /** Whether the value of an expression depends on the solver. */
    private isVariable(place: Place): boolean {
        return place.isVariable ??= this.computeIsVariable(place);
    }

    private computeIsVariable(place: Place): boolean {
        const { node } = place;
        if (ast.isVariableExp(node)) {
            const variable = this.variable(place);
            return variable !== undefined && ('value' in variable ? this.isVariable(variable.value) : !variable.isIterate && this.areValues(variable.elementsOf));
        }
        if (place.collected) {
            return this.parts(place).some(p => this.isVariable(p));
        }
        if (ast.isNavigationOrAttributeCallExp(node)) {
            return node.source !== undefined && !isThisModule(node.source) && (this.isVariable(this.source(place)) || this.isVariableAttribute(place));
        }
        if (isCall(node)) {
            const name = nameOf(node);
            if (name === 'toConstant') {
                return this.isOnTarget(place);
            }
            return name === 'var' || operations.isExpressionOfARule(name) || operations.isPreference(name)
                || this.isOnVectors(place) || this.operands(place).some(o => this.isVariable(o));
        }
        return this.childrenOf(place).some(c => this.isVariable(c));
    }

    /** Whether the elements of a collection are values that the solver gives, and not objects. */
    private areValues(collection: Place): boolean {
        return isValue(elementType(this.type(collection))) && this.isVariable(collection);
    }

    private isVariableAttribute(place: Place): boolean {
        const node = place.node as ast.NavigationOrAttributeCallExp;
        const read = this.read(node);
        const mayBeVariable = read && isValueOfSolver(read.type) || this.isUnknownProperty(node) && this.isNumberExpected(place);
        return mayBeVariable === true && (!this.isIndirect(place) || read !== undefined && this.variableAttributes.has(read.declaration));
    }

    /** Whether an expression whose type is not known is used as a number. */
    private isNumberExpected({ parent, position }: Place): boolean {
        const node = parent?.node;
        if (!node) {
            return false;
        }
        if (ast.isLetExp(node)) {
            return position === node.in_ ? this.isNumberExpected(parent) : ast.isNumericType(node.variableDeclaration.type);
        }
        return isCall(node) ? operations.isOnNumbers(nameOf(node)) : ast.isIfExp(node) && position !== node.condition && this.isNumberExpected(parent);
    }

    /** Whether the variable of a let is an expression of the constraints in the generated code. */
    private isExpression({ value, declaration }: { value: Place, declaration: ast.VariableDeclaration }): boolean {
        return ast.isNumericType(declaration.type) || isNumber(elementType(this.type(value))) || this.isVariable(value);
    }

    /** Whether the active operations compute an expression, whose value is a constant for the solver. */
    private isComputed(place: Place): boolean {
        const { node } = place;
        if (ast.isIntegerExp(node) || ast.isRealExp(node) || this.isVariable(place)) {
            return false;
        }
        if (ast.isVariableExp(node)) {
            const variable = this.variable(place);
            return !variable || !('value' in variable) || !this.isExpression(variable);
        }
        if (ast.isNavigationOrAttributeCallExp(node)) {
            return !this.isProperty(node);
        }
        if (isCallTo(node, 'toConstant')) {
            return !ast.isNavigationOrAttributeCallExp(node.source) || !this.isProperty(node.source);
        }
        return !isCall(node) || this.helper(node) !== undefined || !this.isConverted(place) || this.isOnComputedValues(place);
    }

    /** Whether nothing remains for the solvers to convert in an operation. */
    private isOnComputedValues(call: Place): boolean {
        const operands = this.operands(call);
        return operands.some(o => this.isComputed(o)) && operands.every(o => ast.isIntegerExp(o.node) || ast.isRealExp(o.node) || this.isComputed(o));
    }

    /** Whether an expression navigates a property of a metamodel, as far as its type is known. */
    private isProperty(node: ast.NavigationOrAttributeCallExp): boolean {
        const property = this.typing.property(node);
        return property ? !ast.isOclFeature(property.declaration) : !isThisModule(node.source) && this.isOfUnknownType(node);
    }

    /** Whether the solvers convert an operation on constants themselves. */
    private isConverted(call: Place): boolean {
        const name = nameOf(call.node as Call);
        const { source } = call.node as Call;
        const isOnNumbers = operations.isComparison(name) || operations.isArithmetic(name) || operations.isAggregate(name);
        return operations.isConnective(name) || operations.isGlobalConstraint(name) || name === 'reify'
            || name === 'oclIsUndefined' && ast.isNavigationOrAttributeCallExp(source) && this.isProperty(source)
            || operations.isEquality(name) && !this.isOnCollections(call)
            || isOnNumbers && !operations.isEquality(name) && !this.isOnCollections(call) && elementType(this.type(this.source(call))) !== STRING;
    }

    // ---- collections

    /** Whether an operation applies to each element of a collection of numbers. ATL has no such operations. */
    private isOnVectors(call: Place): boolean {
        const name = nameOf(call.node as Call);
        const isExtremum = (name === 'min' || name === 'max') && (call.node as Call).arguments.length === 0;
        return (operations.isArithmetic(name) && !isExtremum || operations.isComparison(name))
            && !this.isOnCollections(call) && this.operands(call).some(o => this.isCollection(o));
    }

    /** Whether an operator that numbers also have applies to two whole collections: an equality, or a difference. */
    private isOnCollections(call: Place): boolean {
        const name = nameOf(call.node as Call);
        const operands = this.operands(call);
        return (operations.isEquality(name) || name === '-') && operands.length === 2
            && operands.every(o => this.isCollection(o)) && !operands.every(o => this.isVectorOfNumbers(o));
    }

    /** Whether an expression is an attribute of the elements of a constant collection, or is computed from it. */
    private isVectorOfNumbers(place: Place): boolean {
        const { node } = place;
        const type = elementType(this.type(place));
        if (!this.isCollection(place) || isValue(type) && !isNumber(type)) {
            return false;
        }
        if (ast.isNavigationOrAttributeCallExp(node)) {
            return !this.readsVar(this.source(place)) && !(type.kind === 'class' && type.classifier.name !== 'Number');
        }
        if (isCallTo(node, 'toConstant')) {
            return this.isVectorOfNumbers(this.source(place));
        }
        if (isCall(node)) {
            return operations.isArithmetic(nameOf(node)) && this.operands(place).every(o => !this.isCollection(o) || this.isVectorOfNumbers(o));
        }
        const variable = this.variable(place);
        return variable !== undefined && 'value' in variable && this.isVectorOfNumbers(variable.value);
    }

    /** Whether the solver chooses the elements of a collection: a constraint on it is not a constraint on each element. */
    private isVariableCollection(place: Place): boolean {
        if (!this.isCollection(place) || !this.isVariable(place)) {
            return false;
        }
        const { node } = place;
        if (ast.isVariableExp(node)) {
            const variable = this.variable(place);
            return variable !== undefined && 'value' in variable && this.isVariableCollection(variable.value);
        }
        if (place.collected) {
            return this.parts(place).some(p => this.isVariableCollection(p));
        }
        if (ast.isNavigationOrAttributeCallExp(node)) {
            const source = this.source(place);
            return this.isVariable(source) && (this.isVariableCollection(source) || this.hasSeveralValues(node));
        }
        if (isCall(node)) {
            const name = nameOf(node);
            return name === 'var' ? this.isVariableCollection(this.source(place)) || this.hasSeveralValues(node.source)
                : operations.isTransformation(name) || this.isOnCollections(place) || this.operands(place).some(o => this.isVariableCollection(o));
        }
        if (ast.isIteratorExp(node)) {
            return node.name !== 'collect' || this.childrenOf(place).some(c => this.isVariableCollection(c));
        }
        if (ast.isIfExp(node)) {
            return this.isVariable(this.child(place, node.condition)) || this.childrenOf(place).some(c => this.isVariableCollection(c));
        }
        if (ast.isLetExp(node)) {
            return this.isVariableCollection(this.child(place, node.in_));
        }
        return !ast.isSequenceExp(node) || this.childrenOf(place).some(c => this.isVariableCollection(c));
    }

    /** Whether a single object may have several values for a property. */
    private hasSeveralValues(property: AstNode): boolean {
        return this.read(property)?.type.kind === 'collection';
    }

    // ---- constants and variables

    /** Finds the properties that are variables in some constraints, and constants in others. */
    private checkUses(constraints: Place[]): void {
        const uses: Uses = { variableRelations: new Map(), variableAttributes: new Map(), constantRelations: [], constantAttributes: new Map() };
        constraints.forEach(c => this.visit(c, 'constraint', uses));
        for (const attribute of uses.variableAttributes.keys()) {
            this.variableAttributes.add(attribute);
        }
        for (const { place, declaration } of uses.constantRelations) {
            const variable = uses.variableRelations.get(declaration);
            if (variable) {
                this.error(place, `'${print(declaration)}' is a constant here, but a variable at ${this.location(variable)}: `
                    + 'use var(), or toConstant() for its value before the resolution.');
            }
        }
        uses.constantAttributes.forEach((place, declaration) => {
            const variable = uses.variableAttributes.get(declaration);
            if (variable) {
                this.report('warning', place, `'${print(declaration)}' is a constant here, but a variable at ${this.location(variable)}: `
                    + 'the constraint uses its value before the resolution.');
            }
        });
    }

    private location(place: Place): string {
        const line = `line ${(place.node.$cstNode?.range.start.line ?? 0) + 1}`;
        const unit = AstUtils.findRootNode(place.node) as ast.Unit;
        return unit === this.unit ? line : `${line} of ${unit.name}`;
    }

    private visit(place: Place, mode: Mode, uses: Uses): void {
        const { node } = place;
        const visitParts = () => this.parts(place).forEach(p => this.visit(p, mode, uses));
        if (place.collected) {
            visitParts();
        } else if (isCallTo(node, 'toConstant')) {
            const source = this.source(place);
            if (this.isOnTarget(place)) {
                this.visit(this.source(source), mode, uses);
                this.record(source, 'constant', uses);
            } else {
                this.visit(source, 'constant', uses);
            }
        } else if (isCallTo(node, 'var')) {
            this.visitVar(place, mode, uses);
        } else if (isCallTo(node, 'stay') && mode === 'constraint') {
            const [source, ...args] = this.operands(place);
            this.visit(source, mode, uses);
            args.forEach(a => this.visit(a, 'computed', uses));
        } else {
            const helper = this.helper(node);
            if (helper) {
                this.visitHelper(place, helper, mode, uses);
            } else {
                this.record(place, mode, uses);
            }
            visitParts();
        }
    }

    private visitVar(call: Place, mode: Mode, uses: Uses): void {
        if (mode !== 'constraint') {
            this.error(call, "'var' is only supported in the constraints, and in the helpers that they call: this expression is computed before the resolution.");
            return;
        }
        const { source } = call.node as Call;
        if (!ast.isNavigationOrAttributeCallExp(source)) {
            this.error(call, "'var' must be called on a reference.");
            return;
        }
        const relation = this.source(call);
        const read = this.read(source);
        if (read) {
            if (isReference(read.type)) {
                if (!uses.variableRelations.has(read.declaration)) {
                    uses.variableRelations.set(read.declaration, relation);
                }
            } else if (elementType(read.type) !== UNKNOWN) {
                this.error(call, `'var' must be called on a reference, but '${print(read.declaration)}' is an attribute${isValueOfSolver(read.type)
                    ? ': it is already a variable.'
                    : ' that is neither a number, nor a boolean, nor an enumeration: the solver cannot change it.'}`);
            }
        }
        if (ast.isNavigationOrAttributeCallExp(relation.node)) {
            this.visit(this.source(relation), mode, uses);
        }
    }

    /** A helper that is computed before the resolution. */
    private visitHelper(call: Place, helper: ast.OclFeature, mode: Mode, uses: Uses): void {
        if (mode !== 'constant' && !this.isInComputedHelper && bodyOf(helper) && this.mayDependOnSolver(call.node)) {
            const reason = this.isRecursive(helper) ? 'is recursive' : 'has other definitions for some types';
            if (this.isOnlyForConstraints(helper)) {
                this.error(call, `'${helper.name}' ${reason}: it cannot use 'var', or the constraints of ATLc.`);
            } else {
                this.report('warning', call, `'${helper.name}' ${reason}: it is computed before the resolution, with the current values of the attributes.`
                    + ' Use toConstant() on it if this is intended.');
            }
        }
        const id = this.nodeIds.get(helper) ?? this.nodeIds.size;
        this.nodeIds.set(helper, id);
        const key = `${id} ${mode}`;
        const body = this.visitedHelpers.has(key) ? undefined : this.bodyAt(call, helper);
        this.visitedHelpers.add(key);
        if (body) {
            const wasInComputedHelper = this.isInComputedHelper;
            this.isInComputedHelper = true;
            this.visit(body, mode === 'constant' ? mode : 'computed', uses);
            this.isInComputedHelper = wasInComputedHelper;
        }
    }

    private record(place: Place, mode: Mode, uses: Uses): void {
        const read = this.read(place.node);
        if (!read) {
            return;
        }
        const { declaration, type } = read;
        if (isReference(type)) {
            if (mode !== 'constant') {
                uses.constantRelations.push({ place, declaration, type });
            }
        } else if (isValueOfSolver(type)) {
            const attributes = mode !== 'constraint' ? uses.constantAttributes : this.isIndirect(place) ? undefined : uses.variableAttributes;
            if (attributes && !attributes.has(declaration)) {
                attributes.set(declaration, place);
            }
        }
    }

    // ---- constraints

    /** @param isGroup whether the value is a group of constraints, and not a single one */
    private checkBinding(value: Place, isGroup: boolean): void {
        const { node } = value;
        if (ast.isLetExp(node)) {
            this.checkVariable(value);
            this.checkBinding(this.child(value, node.in_), isGroup);
        } else if (isGroup && ast.isCollectionExp(node)) {
            this.childrenOf(value).forEach(e => this.checkConstraint(e));
        } else {
            this.checkConstraint(value, isGroup);
        }
    }

    private checkVariable(let_: Place): void {
        const { variableDeclaration: declaration } = let_.node as ast.LetExp;
        if (declaration.initExpression) {
            const value = this.child(let_, declaration.initExpression);
            if (this.isExpression({ value, declaration })) {
                this.checkExpression(value);
            }
        }
    }

    /** @param isNew whether the expression is not itself the value of a target element, whose class limits what it can be */
    private checkConstraint(place: Place, isNew = true): void {
        const { node } = place;
        if (place.collected) {
            this.checkExpression(place, isNew);
        } else if (ast.isLetExp(node)) {
            this.checkVariable(place);
            this.checkConstraint(this.child(place, node.in_), isNew);
        } else if (ast.isCollectionExp(node)) {
            this.childrenOf(place).forEach(e => this.checkConstraint(e));
        } else if (ast.isIfExp(node)) {
            const condition = this.child(place, node.condition);
            this.checkExpression(condition);
            // the branches are constraints of their own when the solver does not choose one of them
            const isChosen = this.isVariable(condition);
            [node.thenExpression, node.elseExpression].filter(b => b !== undefined).map(b => this.child(place, b))
                .forEach(b => isChosen ? this.checkExpression(b) : this.checkConstraint(b));
        } else if (ast.isIteratorExp(node) && node.name === 'forAll' && this.isVariable(place) && !this.isVariable(this.source(place))) {
            this.checkConstraint(this.child(place, node.body));
        } else if (isCall(node) && !this.isComputed(place)) {
            this.checkConstraintCall(place, isNew);
        } else {
            this.checkCondition(place, isNew);
        }
    }

    private checkConstraintCall(call: Place, isNew: boolean): void {
        const name = nameOf(call.node as Call);
        if (!this.isSupported(call)) {
            this.notSupported(call, name);
        } else if (name === 'and') {
            this.operands(call).forEach(o => this.checkConstraint(o));
        } else if (name === 'stay') {
            this.checkStay(call);
        } else if (name === 'suggest') {
            this.operands(call).forEach(o => this.checkExpression(o));
        } else if (operations.isComparison(name) || operations.isPredicate(name) || operations.isConnective(name) || operations.isGlobalConstraint(name)) {
            this.checkExpression(call);
        } else {
            this.checkCondition(call, isNew);
        }
    }

    /** A boolean expression that is not a constraint of the solvers. */
    private checkCondition(place: Place, isNew: boolean): void {
        this.checkExpression(place, isNew || elementType(this.type(place)) === BOOLEAN);
    }

    private checkStay(call: Place): void {
        const source = this.source(call);
        if (!this.isVariable(source)) {
            this.error(call, "'stay' needs a variable: use var() before it.");
        } else if (this.isVariableCollection(source) && !isCallTo(source.node, 'var')) {
            this.error(call, "'stay' is only supported on a reference or on a number, and not on a collection that the solver computes: "
                + 'if a filter gives it, use toConstant() on its attributes.');
        } else {
            this.checkExpression(source);
        }
    }

    // ---- expressions

    private checkExpression(place: Place, isNew = true): void {
        const { node } = place;
        if (isNew && this.isComputed(place)) {
            return;
        }
        if (ast.isIntegerExp(node) || ast.isRealExp(node) || ast.isVariableExp(node)) {
            return;
        }
        if (place.collected) {
            this.parts(place).filter(p => this.isVariable(p)).forEach(p => this.checkExpression(p));
        } else if (ast.isNavigationOrAttributeCallExp(node)) {
            if (node.source && !isThisModule(node.source) && this.isVariable(this.source(place))) {
                if (this.isProperty(node)) {
                    this.checkExpression(this.source(place));
                } else if (this.typing.property(node)) {
                    this.notSupported(place, node.feature?.$refText);
                }
            }
        } else if (isCall(node)) {
            this.checkOperation(place);
        } else if (!isNew) {
            if (this.type(place) !== UNKNOWN) {
                this.error(place, 'This expression is not supported as the value of this element.');
            }
        } else if (ast.isIteratorExp(node)) {
            this.checkIterator(place);
        } else if (ast.isLetExp(node)) {
            this.checkVariable(place);
            this.checkExpression(this.child(place, node.in_));
        } else if (ast.isIfExp(node)) {
            this.childrenOf(place).forEach(c => this.checkExpression(c));
        } else if (ast.isCollectionExp(node)) {
            const elements = this.childrenOf(place);
            if (elements.some(e => this.isCollection(e)) && !isFlattened(place)) {
                this.nestedCollections(place);
            }
            elements.forEach(e => this.checkExpression(e));
        } else {
            this.error(place, 'ATLc cannot compile this expression in a constraint.');
        }
    }

    private checkOperation(call: Place): void {
        const node = call.node as Call;
        const name = nameOf(node);
        const source = this.source(call);
        if (!this.isSupported(call)) {
            this.notSupported(call, name);
        } else if (name === 'var') {
            this.checkOptions(node);
            if (ast.isNavigationOrAttributeCallExp(source.node) && this.isVariable(this.source(source))) {
                this.checkExpression(this.source(source));
            }
        } else if (name === 'toConstant') {
            if (this.isOnTarget(call)) {
                this.checkExpression(this.source(source));
            }
        } else if (operations.isExpressionOfARule(name)) {
            if (!ast.isNavigationOrAttributeCallExp(source.node) && !ast.isVariableExp(source.node)) {
                this.error(call, `'${name}' can only be called on a property or a variable.`);
            }
        } else if (name === 'reify') {
            this.checkConstraint(source);
        } else if (operations.isPreference(name)) {
            this.error(call, `'${name}' is a constraint: it cannot be a part of a condition, or depend on the variables.`);
        } else if (['oclIsKindOf', 'oclIsTypeOf', 'oclAsType'].includes(name)) {
            if (this.isCollection(source)) {
                this.error(call, `'${name}' is only supported on a single object in a constraint.`);
            }
            this.checkExpression(source);
        } else {
            this.checkOperands(call, name);
            this.operands(call).filter(o => !ast.isOclUndefinedExp(o.node)).forEach(o => this.checkExpression(o));
        }
    }

    /** var(Tuple{max = 10, encoding = 'links'}): both are optional. */
    private checkOptions(call: Call): void {
        const [options, ...others] = call.arguments;
        if (!options) {
            return;
        }
        const report = (node: ast.OclExpression | ast.TuplePart, message: string) => {
            this.error({ node: node as ast.OclExpression, position: node, values: { parameters: new Map() }, children: new Map() }, message);
        };
        if (others.length > 0 || !ast.isTupleExp(options)) {
            report(options, "The options of 'var' are a tuple, such as var(Tuple{max = 10, encoding = 'links'}).");
            return;
        }
        for (const option of options.elements) {
            const { varName, initExpression: value } = option;
            if (!(varName === 'max' && ast.isIntegerExp(value))
                && !(varName === 'encoding' && ast.isStringExp(value) && ENCODINGS.includes(value.stringSymbol))) {
                report(option, `The options of 'var' are max, which is an integer, and encoding, which is '${ENCODINGS.join("' or '")}': both must be literals.`);
            }
        }
    }

    private checkOperands(call: Place, name: string): void {
        const [source, ...args] = this.operands(call);
        if (name === 'oclIsUndefined') {
            if (ast.isNavigationOrAttributeCallExp(source.node) && !this.isVariable(this.source(source)) && this.isVariable(source)) {
                this.error(call, "'oclIsUndefined' is only supported on references in a constraint.");
            }
            return;
        }
        if ([source, ...args].some(o => ast.isOclUndefinedExp(o.node))) {
            return;
        }
        const isOnSingleValues = operations.isConnective(name) || !this.isOnCollections(call)
            && (operations.isComparison(name) || operations.isArithmetic(name) && args.length > 0 || ['-', 'abs', 'sqr'].includes(name));
        if (isOnSingleValues) {
            this.checkSingle(source, name);
        }
        if (isOnSingleValues || operations.isOnElements(name)) {
            args.forEach(a => this.checkSingle(a, name));
        }
    }

    private checkSingle(operand: Place, operation: string): void {
        if (this.isVariableCollection(operand)) {
            this.error(operand, `'${operation}' needs a single value, and not a collection that the solver computes: `
                + 'use an operation on collections, such as forAll, exists or sum.');
        }
    }

    private checkIterator(place: Place): void {
        const { name, iterators, body } = place.node as ast.IteratorExp;
        if (!operations.isIteratorSupported(name)) {
            this.notSupported(place, name);
            return;
        }
        if (!body) {
            return;
        }
        const bodyPlace = this.child(place, body);
        if (iterators.length > 1 && name !== 'forAll' && name !== 'exists') {
            this.error(place, `'${name}' only has one variable.`);
        } else if (name === 'collect' && this.isCollection(bodyPlace) && !isFlattened(place)) {
            this.nestedCollections(place);
        }
        const source = this.source(place);
        if (this.isVariable(source)) {
            this.checkExpression(source);
        }
        this.checkExpression(bodyPlace);
    }

    private notSupported(place: Place, name: string | undefined): void {
        this.error(place, `'${name}' is not supported in a constraint on what depends on the solver: use toConstant() on the attributes that it should not change.`);
    }

    private nestedCollections(place: Place): void {
        this.error(place, 'The collections in a collection are not supported in a constraint: use flatten() on it.');
    }
}

/** What the constraints of a module read, with the first place for each property. */
interface Uses {
    variableRelations: Map<Property, Place>
    variableAttributes: Map<Property, Place>
    constantRelations: Read[]
    constantAttributes: Map<Property, Place>
}

type HelperCall = Call | ast.NavigationOrAttributeCallExp;

function isConstraint(binding: ast.Binding): boolean {
    const { type } = binding.$container;
    return ast.isOclModelElement(type) && type.metamodel?.$refText === 'Constraints' && PROPERTIES.includes(binding.propertyName);
}

function isCall(node: AstNode): node is Call {
    return ast.isOperationCallExp(node) || ast.isCollectionOperationCallExp(node) || ast.isOperatorCallExp(node);
}

function isCallTo(node: AstNode, name: string): node is Call {
    return isCall(node) && operationName(node) === name;
}

function nameOf(call: Call): string {
    return operationName(call) ?? '';
}

function bodyOf(helper: ast.OclFeature): ast.OclExpression | undefined {
    return ast.isOperation(helper) ? helper.body : helper.initExpression;
}

function isFlattened(collection: Place): boolean {
    return collection.parent !== undefined && isCallTo(collection.parent.node, 'flatten');
}

/** The closest expressions that a node contains, without the types. */
function expressionsIn(node: AstNode): ast.OclExpression[] {
    return AstUtils.streamContents(node).flatMap(n => ast.isOclType(n) ? [] : ast.isOclExpression(n) ? [n] : expressionsIn(n)).toArray();
}

function print({ owner, name }: Property): string {
    return `${owner.name}.${name}`;
}

function elementType(type: Type): Type {
    return type.kind === 'collection' ? elementType(type.element) : type;
}

function isNumber(type: Type): boolean {
    return type === INTEGER || type === REAL;
}

function isEnumeration(type: Type): boolean {
    const { kind } = elementType(type);
    return kind === 'enum' || kind === 'literal';
}

/** Whether the values of a type are not objects. */
function isValue(type: Type): boolean {
    return isNumber(type) || type === BOOLEAN || type === STRING || isEnumeration(type);
}

/** Whether a property has a type whose values the solver can change. */
function isValueOfSolver(type: Type): boolean {
    const element = elementType(type);
    return isEnumeration(element) || isNumber(element) || element === BOOLEAN;
}

function isReference(type: Type): boolean {
    return elementType(type).kind === 'class';
}
