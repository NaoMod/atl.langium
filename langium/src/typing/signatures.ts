/****************************************************************
 *  Copyright (C) 2020 ESEO
 *  Copyright (C) 2021 ESEO, Université d'Angers
 *  Copyright (C) 2026 IMT Atlantique
 *
 *  This program and the accompanying materials are made
 *  available under the terms of the Eclipse Public License 2.0
 *  which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 *  Contributors:
 *    - Frédéric Jouault
 *    - Théo Le Calvar
 *
 *  SPDX-License-Identifier: EPL-2.0
 ****************************************************************/

// The signatures of the operations. They come from fr.eseo.atl.typing, in the repository atol, where each one is a
// helper that has a body. The type variables are written TP!name.

/** The operations of OCL and ATL. */
export const OCL_SIGNATURES = `
context OclAny def: isAssignableFrom(o : OclAny) : Boolean
context OclType def: name : String
context OclAny def: refImmediateComposite() : OclAny
context OclAny def: toString() : String
context OclAny def: oclType() : OclType
context OclAny def: "="(o : OclAny) : Boolean
context OclAny def: "<>"(o : OclAny) : Boolean
context OclAny def: oclIsKindOf(o : OclType) : Boolean
context OclAny def: oclIsTypeOf(o : OclType) : Boolean
context OclAny def: oclIsUndefined() : Boolean
context TP!E def: debug(message : String) : TP!E
context TP!E def: debug() : TP!E
context TP!E def: refSetValue(name : String, value : OclAny) : TP!E
context OclAny def: refGetValue(name : String) : OclAny
context OclAny def: refInvokeOperation(name : String, arguments : Sequence(OclAny)) : OclAny
context Integer def: "-"() : Integer
context Integer def: "-"(o : Integer) : Integer
context Integer def: "+"(o : Integer) : Integer
context Integer def: "*"(o : Integer) : Integer
context Integer def: "/"(o : Integer) : Real
context Integer def: ">="(o : Integer) : Boolean
context Integer def: ">"(o : Integer) : Boolean
context Integer def: "<="(o : Integer) : Boolean
context Integer def: "<"(o : Integer) : Boolean
context Integer def: abs() : Integer
context Integer def: max(o : Integer) : Integer
context Integer def: min(o : Integer) : Integer
context Integer def: "div"(o : Integer) : Integer
context Integer def: "mod"(o : Integer) : Integer
context Integer def: "-"(o : Real) : Real
context Integer def: "+"(o : Real) : Real
context Integer def: "*"(o : Real) : Real
context Integer def: "/"(o : Real) : Real
context Integer def: ">="(o : Real) : Boolean
context Integer def: ">"(o : Real) : Boolean
context Integer def: "<="(o : Real) : Boolean
context Integer def: "<"(o : Real) : Boolean
context Real def: "-"() : Real
context Real def: "-"(o : Real) : Real
context Real def: "+"(o : Real) : Real
context Real def: "*"(o : Real) : Real
context Real def: "/"(o : Real) : Real
context Real def: ">="(o : Real) : Boolean
context Real def: ">"(o : Real) : Boolean
context Real def: "<="(o : Real) : Boolean
context Real def: "<"(o : Real) : Boolean
context Real def: floor() : Integer
context Real def: round() : Integer
context Real def: max(o : Real) : Real
context Real def: min(o : Real) : Real
context Real def: sin() : Real
context Real def: asin() : Real
context Real def: cos() : Real
context Real def: acos() : Real
context Real def: tan() : Real
context Real def: atan2(o : Real) : Real
context Real def: toDegree() : Real
context Real def: toRadian() : Real
context Real def: exp() : Real
context Real def: log() : Real
context Real def: sqrt() : Real
context Real def: abs() : Real
context Real def: "-"(o : Integer) : Real
context Real def: "+"(o : Integer) : Real
context Real def: "*"(o : Integer) : Real
context Real def: "/"(o : Integer) : Real
context Real def: ">="(o : Integer) : Boolean
context Real def: ">"(o : Integer) : Boolean
context Real def: "<="(o : Integer) : Boolean
context Real def: "<"(o : Integer) : Boolean
context Collection(TP!E) def: asOrderedSet() : OrderedSet(TP!E)
context Collection(TP!E) def: asSet() : Set(TP!E)
context Collection(TP!E) def: asSequence() : Sequence(TP!E)
context Collection(TP!E) def: asBag() : Bag(TP!E)
context Collection(TP!E) def: sum() : TP!E
context Collection(TP!E) def: includes(o : TP!E) : Boolean
context Collection(TP!E) def: excludes(o : TP!E) : Boolean
context Collection(TP!E) def: includesAll(o : Collection(TP!E)) : Boolean
context Collection(TP!E) def: excludesAll(o : Collection(TP!E)) : Boolean
context Collection(TP!E) def: count(o : TP!E) : Integer
context Collection(TP!E) def: isEmpty() : Boolean
context Collection(TP!E) def: notEmpty() : Boolean
context Collection(TP!E) def: size() : Integer
context Collection(TP!E) def: including(o : TP!E) : Collection(TP!E)
context Collection(TP!E) def: excluding(o : TP!E) : Collection(TP!E)
context Collection(TP!E) def: union(o : Collection(TP!E)) : Collection(TP!E)
context Collection(Collection(TP!E)) def: flatten() : Collection(TP!E)
context Sequence(TP!E) def: including(o : TP!E) : Sequence(TP!E)
context Sequence(TP!E) def: excluding(o : TP!E) : Sequence(TP!E)
context Sequence(TP!E) def: union(o : Collection(TP!E)) : Sequence(TP!E)
context Sequence(Collection(TP!E)) def: flatten() : Sequence(TP!E)
context OrderedSet(TP!E) def: including(o : TP!E) : OrderedSet(TP!E)
context OrderedSet(TP!E) def: excluding(o : TP!E) : OrderedSet(TP!E)
context OrderedSet(TP!E) def: union(o : Collection(TP!E)) : OrderedSet(TP!E)
context OrderedSet(Collection(TP!E)) def: flatten() : OrderedSet(TP!E)
context Set(TP!E) def: including(o : TP!E) : Set(TP!E)
context Set(TP!E) def: excluding(o : TP!E) : Set(TP!E)
context Set(TP!E) def: union(o : Collection(TP!E)) : Set(TP!E)
context Set(Collection(TP!E)) def: flatten() : Set(TP!E)
context Bag(TP!E) def: including(o : TP!E) : Bag(TP!E)
context Bag(TP!E) def: excluding(o : TP!E) : Bag(TP!E)
context Bag(TP!E) def: union(o : Collection(TP!E)) : Bag(TP!E)
context Bag(Collection(TP!E)) def: flatten() : Bag(TP!E)
context Sequence(TP!E) def: append(e : TP!E) : Sequence(TP!E)
context Sequence(TP!E) def: prepend(e : TP!E) : Sequence(TP!E)
context Sequence(TP!E) def: insertAt(i : Integer, e : TP!E) : Sequence(TP!E)
context Sequence(TP!E) def: reverse() : Sequence(TP!E)
context Sequence(TP!E) def: concat(o : Collection(TP!E)) : Sequence(TP!E)
context Sequence(TP!E) def: first() : TP!E
context Sequence(TP!E) def: last() : TP!E
context Sequence(TP!E) def: at(i : Integer) : TP!E
context Sequence(TP!E) def: get(i : Integer) : TP!E
context Sequence(TP!E) def: indexOf(o : TP!E) : Integer
context OrderedSet(TP!E) def: append(e : TP!E) : OrderedSet(TP!E)
context OrderedSet(TP!E) def: prepend(e : TP!E) : OrderedSet(TP!E)
context OrderedSet(TP!E) def: insertAt(i : Integer, e : TP!E) : OrderedSet(TP!E)
context OrderedSet(TP!E) def: reverse() : OrderedSet(TP!E)
context OrderedSet(TP!E) def: concat(o : Collection(TP!E)) : OrderedSet(TP!E)
context OrderedSet(TP!E) def: first() : TP!E
context OrderedSet(TP!E) def: last() : TP!E
context OrderedSet(TP!E) def: at(i : Integer) : TP!E
context OrderedSet(TP!E) def: get(i : Integer) : TP!E
context OrderedSet(TP!E) def: indexOf(o : TP!E) : Integer
context Sequence(TP!E) def: subSequence(lower : Integer, upper : Integer) : Sequence(TP!E)
context OrderedSet(TP!E) def: subOrderedSet(lower : Integer, upper : Integer) : OrderedSet(TP!E)
context Set(TP!E) def: intersection(k : Set(TP!E)) : Set(TP!E)
context Set(TP!E) def: "-"(k : Set(TP!E)) : Set(TP!E)
context Set(TP!E) def: symetricDifference(k : Set(TP!E)) : Set(TP!E)
context Set(TP!E) def: symmetricDifference(k : Set(TP!E)) : Set(TP!E)
context Map(TP!K, TP!V) def: get(k : TP!K) : TP!V
context Map(TP!K, TP!V) def: containsKey(k : TP!K) : Boolean
context Map(TP!K, TP!V) def: getKeys() : Set(TP!K)
context Map(TP!K, TP!V) def: getValues() : Bag(TP!V)
context Map(TP!K, TP!V) def: union(k : Map(TP!K, TP!V)) : Map(TP!K, TP!V)
context Map(TP!K, TP!V) def: including(k : TP!K, v : TP!V) : Map(TP!K, TP!V)
context String def: size() : Integer
context String def: toInteger() : Integer
context String def: toReal() : Real
context String def: "+"(o : OclAny) : String
context String def: "<"(o : String) : Boolean
context String def: "<="(o : String) : Boolean
context String def: ">"(o : String) : Boolean
context String def: ">="(o : String) : Boolean
context String def: concat(o : String) : String
context String def: substring(lower : Integer, upper : Integer) : String
context String def: toUpper() : String
context String def: toLower() : String
context String def: toSequence() : Sequence(String)
context String def: trim() : String
context String def: startsWith(s : String) : Boolean
context String def: endsWith(s : String) : Boolean
context String def: indexOf(s : String) : Integer
context String def: lastIndexOf(s : String) : Integer
context String def: split(regex : String) : Sequence(String)
context String def: replaceAll(find : String, replacement : String) : String
context String def: regexReplaceAll(regex : String, replacement : String) : String
context Boolean def: "not"() : Boolean
context Boolean def: "and"(o : Boolean) : Boolean
context Boolean def: "or"(o : Boolean) : Boolean
context Boolean def: "implies"(o : Boolean) : Boolean
context Boolean def: "xor"(o : Boolean) : Boolean
context Ecore!EObject def: eResource() : OclAny
context OclAny def: getURI() : String
`;

/** The operations that ATOL and ATLc add. */
export const ATOL_SIGNATURES = `
context TP!E def: asOne(default : OclAny) : TP!E
context Collection(TP!E) def: first() : TP!E
context Collection(TP!E) def: last() : TP!E
context TP!E def: first() : TP!E
context OclAny def: notEmpty() : Boolean
context Collection(TP!E) def: __immutable() : Collection(TP!E)
context Sequence(TP!E) def: __immutable() : Sequence(TP!E)
context OrderedSet(TP!E) def: __immutable() : OrderedSet(TP!E)
context Set(TP!E) def: __immutable() : Set(TP!E)
context Bag(TP!E) def: __immutable() : Bag(TP!E)
context TP!E def: concat(o : OclAny) : TP!E
context Collection(TP!L) def: zip(o : Collection(TP!R)) : Collection(TupleType(left:TP!L, right:TP!R))
context Integer def: toConstant() : Integer
context Real def: toConstant() : Real
context TP!E def: toConstant() : TP!E
context TP!E def: var() : TP!E
context TP!E def: var(options : OclAny) : TP!E
context TP!E def: stay() : Boolean
context TP!E def: stay(strength : String) : Boolean
context TP!E def: stay(strength : String, weight : Integer) : Boolean
context Collection(Integer) def: "-"() : Collection(Integer)
context Collection(Integer) def: "-"(o : Integer) : Collection(Integer)
context Collection(Integer) def: "-"(o : Collection(Integer)) : Collection(Integer)
context Collection(Integer) def: "+"(o : Integer) : Collection(Integer)
context Collection(Integer) def: "+"(o : Collection(Integer)) : Collection(Integer)
context Collection(Integer) def: "*"(o : Integer) : Collection(Integer)
context Collection(Integer) def: "*"(o : Collection(Integer)) : Collection(Integer)
context Collection(Integer) def: ">="(o : Integer) : Collection(Boolean)
context Collection(Integer) def: ">="(o : Collection(Integer)) : Collection(Boolean)
context Collection(Integer) def: ">"(o : Integer) : Collection(Boolean)
context Collection(Integer) def: ">"(o : Collection(Integer)) : Collection(Boolean)
context Collection(Integer) def: "<="(o : Integer) : Collection(Boolean)
context Collection(Integer) def: "<="(o : Collection(Integer)) : Collection(Boolean)
context Collection(Integer) def: "<"(o : Integer) : Collection(Boolean)
context Collection(Integer) def: "<"(o : Collection(Integer)) : Collection(Boolean)
context Collection(Integer) def: "*"(o : Real) : Collection(Real)
context Collection(Integer) def: "*"(o : Collection(Real)) : Collection(Real)
context Collection(Real) def: "-"() : Collection(Real)
context Collection(Real) def: "-"(o : Collection(Real)) : Collection(Real)
context Collection(Real) def: "-"(o : Real) : Collection(Real)
context Collection(Real) def: "+"(o : Real) : Collection(Real)
context Collection(Real) def: "+"(o : Collection(Real)) : Collection(Real)
context Collection(Real) def: "*"(o : Real) : Collection(Real)
context Collection(Real) def: "*"(o : Collection(Real)) : Collection(Real)
context Collection(Real) def: ">="(o : Real) : Collection(Boolean)
context Collection(Real) def: ">="(o : Collection(Real)) : Collection(Boolean)
context Collection(Real) def: ">"(o : Real) : Collection(Boolean)
context Collection(Real) def: ">"(o : Collection(Real)) : Collection(Boolean)
context Collection(Real) def: "<="(o : Real) : Collection(Boolean)
context Collection(Real) def: "<="(o : Collection(Real)) : Collection(Boolean)
context Collection(Real) def: "<"(o : Real) : Collection(Boolean)
context Collection(Real) def: "<"(o : Collection(Real)) : Collection(Boolean)
context Collection(Real) def: atan2(o : Collection(Real)) : Collection(Real)
context Collection(Real) def: atan2(o : Real) : Collection(Real)
context Collection(Real) def: "-"(o : Integer) : Collection(Real)
context Collection(Real) def: "-"(o : Collection(Integer)) : Collection(Real)
context Collection(Real) def: "+"(o : Integer) : Collection(Real)
context Collection(Real) def: "+"(o : Collection(Integer)) : Collection(Real)
context Collection(Real) def: "/"(o : Collection(Integer)) : Collection(Real)
context Collection(Real) def: "/"(o : Integer) : Collection(Real)
context Collection(String) def: join(sep : String) : String
`;

/**
 * The operations of the constraints of ATLc that its compiler and its solvers know. They are only searched when no other
 * operation matches. A parameter named `others` stands for any number of arguments. The operators that start with a dot
 * apply to the elements of two collections one by one.
 */
export const ATLC_SIGNATURES = `
context Integer def: sqr() : Integer
context Integer def: neg() : Integer
context Integer def: dist(o : Integer) : Integer
context Real def: sqr() : Real
context Real def: neg() : Real
context Real def: dist(o : Real) : Real
context Integer def: "mod"(o : Integer) : Integer
context Real def: "mod"(o : Real) : Real
context Real def: pow(o : Real) : Real
context Real def: "^"(o : Real) : Real
context Boolean def: imp(o : Boolean) : Boolean
context Boolean def: reify() : Integer
context Collection(Boolean) def: reify() : Collection(Integer)
context OclAny def: stay(strength : OclAny) : Boolean
context OclAny def: stay(strength : OclAny, weight : Real) : Boolean
context OclAny def: suggest(value : OclAny) : Boolean
context OclAny def: asExp() : TP!Unknown
context OclAny def: asExpression() : TP!Unknown
context OclAny def: toExp() : TP!Unknown
context OclAny def: toExpression() : TP!Unknown
context Collection(TP!E) def: product() : TP!E
context Integer def: sum() : Integer
context Integer def: product() : Integer
context Real def: sum() : Real
context Real def: product() : Real
context Collection(OclAny) def: allDifferent(others : OclAny) : Boolean
context Real def: allDifferent(others : OclAny) : Boolean
context Collection(OclAny) def: allDifferentExcept0(others : OclAny) : Boolean
context Real def: allDifferentExcept0(others : OclAny) : Boolean
context Collection(Integer) def: binPacking(others : OclAny) : Boolean
context Real def: elementOf(others : Real) : Boolean
context Real def: includes(others : Real) : Boolean
context Collection(Integer) def: sqr() : Collection(Integer)
context Collection(Real) def: sqr() : Collection(Real)
context Collection(Integer) def: neg() : Collection(Integer)
context Collection(Real) def: neg() : Collection(Real)
context Collection(Integer) def: abs() : Collection(Integer)
context Collection(Real) def: abs() : Collection(Real)
context Integer def: "+"(o : Collection(Integer)) : Collection(Integer)
context Integer def: "-"(o : Collection(Integer)) : Collection(Integer)
context Integer def: "*"(o : Collection(Integer)) : Collection(Integer)
context Integer def: "div"(o : Collection(Integer)) : Collection(Integer)
context Integer def: "mod"(o : Collection(Integer)) : Collection(Integer)
context Real def: "+"(o : Collection(Real)) : Collection(Real)
context Real def: "-"(o : Collection(Real)) : Collection(Real)
context Real def: "*"(o : Collection(Real)) : Collection(Real)
context Real def: "/"(o : Collection(Real)) : Collection(Real)
context Real def: "<"(o : Collection(Real)) : Collection(Boolean)
context Real def: "<="(o : Collection(Real)) : Collection(Boolean)
context Real def: ">"(o : Collection(Real)) : Collection(Boolean)
context Real def: ">="(o : Collection(Real)) : Collection(Boolean)
context Collection(Boolean) def: "and"(o : OclAny) : Boolean
context Boolean def: "and"(o : Collection(Boolean)) : Boolean
context Collection(Boolean) def: "or"(o : OclAny) : Boolean
context Boolean def: "or"(o : Collection(Boolean)) : Boolean
context Collection(Boolean) def: "xor"(o : OclAny) : Boolean
context Boolean def: "xor"(o : Collection(Boolean)) : Boolean
context Collection(Boolean) def: "implies"(o : OclAny) : Boolean
context Boolean def: "implies"(o : Collection(Boolean)) : Boolean
context Collection(Boolean) def: "not"() : Boolean
context Collection(Integer) def: min() : Integer
context Collection(Real) def: min() : Real
context Collection(Integer) def: max() : Integer
context Collection(Real) def: max() : Real
context Collection(Integer) def: min(o : Integer) : Collection(Integer)
context Collection(Real) def: min(o : Real) : Collection(Real)
context Collection(Integer) def: min(o : Collection(Integer)) : Collection(Integer)
context Collection(Real) def: min(o : Collection(Real)) : Collection(Real)
context Collection(Integer) def: max(o : Integer) : Collection(Integer)
context Collection(Real) def: max(o : Real) : Collection(Real)
context Collection(Integer) def: max(o : Collection(Integer)) : Collection(Integer)
context Collection(Real) def: max(o : Collection(Real)) : Collection(Real)
context Collection(Integer) def: dist(o : Integer) : Collection(Integer)
context Collection(Real) def: dist(o : Real) : Collection(Real)
context Collection(Integer) def: dist(o : Collection(Integer)) : Collection(Integer)
context Collection(Real) def: dist(o : Collection(Real)) : Collection(Real)
context Collection(Integer) def: "mod"(o : Integer) : Collection(Integer)
context Collection(Real) def: "mod"(o : Real) : Collection(Real)
context Collection(Integer) def: "mod"(o : Collection(Integer)) : Collection(Integer)
context Collection(Real) def: "mod"(o : Collection(Real)) : Collection(Real)
context Collection(Integer) def: pow(o : Integer) : Collection(Integer)
context Collection(Real) def: pow(o : Real) : Collection(Real)
context Collection(Integer) def: pow(o : Collection(Integer)) : Collection(Integer)
context Collection(Real) def: pow(o : Collection(Real)) : Collection(Real)
context Integer def: ".+"(o : Integer) : Integer
context Collection(Integer) def: ".+"(o : Integer) : Collection(Integer)
context Integer def: ".+"(o : Collection(Integer)) : Collection(Integer)
context Collection(Integer) def: ".+"(o : Collection(Integer)) : Collection(Integer)
context Real def: ".+"(o : Real) : Real
context Collection(Real) def: ".+"(o : Real) : Collection(Real)
context Real def: ".+"(o : Collection(Real)) : Collection(Real)
context Collection(Real) def: ".+"(o : Collection(Real)) : Collection(Real)
context Integer def: ".-"(o : Integer) : Integer
context Collection(Integer) def: ".-"(o : Integer) : Collection(Integer)
context Integer def: ".-"(o : Collection(Integer)) : Collection(Integer)
context Collection(Integer) def: ".-"(o : Collection(Integer)) : Collection(Integer)
context Real def: ".-"(o : Real) : Real
context Collection(Real) def: ".-"(o : Real) : Collection(Real)
context Real def: ".-"(o : Collection(Real)) : Collection(Real)
context Collection(Real) def: ".-"(o : Collection(Real)) : Collection(Real)
context Integer def: ".*"(o : Integer) : Integer
context Collection(Integer) def: ".*"(o : Integer) : Collection(Integer)
context Integer def: ".*"(o : Collection(Integer)) : Collection(Integer)
context Collection(Integer) def: ".*"(o : Collection(Integer)) : Collection(Integer)
context Real def: ".*"(o : Real) : Real
context Collection(Real) def: ".*"(o : Real) : Collection(Real)
context Real def: ".*"(o : Collection(Real)) : Collection(Real)
context Collection(Real) def: ".*"(o : Collection(Real)) : Collection(Real)
context Integer def: "./"(o : Integer) : Real
context Collection(Integer) def: "./"(o : Integer) : Collection(Real)
context Integer def: "./"(o : Collection(Integer)) : Collection(Real)
context Collection(Integer) def: "./"(o : Collection(Integer)) : Collection(Real)
context Real def: "./"(o : Real) : Real
context Collection(Real) def: "./"(o : Real) : Collection(Real)
context Real def: "./"(o : Collection(Real)) : Collection(Real)
context Collection(Real) def: "./"(o : Collection(Real)) : Collection(Real)
context Real def: ".<"(o : Real) : Boolean
context Collection(Real) def: ".<"(o : Real) : Boolean
context Real def: ".<"(o : Collection(Real)) : Boolean
context Collection(Real) def: ".<"(o : Collection(Real)) : Boolean
context Real def: ".<="(o : Real) : Boolean
context Collection(Real) def: ".<="(o : Real) : Boolean
context Real def: ".<="(o : Collection(Real)) : Boolean
context Collection(Real) def: ".<="(o : Collection(Real)) : Boolean
context Real def: ".>"(o : Real) : Boolean
context Collection(Real) def: ".>"(o : Real) : Boolean
context Real def: ".>"(o : Collection(Real)) : Boolean
context Collection(Real) def: ".>"(o : Collection(Real)) : Boolean
context Real def: ".>="(o : Real) : Boolean
context Collection(Real) def: ".>="(o : Real) : Boolean
context Real def: ".>="(o : Collection(Real)) : Boolean
context Collection(Real) def: ".>="(o : Collection(Real)) : Boolean
context OclAny def: ".="(o : OclAny) : Boolean
context OclAny def: ".!="(o : OclAny) : Boolean
context OclAny def: ".<>"(o : OclAny) : Boolean
context OclAny def: "!="(o : OclAny) : Boolean
`;
