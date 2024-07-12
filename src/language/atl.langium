grammar Atl

entry Unit:
    (Module | Library);

Module:
    'module' name=ID ';'
    'create' outModels+=OclModel (',' outModels+=OclModel)* (isRefining?='refining'|'from')  inModels+=OclModel (',' inModels+=OclModel)* ';'
    (libraries+=LibraryRef)*
    (elements+=ModuleElement)*;

Library:
    'library' name=ID ';'
    (libraries+=LibraryRef)*
    (helpers+=Helper)*;

LibraryRef:
    'uses' name=ID ';';

ModuleElement:
    Helper | Rule;


Helper:
    'helper' definition=OclFeatureDefinition;

OclFeatureDefinition:
    (context=OclContextDefinition)? 'def' ':' feature=OclFeature;
    
OclContextDefinition:
    'context' type=OclType;

OclFeature:
    Operation | Attribute;

Operation:
    name=ID '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')' ':' returnType=OclType '=' body=OclExpression;

Parameter:
    varName=ID ':' type=OclType;

Attribute:
    name=ID ':' type=OclType '=' initExpression=OclExpression;


// TODO: create a proper class hierarchy for rules
Rule:
    CalledRule | MatchedRule | LazyMatchedRule;

CalledRule:
    'not_supported' name=ID; // TODO

fragment RuleDefinition:
     (isAbstract?='abstract')? (isRefining?='refining') 'rule' name=ID ('extends' superRule=[Rule:ID])?;

MatchedRule:
    (isNoDefault?='nodefault')? RuleDefinition '{'
        inPattern=InPattern
        outPattern=OutPattern
    '}'
    ;


LazyMatchedRule:
    (isUnique?='unique')? 'lazy' RuleDefinition '{'
        inPattern=InPattern
        outPattern=OutPattern
    '}'
    ;
    
InPattern:
    'from' elements+=InPatternElement (',' elements+=InPatternElement)*;
    // TODO: filters

InPatternElement:
    varName=ID ':' type=OclType; //TODO 'in' ...

OutPattern:
    'to' elements+=OutPatternElement (',' elements+=OutPatternElement)*;

OutPatternElement:
    varName=ID ':' type=OclType
    ('mapsTo' sourceElement=[InPatternElement:ID])?
    '('
        (bindings+=Binding (',' bindings+=Binding)*)?
    ')';
    // todo 'in', reverse binding

Binding:
    propertyName=ID (isAssignment?='<:=' | '<-') value=OclExpression;


OclExpression:
    'toto' name=ID;
    // todo


OclModel:
    name=ID ':' metamodel=ID;

OclModelElement:
    model=[OclModel:ID] '!' name=ID;

OclType:
    OclModelElement | OclAnyType | TupleType | MapType | Primitive | CollectionType | 'OclType';

OclAnyType: 'OclAny';

TupleType:
    'TupleType' '(' attributes+=TupleTypeAttribute (',' attributes+=TupleTypeAttribute)* ')';

TupleTypeAttribute:
    name=ID ':' type=OclType;

MapType:
    'Map' '(' keyType=OclType ',' valueType=OclType ')';

Primitive:
    NumericType | BooleanType | StringType;

NumericType:
    IntegerType | RealType;

IntegerType: 'Integer';
RealType: 'Real';
BooleanType: 'Boolean';
StringType: 'String';

fragment ElementType returns OclType:
    '(' OclType ')';

CollectionType:
    SequenceType | SetType | OrderedSetType | BagType | 'Collection' ElementType;

SequenceType: 'Sequence' ElementType;
SetType: 'Set' ElementType;
OrderedSetType: 'OrderedSet' ElementType;
BagType: 'Bag' ElementType;

hidden terminal WS: /\s+/;
terminal ID: /[_a-zA-Z][\w_]*/;
terminal INT returns number: /[0-9]+/;
terminal STRING: /"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/;

hidden terminal SL_COMMENT: /--[^\n\r]*/;
