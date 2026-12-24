import { CstUtils, DocumentState, type LangiumDocument, MultiMap } from 'langium';
import { DefaultCompletionProvider } from 'langium/lsp';
import { type CompletionItem, CompletionItemKind, CompletionList, type CompletionParams } from 'vscode-languageserver-protocol';
import type { Metamodels } from '../metamodel/metamodels.js';
import { asCollection, type CallTarget } from '../typing/typing.js';
import type { Typings } from '../typing/typings.js';
import type { AtlServices } from './atl-module.js';
import { propertyToString, targetToString } from './atl-hover-provider.js';
import * as ast from './generated/ast.js';

/** The beginning of the name of a class, after the one of its metamodel. */
const CLASS_NAME = /(?:"([^"\n]*)"|([\p{L}_][\p{L}\w]*))\s*!\s*"?([\p{L}\w:]*)$/u;
/** The beginning of the name of a member. A number has no dot at its end. */
const MEMBER_NAME = /(?<!\d)(\.|->)\s*([\p{L}_][\p{L}\w]*)?$/u;
const ITERATORS = ['any', 'collect', 'exists', 'forAll', 'isUnique', 'iterate', 'one', 'reject', 'select', 'sortedBy'];

export class AtlCompletionProvider extends DefaultCompletionProvider {

    protected readonly metamodels: Metamodels;
    protected readonly typings: Typings;

    readonly completionOptions = { triggerCharacters: ['!', '.', '>'] };

    constructor(private readonly services: AtlServices) {
        super(services);
        this.metamodels = services.shared.metamodel.Metamodels;
        this.typings = services.typing.Typings;
    }

    override async getCompletion(document: LangiumDocument, params: CompletionParams): Promise<CompletionList | undefined> {
        const { position } = params;
        const line = document.textDocument.getText({ start: { line: position.line, character: 0 }, end: position });
        if (/^([^'"]|'[^']*'|"[^"]*")*--/.test(line)) {
            return undefined;
        }
        return this.completeClass(document, line)
            ?? await this.completeMember(document, document.textDocument.offsetAt(position))
            ?? (line.endsWith('>') ? undefined : await super.getCompletion(document, params));
    }

    /** While the class is missing, `MM!` cannot be parsed inside an expression: this only relies on the text. */
    protected completeClass(document: LangiumDocument, line: string): CompletionList | undefined {
        const [, quoted, name] = CLASS_NAME.exec(line) ?? [];
        const metamodel = this.metamodels.get(document.parseResult.value, quoted ?? name);
        return metamodel && CompletionList.create(metamodel.classifiers.map(c => ({
            label: c.name,
            kind: c.kind === 'enum' ? CompletionItemKind.Enum : CompletionItemKind.Class,
            detail: `${c.abstract ? 'abstract ' : ''}${c.kind} of ${c.owner.name}`
        })));
    }

    /** After a dot, a unit cannot be parsed either: a copy that has a name there gives the type of what precedes it. */
    protected async completeMember(document: LangiumDocument, offset: number): Promise<CompletionList | undefined> {
        const text = document.textDocument.getText();
        const [match, operator, name] = MEMBER_NAME.exec(text.slice(Math.max(0, offset - 200), offset)) ?? [];
        if (match === undefined) {
            return undefined;
        }
        const isArrow = operator === '->';
        const placeholder = (name ? '' : 'x') + (isArrow ? '()' : '');
        const copy = this.services.shared.workspace.LangiumDocumentFactory
            .fromString(text.slice(0, offset) + placeholder + text.slice(offset).replace(/^[\p{L}\w]+/u, ''), document.uri);
        await this.metamodels.prepare(copy);
        // Its references are only resolved when they are used
        copy.precomputedScopes = new MultiMap();
        copy.state = DocumentState.ComputedScopes;
        const leaf = CstUtils.findLeafNodeAtOffset(copy.parseResult.value.$cstNode!, offset - (name ? 1 : 0));
        const call = leaf?.astNode;
        if (!ast.isNavigationOrAttributeCallExp(call) && !ast.isOperationCallExp(call) && !ast.isCollectionOperationCallExp(call)) {
            return undefined;
        }

        const typing = this.typings.get(call);
        const type = typing.inferredType(call.source);
        const items = new Map<string, CompletionItem>();
        const add = (label: string, kind: CompletionItemKind, detail?: string) => {
            if (!items.has(label) && /^[\p{L}_]/u.test(label) && !OPERATORS.includes(label)) {
                items.set(label, { label, kind, detail });
            }
        };
        const addOperations = (operations: CallTarget[]) =>
            operations.forEach(o => add(o.name, ast.isRule(o) ? CompletionItemKind.Function : CompletionItemKind.Method, targetToString(o, typing)));
        if (isArrow) {
            ITERATORS.forEach(i => add(i, CompletionItemKind.Method));
            addOperations(typing.members(asCollection(type)).operations);
        } else {
            const { properties, operations } = typing.members(type);
            // The properties of the elements are collected
            const collected = type.kind === 'collection' ? typing.members(type.element).properties : [];
            [...properties, ...collected].forEach(p => add(p.name, CompletionItemKind.Property, propertyToString(p, typing)));
            addOperations(operations);
        }
        return CompletionList.create([...items.values()]);
    }
}

const OPERATORS = ['and', 'or', 'xor', 'implies', 'not'];
