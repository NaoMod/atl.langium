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

import { ECORE_URI } from '../metamodel/ecore-metamodel.js';
import type { Classifier, TypedElement } from '../metamodel/model.js';

/** `Collection` can be any of the others. `?` could not be determined: it is compatible with every other one. */
export type CollectionKind = 'Sequence' | 'OrderedSet' | 'Set' | 'Bag' | 'Collection' | '?';

/** The names of the predefined types. `?` is a type that could not be determined, compatible with every other one. */
type SimpleName = '?' | 'OclAny' | 'OclVoid' | 'thisModule' | 'Boolean' | 'Integer' | 'Real' | 'String';

export interface SimpleType { kind: 'simple', name: SimpleName }
export interface CollectionType { kind: 'collection', collection: CollectionKind, element: Type }
export interface MapType { kind: 'map', key: Type, value: Type }
export interface TupleType { kind: 'tuple', parts: ReadonlyMap<string, Type> }
/** What a lazy or called rule returns: its target elements. Where a tuple is not expected, it is the first one. */
export interface RuleResultType { kind: 'rule', rule: string, parts: ReadonlyMap<string, Type>, defaultType: Type }
/** The type of a literal such as `#left`, which does not tell its enumeration. */
export interface EnumLiteralType { kind: 'literal', literals: readonly string[] }
export interface EnumType { kind: 'enum', classifier: Classifier }
/** A class, or a data type that has no equivalent in OCL. */
export interface ClassType { kind: 'class', classifier: Classifier }
/** The type of an expression that denotes a type, such as the argument of `oclIsKindOf`. */
export interface MetaType { kind: 'meta', type: Type }
/** A type variable of a signature. */
export interface TypeVariable { kind: 'variable', name: string }

export type Type = SimpleType | CollectionType | MapType | TupleType | RuleResultType | EnumLiteralType | EnumType
    | ClassType | MetaType | TypeVariable;

const simple = (name: SimpleName): SimpleType => ({ kind: 'simple', name });

export const UNKNOWN = simple('?');
export const ANY = simple('OclAny');
/** The type of OclUndefined, and of the elements of an empty literal. It conforms to every type. */
export const VOID = simple('OclVoid');
export const MODULE = simple('thisModule');
export const BOOLEAN = simple('Boolean');
export const INTEGER = simple('Integer');
export const REAL = simple('Real');
export const STRING = simple('String');

export function collectionOf(collection: CollectionKind, element: Type): CollectionType {
    return { kind: 'collection', collection, element };
}

export function metaType(type: Type): MetaType {
    return { kind: 'meta', type };
}

export function partsOf(type: Type): ReadonlyMap<string, Type> {
    return type.kind === 'tuple' || type.kind === 'rule' ? type.parts : new Map();
}

export function isUnknownOrVoid(type: Type): boolean {
    return type === UNKNOWN || type === VOID;
}

/** The kind of the result of collect: the order is kept, but the results may be duplicated. */
export function collectKind(kind: CollectionKind): CollectionKind {
    switch (kind) {
        case 'OrderedSet': return 'Sequence';
        case 'Set': return 'Bag';
        default: return kind;
    }
}

function partsToString(parts: ReadonlyMap<string, Type>): string {
    return `(${[...parts].map(([name, type]) => `${name} : ${typeToString(type)}`).join(', ')})`;
}

export function typeToString(type: Type): string {
    switch (type.kind) {
        case 'simple':
        case 'variable': return type.name;
        case 'collection': return `${type.collection === '?' ? 'Collection' : type.collection}(${typeToString(type.element)})`;
        case 'map': return `Map(${typeToString(type.key)}, ${typeToString(type.value)})`;
        case 'tuple': return 'TupleType' + partsToString(type.parts);
        case 'rule': return type.rule + partsToString(type.parts);
        case 'literal': return `Enum(${type.literals.map(l => '#' + l).join(', ')})`;
        case 'enum':
        case 'class': return `${type.classifier.owner.name}!${type.classifier.name}`;
        case 'meta': return type.type === ANY ? 'OclType' : `OclType(${typeToString(type.type)})`;
    }
}

// ---- metamodels

/** The data types of the metamodels that do not give their Java classes, as those translated from KM3. */
const PRIMITIVES: Record<string, Type> = {
    String: STRING, Boolean: BOOLEAN, Integer: INTEGER, UnlimitedNatural: INTEGER, Real: REAL, Double: REAL
};

const JAVA_CLASSES: Record<string, Type> = {
    boolean: BOOLEAN, 'java.lang.Boolean': BOOLEAN, 'java.lang.String': STRING, 'java.lang.Object': ANY,
    ...Object.fromEntries(['int', 'long', 'short', 'byte', 'java.lang.Integer', 'java.lang.Long', 'java.lang.Short',
        'java.lang.Byte', 'java.math.BigInteger'].map(c => [c, INTEGER])),
    ...Object.fromEntries(['double', 'float', 'java.lang.Double', 'java.lang.Float', 'java.math.BigDecimal'].map(c => [c, REAL]))
};

/** The type of the instances of a classifier. */
export function typeOfClassifier(classifier: Classifier | undefined): Type {
    if (!classifier) {
        return UNKNOWN;
    }
    if (classifier.kind === 'enum') {
        return { kind: 'enum', classifier };
    }
    const primitive = classifier.kind === 'class' ? undefined
        : classifier.instanceClass ? JAVA_CLASSES[classifier.instanceClass] : PRIMITIVES[classifier.name];
    return primitive ?? { kind: 'class', classifier };
}

/** The type of the value of a feature, or of the result of an operation. */
export function typeOfElement({ type, many, ordered, unique }: TypedElement): Type {
    const element = type === 'nothing' ? VOID : type === 'any' ? ANY : typeOfClassifier(type());
    if (!many) {
        return element;
    }
    return collectionOf(ordered ? unique ? 'OrderedSet' : 'Sequence' : unique ? 'Set' : 'Bag', element);
}

/** The same metamodel may come from several files. */
function isSameClassifier(a: Classifier, b: Classifier): boolean {
    return a === b || a.name === b.name && a.owner.nsURI !== undefined && a.owner.nsURI === b.owner.nsURI;
}

function isSubclass(a: Classifier, b: Classifier): boolean {
    return isSameClassifier(a, b)
        || a.kind === 'class' && (b.name === 'EObject' && b.owner.nsURI === ECORE_URI || a.hierarchy.some(c => isSameClassifier(c, b)));
}

// ---- relations

function sameParts(a: ReadonlyMap<string, Type>, b: ReadonlyMap<string, Type>): boolean {
    return a.size === b.size && [...a].every(([name, type]) => b.has(name) && sameType(type, b.get(name)!));
}

export function sameType(a: Type, b: Type): boolean {
    if (a === b) {
        return true;
    }
    switch (a.kind) {
        case 'simple': return b.kind === 'simple' && a.name === b.name;
        case 'variable': return b.kind === 'variable' && a.name === b.name;
        case 'collection': return b.kind === 'collection' && a.collection === b.collection && sameType(a.element, b.element);
        case 'map': return b.kind === 'map' && sameType(a.key, b.key) && sameType(a.value, b.value);
        case 'tuple': return b.kind === 'tuple' && sameParts(a.parts, b.parts);
        case 'rule': return b.kind === 'rule' && a.rule === b.rule && sameParts(a.parts, b.parts);
        case 'literal': return b.kind === 'literal' && a.literals.length === b.literals.length && a.literals.every(l => b.literals.includes(l));
        case 'enum':
        case 'class': return b.kind === a.kind && isSameClassifier(a.classifier, b.classifier);
        case 'meta': return b.kind === 'meta' && sameType(a.type, b.type);
    }
}

export const CONSTRAINTS_URI = 'http://eris.eseo.fr/ATLC/Constraints';

export function isConstraintsClass(type: Type, name: string): boolean {
    return type.kind === 'class' && type.classifier.name === name && type.classifier.owner.nsURI === CONSTRAINTS_URI;
}

/** In ATLc, a Boolean (a constraint), an Integer or a Real is accepted where an Expression is expected. */
function isConverted(from: Type, to: Type): boolean {
    return (from === BOOLEAN || from === INTEGER || from === REAL) && isConstraintsClass(to, 'Expression');
}

/**
 * Whether the values of a type are also values of another one (OCL 2.3.1, 8.2).
 *
 * @param lenient whether a Set is accepted as a Sequence, etc. This is not OCL, but a binding accepts any kind, and
 *                it tells when only the kinds are wrong.
 */
export function conformsTo(sub: Type, sup: Type, lenient = false): boolean {
    // a variable accepts any type: see unify
    if (sub === UNKNOWN || sup === UNKNOWN || sup === ANY || sub === VOID || sup.kind === 'variable' || sameType(sub, sup)) {
        return true;
    }
    switch (sub.kind) {
        case 'rule': return sup.kind === 'tuple' ? partsConform(sub.parts, sup.parts, lenient) : conformsTo(sub.defaultType, sup, lenient);
        case 'collection': return sup.kind === 'collection'
            && (sup.collection === 'Collection' || sup.collection === sub.collection || sub.collection === '?' || sup.collection === '?' || lenient)
            && conformsTo(sub.element, sup.element, lenient);
        case 'map': return sup.kind === 'map' && conformsTo(sub.key, sup.key, lenient) && conformsTo(sub.value, sup.value, lenient);
        case 'tuple': return sup.kind === 'tuple' && partsConform(sub.parts, sup.parts, lenient);
        case 'literal': {
            const literals = sup.kind === 'literal' ? sup.literals : sup.kind === 'enum' ? sup.classifier.literals : [];
            return sub.literals.every(l => literals.includes(l));
        }
        // any type is an OclType
        case 'meta': return sup.kind === 'meta' && sup.type === ANY;
        case 'class': return sup.kind === 'class' && (isSubclass(sub.classifier, sup.classifier) || sub.classifier.isIncomplete);
        // OCL 2.3.1, 8.2.3: Integer conforms to Real
        default: return sub === INTEGER && sup === REAL || isConverted(sub, sup);
    }
}

/** Whether some values of a type can be values of another one: only running the transformation tells which ones. */
export function mayConformTo(sub: Type, sup: Type): boolean {
    return conformsTo(sub, sup) || conformsTo(sup, sub);
}

function partsConform(sub: ReadonlyMap<string, Type>, sup: ReadonlyMap<string, Type>, lenient: boolean): boolean {
    return [...sup].every(([name, type]) => sub.has(name) && conformsTo(sub.get(name)!, type, lenient));
}

/**
 * The most specific type to which both types conform. An unknown type gives the other one: it does not hide what is
 * known. The conversions of ATLc are not considered.
 */
export function commonSupertype(a: Type, b: Type): Type {
    if (sameType(a, b) || isUnknownOrVoid(b)) {
        return a;
    }
    if (isUnknownOrVoid(a)) {
        return b;
    }
    if (a.kind === 'collection' && b.kind === 'collection') {
        const kind = a.collection === b.collection || b.collection === '?' ? a.collection : a.collection === '?' ? b.collection : 'Collection';
        return collectionOf(kind, commonSupertype(a.element, b.element));
    }
    if (a.kind === 'map' && b.kind === 'map') {
        return { kind: 'map', key: commonSupertype(a.key, b.key), value: commonSupertype(a.value, b.value) };
    }
    if (a.kind === 'rule' && b.kind === 'rule') {
        return {
            kind: 'rule',
            rule: [...new Set([...a.rule.split('|'), ...b.rule.split('|')])].join('|'),
            parts: commonParts(a.parts, b.parts),
            defaultType: commonSupertype(a.defaultType, b.defaultType)
        };
    }
    if ((a.kind === 'rule' || a.kind === 'tuple') && (b.kind === 'rule' || b.kind === 'tuple')) {
        return { kind: 'tuple', parts: commonParts(a.parts, b.parts) };
    }
    if (a.kind === 'rule') {
        return commonSupertype(a.defaultType, b);
    }
    if (b.kind === 'rule') {
        return commonSupertype(a, b.defaultType);
    }
    if (a.kind === 'literal' && b.kind === 'literal') {
        return { kind: 'literal', literals: [...new Set([...a.literals, ...b.literals])] };
    }
    if (a.kind === 'class' && b.kind === 'class') {
        return commonClass(a, b);
    }
    if (a.kind === 'meta' && b.kind === 'meta') {
        return metaType(ANY);
    }
    if (isConverted(a, b) || isConverted(b, a)) {
        return ANY;
    }
    return conformsTo(a, b) ? b : conformsTo(b, a) ? a : ANY;
}

function commonParts(a: ReadonlyMap<string, Type>, b: ReadonlyMap<string, Type>): Map<string, Type> {
    return new Map([...a].filter(([name]) => b.has(name)).map(([name, type]) => [name, commonSupertype(type, b.get(name)!)]));
}

function commonClass(a: ClassType, b: ClassType): Type {
    const common = [a.classifier, ...a.classifier.superTypes].filter(c => isSubclass(b.classifier, c));
    // with multiple inheritance, there may be several most specific ones: the first is kept
    const classifier = common.find(c => !common.some(o => !isSameClassifier(o, c) && isSubclass(o, c)));
    return classifier ? { kind: 'class', classifier } : a.classifier.isIncomplete || b.classifier.isIncomplete ? UNKNOWN : ANY;
}

/** Binds the variables of the type of a signature, so that the actual type conforms to it. */
export function unify(signature: Type, actual: Type, bindings: Map<string, Type>): void {
    if (signature.kind === 'variable') {
        bindings.set(signature.name, commonSupertype(bindings.get(signature.name) ?? UNKNOWN, actual));
    } else if (signature.kind === 'collection' && actual.kind === 'collection') {
        unify(signature.element, actual.element, bindings);
    } else if (signature.kind === 'map' && actual.kind === 'map') {
        unify(signature.key, actual.key, bindings);
        unify(signature.value, actual.value, bindings);
    } else if (signature.kind === 'tuple') {
        const actualParts = partsOf(actual);
        for (const [name, type] of signature.parts) {
            if (actualParts.has(name)) {
                unify(type, actualParts.get(name)!, bindings);
            }
        }
    }
}

/** Replaces the variables by the types bound to them, or by default if there is none. */
export function substitute(type: Type, bindings: ReadonlyMap<string, Type>, defaultType: Type): Type {
    switch (type.kind) {
        case 'variable': return bindings.get(type.name) ?? defaultType;
        case 'collection': return collectionOf(type.collection, substitute(type.element, bindings, defaultType));
        case 'map': return { kind: 'map', key: substitute(type.key, bindings, defaultType), value: substitute(type.value, bindings, defaultType) };
        case 'tuple': return { kind: 'tuple', parts: new Map([...type.parts].map(([name, part]) => [name, substitute(part, bindings, defaultType)])) };
        default: return type;
    }
}

export function withoutVariables(type: Type): Type {
    return substitute(type, new Map(), ANY);
}
