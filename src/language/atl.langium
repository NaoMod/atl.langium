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


OclExpression: LogicExpression | LetExp;

LogicExpression infers OclExpression:
    CompExpression ({infer OperatorCallExp.source=current} operationName=('and' | 'or' | 'xor' | 'implies') arguments+=CompExpression)*;

CompExpression infers OclExpression:
    AddExp ({infer OperatorCallExp.source=current} operationName=('=' | '>' | '<' | '>=' | '<=' | '<>') arguments+=AddExp)*;

AddExp infers OclExpression:
    MultExp ({infer OperatorCallExp.source=current} operationName=('+' | '-') arguments+=MultExp)*;

MultExp infers OclExpression:
    NotExp ({infer OperatorCallExp.source=current} operationName=('*' | '/' | 'div' | 'mod') arguments+=NotExp)*;

NotExp infers OclExpression:
    CallExp | ({infer OperatorCallExp.source=current} operationName=('not' | '-'));

CallExp infers OclExpression:
    PrimaryOclExp (('.' (OperationCallExp | NavigationOrAttributeCallExp)) | ('->' (IteratorExp | IterateExp | CollectionOperationCallExp)))*;

OperationCallExp infers OclExpression:
    operationName=ID '(' (arguments+=OclExpression (',' arguments+=OclExpression)*)? ')';

NavigationOrAttributeCallExp infers OclExpression:
    name=ID;

IteratorExp infers OclExpression:
    name=ID '(' iterators+=Iterator (',' iterators+=Iterator)* '|' body=OclExpression ')';

IterateExp infers OclExpression:
    'iterate' '(' iterators+=Iterator (',' iterators+=Iterator)* ';' result=VariableDeclaration '|' body=OclExpression ')';

Iterator:
    varName=ID;

PrimaryOclExp infers OclExpression:
    VariableExp | OclUndefinedExp | PrimitiveExp | IfExp | SuperExp | EnumLiteralExp | CollectionExp | MapExp | TupleExp | OclType | '(' OclExpression ')';

VariableExp infers OclExpression:
    referedVariable=ID; //TODO cross reference

OclUndefinedExp returns string: 'OclUndefined';

PrimitiveExp infers OclExpression:
    NumericExp | BooleanExp | StringExp;

NumericExp infers OclExpression:
    IntegerExp | RealExp;

IntegerExp infers OclExpression:
    integerSymbol=INT;

RealExp infers OclExpression:
    realSymbol=REAL;

BooleanExp infers OclExpression:
    (booleanSymbol?='true')|'false';

StringExp infers OclExpression:
    stringSymbol=STRING;

IfExp infers OclExpression:
    'if' condition=OclExpression 'then' thenExpression=OclExpression 'else' elseExpression=OclExpression 'endif';

SuperExp returns string: 'super';

EnumLiteralExp returns string: '#' ID;

LetExp infers OclExpression:
    'let' variableDeclaration=VariableDeclaration 'in' in_=OclExpression;

VariableDeclaration:
    varName=ID ':' type=OclType '=' initExpression=OclExpression;

CollectionExp infers OclExpression:
    SequenceExp | SetExp | OrderedSetExp | BagExp;

SequenceExp infers OclExpression:
    'Sequence' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

SetExp infers OclExpression:
    'Set' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

OrderedSetExp infers OclExpression:
    'OrderedSet' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

BagExp infers OclExpression:
    'Bag' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

MapExp infers OclExpression:
    'Map' '{' (elements+=MapElement (',' elements+=MapElement)*)? '}';

MapElement:
    '(' key=OclExpression ',' value=OclExpression ')';

TupleExp infers OclExpression:
    'Tuple' '{' (elements+=TuplePart (',' elements+=TuplePart)*)? '}';

TuplePart:
    name=ID (':' type=OclType)? '=' initExpression=OclExpression;

OclModel:
    name=ID ':' metamodel=ID;

OclModelElement:
    model=[OclModel:ID] '!' name=ID;

OclType:
    OclModelElement | OclAnyType | TupleType | MapType | Primitive | CollectionType | DefaultOclType;
    
DefaultOclType: name='OclType';

OclAnyType: name='OclAny';

TupleType:
    name='TupleType' '(' attributes+=TupleTypeAttribute (',' attributes+=TupleTypeAttribute)* ')';

TupleTypeAttribute:
    name=ID ':' type=OclType;

MapType:
    'Map' '(' keyType=OclType ',' valueType=OclType ')';

Primitive:
    NumericType | BooleanType | StringType;

NumericType:
    IntegerType | RealType;

IntegerType: name='Integer';
RealType: name='Real';
BooleanType: name='Boolean';
StringType: name='String';

fragment ElementType infers OclType:
    '(' elementType=OclType ')';

CollectionType:
    SequenceType | SetType | OrderedSetType | BagType | GenericCollection;

GenericCollection: name='Collection' ElementType;
SequenceType: name='Sequence' ElementType;
SetType: name='Set' ElementType;
OrderedSetType: name='OrderedSet' ElementType;
BagType: name='Bag' ElementType;

hidden terminal WS: /\s+/;
terminal ID: /[_a-zA-Z][\w_]*/;
terminal INT returns number: /[0-9]+/;
terminal REAL returns number: INT '.' INT;
terminal STRING: /'(\\.|[^'\\])*'/;

hidden terminal SL_COMMENT: /--[^\n\r]*/;
