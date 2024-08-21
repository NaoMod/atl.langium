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
    'helper' definition=OclFeatureDefinition ';';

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
     isAbstract?='abstract'? isRefining?='refining'? 'rule' name=ID ('extends' superRule=[Rule:ID])?;

MatchedRule:
    isNoDefault?='nodefault'? RuleDefinition '{'
        inPattern=InPattern
        ('using' '{' (variables+=RuleVariableDeclaration)* '}')?
        outPattern=OutPattern
    '}'
    ;


LazyMatchedRule:
    isUnique?='unique'? 'lazy' RuleDefinition '{'
        inPattern=InPattern
        ('using' '{' (variables+=RuleVariableDeclaration)* '}')?
        outPattern=OutPattern
    '}'
    ;
    
RuleVariableDeclaration:
    varName=ID ':' type=OclType '=' initExpression=OclExpression';';

InPattern:
    'from' elements+=InPatternElement (',' elements+=InPatternElement)* ('(' filter=OclExpression ')')?;

InPatternElement:
    varName=ID ':' type=OclType; //TODO 'in' ...

OutPattern:
    'to' elements+=OutPatternElement (',' elements+=OutPatternElement)*;

OutPatternElement:
    varName=ID ':' type=OclType
    ('mapsTo' sourceElement=ID)? // fixme cross reference not working
    ('('
        (bindings+=Binding (',' bindings+=Binding)*)?
    ')')?;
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
    CallExp | ({infer OperatorCallExp} operationName=('not' | '-') source=CallExp);

CallExp infers OclExpression:
    PrimaryOclExp (
        ({infer OperationCallExp.source=current} '.' operationName=ID '(' (arguments+=OclExpression (',' arguments+=OclExpression)*)? ')') |
        ({infer NavigationOrAttributeCallExp.source=current} '.' name=ID) |
        ({infer IteratorExp.source=current} '->' name=ID '(' iterators+=Iterator (',' iterators+=Iterator)* '|' body=OclExpression ')') |
        ({infer IterateExp.source=current} '->' 'iterate' '(' iterators+=Iterator (',' iterators+=Iterator)* ';' result=VariableDeclaration '|' body=OclExpression ')') |
        ({infer CollectionOperationCallExp.source=current} '->' operationName=ID '(' (arguments+=OclExpression (',' arguments+=OclExpression)*)? ')')
    )*;

Iterator:
    varName=ID;

PrimaryOclExp infers OclExpression:
    VariableExp | OclUndefinedExp | PrimitiveExp | IfExp | SuperExp | EnumLiteralExp | CollectionExp | MapExp | TupleExp | OclType | '(' OclExpression ')';

VariableExp:
    referedVariable=ID; //TODO cross reference

OclUndefinedExp returns string: 'OclUndefined';

PrimitiveExp:
    NumericExp | BooleanExp | StringExp;

NumericExp:
    IntegerExp | RealExp;

IntegerExp:
    integerSymbol=INT;

RealExp:
    realSymbol=REAL;

BooleanExp:
    (booleanSymbol?='true')|'false';

StringExp:
    stringSymbol=STRING;

IfExp:
    'if' condition=OclExpression 'then' thenExpression=OclExpression 'else' elseExpression=OclExpression 'endif';

SuperExp returns string: 'super';

EnumLiteralExp returns string: '#' ID;

LetExp:
    'let' variableDeclaration=VariableDeclaration 'in' in_=OclExpression;

VariableDeclaration:
    varName=ID ':' type=OclType '=' initExpression=OclExpression;

CollectionExp:
    SequenceExp | SetExp | OrderedSetExp | BagExp;

SequenceExp:
    'Sequence' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

SetExp:
    'Set' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

OrderedSetExp:
    'OrderedSet' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

BagExp:
    'Bag' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

MapExp:
    'Map' '{' (elements+=MapElement (',' elements+=MapElement)*)? '}';

MapElement:
    '(' key=OclExpression ',' value=OclExpression ')';

TupleExp:
    'Tuple' '{' (elements+=TuplePart (',' elements+=TuplePart)*)? '}';

TuplePart:
    name=ID (':' type=OclType)? '=' initExpression=OclExpression;

OclModel:
    name_=ID ':' name=ID;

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
terminal ID: /[_a-zA-Z][\w_]*|"(\\.|[^"\\])*"/;
terminal REAL returns number: /[0-9]*\.[0-9]+/;
terminal INT returns number: /[0-9]+/;
terminal STRING: /'(\\.|[^'\\])*'/;

hidden terminal SL_COMMENT: /--[^\n\r]*/;
