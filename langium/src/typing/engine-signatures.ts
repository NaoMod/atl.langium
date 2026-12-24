/**
 * The other operations of the engines of ATL, EMFVM and EMFTVM. They are not in the libraries of fr.eseo.atl.typing.
 * The values of the types that ATL does not have, such as dates, are not known: this is TP!Unknown.
 */
export const ENGINE_SIGNATURES = `
context OclAny def: println() : OclAny
context OclAny def: isInModel(name : String) : Boolean
context OclAny def: remap(target : OclAny) : TP!Unknown
context OclAny def: resolve() : TP!Unknown
context OclAny def: resolve(ruleName : String) : TP!Unknown
context TP!E def: refUnsetValue(name : String) : TP!E
context OclType def: conformsTo(o : OclType) : Boolean
context OclType def: getName() : String
context OclType def: refNewInstance(arguments : Sequence(OclAny)) : TP!Unknown
context OclType def: refInvokeStaticOperation(name : String, arguments : Sequence(OclAny)) : TP!Unknown
context Integer def: toHexString() : String
context Integer def: toBinaryString() : String
context Real def: atan() : Real
context Real def: toDegrees() : Real
context Real def: toRadians() : Real
context String def: at(i : Integer) : String
context String def: characters() : Sequence(String)
context String def: substring(lower : Integer) : String
context String def: toBoolean() : Boolean
context String def: toDate(format : String) : TP!Unknown
context String def: toDate(format : String, locale : String) : TP!Unknown
context String def: writeTo(file : String) : Boolean
context String def: writeToWithCharset(file : String, charset : String) : Boolean
context Collection(TP!E) def: asMap() : Map(TP!Unknown, TP!Unknown)
context Sequence(TP!E) def: "-"(o : Collection(TP!E)) : Sequence(TP!E)
context OrderedSet(TP!E) def: "-"(o : Collection(TP!E)) : OrderedSet(TP!E)
context Bag(TP!E) def: "-"(o : Collection(TP!E)) : Bag(TP!E)
context Sequence(TP!E) def: includingAll(o : Collection(TP!E)) : Sequence(TP!E)
context OrderedSet(TP!E) def: includingAll(o : Collection(TP!E)) : OrderedSet(TP!E)
context Set(TP!E) def: includingAll(o : Collection(TP!E)) : Set(TP!E)
context Bag(TP!E) def: includingAll(o : Collection(TP!E)) : Bag(TP!E)
context Sequence(TP!E) def: excludingAll(o : Collection(TP!E)) : Sequence(TP!E)
context OrderedSet(TP!E) def: excludingAll(o : Collection(TP!E)) : OrderedSet(TP!E)
context Set(TP!E) def: excludingAll(o : Collection(TP!E)) : Set(TP!E)
context Bag(TP!E) def: excludingAll(o : Collection(TP!E)) : Bag(TP!E)
context OrderedSet(TP!E) def: subSequence(lower : Integer, upper : Integer) : OrderedSet(TP!E)
context Sequence(TP!E) def: lastIndexOf(o : TP!E) : Integer
context OrderedSet(TP!E) def: lastIndexOf(o : TP!E) : Integer
context OrderedSet(TP!E) def: intersection(o : Collection(TP!E)) : OrderedSet(TP!E)
context Bag(TP!E) def: intersection(o : Collection(TP!E)) : Bag(TP!E)
`;
