grammar Atl

// What the references can target
type Variable = Iterator | VariableDeclaration | RuleVariableDeclaration | Parameter | InPatternElement | OutPatternElement;
type Callable = Operation | CalledRule | LazyMatchedRule;
type AnyMatchedRule = MatchedRule | LazyMatchedRule;

entry Unit:
    (Module | Library | Query);

Module:
    'module' name=ID ';'
    'create' outModels+=OclModel (',' outModels+=OclModel)* (isRefining?='refining'|'from')  inModels+=OclModel (',' inModels+=OclModel)* ';'
    (libraries+=LibraryRef)*
    (elements+=ModuleElement)*;

Query:
    'query' name=ID '=' body=OclExpression ';'
    (libraries+=LibraryRef)*
    (helpers+=Helper)*;

Library:
    'library' name=ID ';'
    (libraries+=LibraryRef)*
    (helpers+=Helper)*;

LibraryRef:
    'uses' unit=[Library:ID] ';';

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


Rule:
    CalledRule | MatchedRule | LazyMatchedRule;

CalledRule:
    isEntrypoint?='entrypoint'? isEndpoint?='endpoint'? 'rule' name=ID '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')' '{'
        RuleVariables?
        outPattern=OutPattern?
        actionBlock=ActionBlock?
    '}';

fragment RuleDefinition:
     isAbstract?='abstract'? isRefining?='refining'? 'rule' name=ID ('extends' superRule=[AnyMatchedRule:ID])?;

fragment RuleVariables:
    'using' '{' (variables+=RuleVariableDeclaration)* '}';

MatchedRule:
    isNoDefault?='nodefault'? RuleDefinition '{'
        inPattern=InPattern
        RuleVariables?
        outPattern=OutPattern?
        actionBlock=ActionBlock?
    '}'
    ;


LazyMatchedRule:
    isUnique?='unique'? 'lazy' RuleDefinition '{'
        inPattern=InPattern
        RuleVariables?
        outPattern=OutPattern?
        actionBlock=ActionBlock?
    '}'
    ;
    
RuleVariableDeclaration:
    varName=ID ':' type=OclType '=' initExpression=OclExpression';';

InPattern:
    'from' elements+=InPatternElement (',' elements+=InPatternElement)* ('(' filter=OclExpression ')')?;

InPatternElement:
    varName=ID ':' type=OclType ('in' models+=[OclModel:ID] (',' models+=[OclModel:ID])*)?;

OutPattern:
    // ATL accepts an empty 'to'
    'to' dropPattern=DropPattern? (elements+=OutPatternElement (',' elements+=OutPatternElement)*)?;

DropPattern:
    {infer DropPattern} 'drop';

OutPatternElement:
    SimpleOutPatternElement | ForEachOutPatternElement;

SimpleOutPatternElement:
    varName=ID ':' type=OclType
    ('in' model=[OclModel:ID])?
    ('mapsTo' sourceElement=[InPatternElement:ID])?
    ('->' '(' (reverseBindings+=OclExpression (',' reverseBindings+=OclExpression)*)? ')')?
    Bindings?;

ForEachOutPatternElement:
    varName=ID ':' 'distinct' type=OclType 'foreach' '(' iterator=Iterator 'in' collection=OclExpression ')'
    ('mapsTo' sourceElement=[InPatternElement:ID])?
    Bindings?;

fragment Bindings:
    '(' (bindings+=Binding (',' bindings+=Binding)*)? ')';

Binding:
    propertyName=IdentifierOrKeyword (isAssignment?='<:=' | '<-') value=OclExpression;


ActionBlock:
    {infer ActionBlock} 'do' '{' (statements+=Statement)* '}';

Statement:
    IfStat | ForStat | ExpressionOrBindingStat;

// 'if' '(' also starts an expression between parentheses: 'if (a) then b else c endif;'
IfStat:
    'if' '(' condition=OclExpression ')'
        (thenStatements+=Statement | '{' (thenStatements+=Statement)* '}')
    ('else'
        (elseStatements+=Statement | '{' (elseStatements+=Statement)* '}')
    )?;

ForStat:
    'for' '(' iterator=Iterator 'in' collection=OclExpression ')' '{' (statements+=Statement)* '}';

// The common prefix is parsed once, which keeps a usable tree for incomplete statements
ExpressionOrBindingStat infers Statement:
    OclExpression (
        {infer BindingStat.source=current} (isAssignment?='<:=' | '<-') value=OclExpression |
        {infer ExpressionStat.expression=current}
    ) ';';


OclExpression: LogicExpression | LetExp;

// 'and', 'or', 'xor' and 'implies' share one priority level in ATL, unlike in OCL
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
        ({infer OperationCallExp.source=current} '.' operation=[Callable:IdentifierOrKeyword] '(' (arguments+=OclExpression (',' arguments+=OclExpression)*)? ')') |
        ({infer NavigationOrAttributeCallExp.source=current} '.' feature=[Attribute:IdentifierOrKeyword]) |
        ({infer IteratorExp.source=current} '->' name=ID '(' iterators+=Iterator (',' iterators+=Iterator)* '|' body=OclExpression ')') |
        ({infer IterateExp.source=current} '->' 'iterate' '(' iterators+=Iterator (',' iterators+=Iterator)* ';' result=VariableDeclaration '|' body=OclExpression ')') |
        ({infer CollectionOperationCallExp.source=current} '->' operation=[Callable:ID] '(' (arguments+=OclExpression (',' arguments+=OclExpression)*)? ')')
    )*;

Iterator:
    varName=ID;

PrimaryOclExp infers OclExpression:
    VariableExp | OclUndefinedExp | PrimitiveExp | IfExp | SuperExp | EnumLiteralExp | CollectionExp | MapExp | TupleExp | OclType | '(' OclExpression ')';

VariableExp:
    referredVariable=[Variable:ID];

OclUndefinedExp:
    {infer OclUndefinedExp} 'OclUndefined';

PrimitiveExp:
    NumericExp | BooleanExp | StringExp;

NumericExp:
    IntegerExp | RealExp;

IntegerExp:
    integerSymbol=INT;

RealExp:
    realSymbol=REAL;

BooleanExp:
    {infer BooleanExp} (booleanSymbol?='true' | 'false');

StringExp:
    stringSymbol=STRING;

IfExp:
    'if' condition=OclExpression 'then' thenExpression=OclExpression 'else' elseExpression=OclExpression 'endif';

SuperExp:
    {infer SuperExp} 'super';

EnumLiteralExp:
    '#' name=ID;

LetExp:
    'let' variableDeclaration=VariableDeclaration 'in' in_=OclExpression;

VariableDeclaration:
    varName=ID ':' type=OclType '=' initExpression=OclExpression;

CollectionExp:
    SequenceExp | SetExp | OrderedSetExp | BagExp;

SequenceExp:
    {infer SequenceExp} 'Sequence' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

SetExp:
    {infer SetExp} 'Set' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

OrderedSetExp:
    {infer OrderedSetExp} 'OrderedSet' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

BagExp:
    {infer BagExp} 'Bag' '{' (elements+=OclExpression (',' elements+=OclExpression)*)? '}';

MapExp:
    {infer MapExp} 'Map' '{' (elements+=MapElement (',' elements+=MapElement)*)? '}';

MapElement:
    '(' key=OclExpression ',' value=OclExpression ')';

TupleExp:
    {infer TupleExp} 'Tuple' '{' (elements+=TuplePart (',' elements+=TuplePart)*)? '}';

TuplePart:
    varName=IdentifierOrKeyword (':' type=OclType)? '=' initExpression=OclExpression;

OclModel:
    name=ID ':' metamodel=Metamodel;

Metamodel:
    name=ID;

OclModelElement:
    metamodel=[Metamodel:ID] '!' name=ID;

OclType:
    OclModelElement | OclAnyType | TupleType | MapType | Primitive | CollectionType | DefaultOclType;
    
DefaultOclType: name='OclType';

OclAnyType: name='OclAny';

TupleType:
    name='TupleType' '(' (attributes+=TupleTypeAttribute (',' attributes+=TupleTypeAttribute)*)? ')';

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

// After '.', and as the name of a binding or of a tuple part, ATL accepts its reserved words
IdentifierOrKeyword returns string:
    ID |
    'abstract' | 'and' | 'Bag' | 'Boolean' | 'Collection' | 'context' | 'create' | 'def' |
    'distinct' | 'div' | 'do' | 'drop' | 'else' | 'endif' | 'endpoint' | 'entrypoint' |
    'extends' | 'false' | 'for' | 'foreach' | 'from' | 'helper' | 'if' | 'implies' |
    'in' | 'Integer' | 'iterate' | 'lazy' | 'let' | 'library' | 'Map' | 'mapsTo' |
    'mod' | 'module' | 'nodefault' | 'not' | 'OclAny' | 'OclType' | 'OclUndefined' | 'or' |
    'OrderedSet' | 'query' | 'Real' | 'refining' | 'rule' | 'Sequence' | 'Set' | 'String' |
    'super' | 'then' | 'to' | 'true' | 'Tuple' | 'TupleType' | 'unique' | 'uses' |
    'using' | 'xor';

hidden terminal WS: /\s+/;
// Same letters as the ATL lexer, which stops at U+00FF
terminal ID: /[_a-zA-ZÀ-ÖØ-öø-ÿ][\wÀ-ÖØ-öø-ÿ]*|"(\\.|[^"\\])*"/;
terminal REAL returns number: /[0-9]+\.[0-9]+/;
terminal INT returns number: /[0-9]+/;
terminal STRING: /'(\\.|[^'\\])*'/;

hidden terminal SL_COMMENT: /--[^\n\r]*/;
