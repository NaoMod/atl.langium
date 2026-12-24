import type { LangiumDocument } from 'langium';
import { DefaultCompletionProvider } from 'langium/lsp';
import { CompletionItemKind, CompletionList, type CompletionParams } from 'vscode-languageserver-protocol';
import type { Metamodels } from '../metamodel/metamodels.js';
import type { AtlServices } from './atl-module.js';

/** The beginning of the name of a class, after the one of its metamodel. */
const CLASS_NAME = /(?:"([^"\n]*)"|([\p{L}_][\p{L}\w]*))\s*!\s*"?([\p{L}\w:]*)$/u;

export class AtlCompletionProvider extends DefaultCompletionProvider {

    protected readonly metamodels: Metamodels;

    readonly completionOptions = { triggerCharacters: ['!'] };

    constructor(services: AtlServices) {
        super(services);
        this.metamodels = services.shared.metamodel.Metamodels;
    }

    override async getCompletion(document: LangiumDocument, params: CompletionParams): Promise<CompletionList | undefined> {
        return this.completeClass(document, params) ?? await super.getCompletion(document, params);
    }

    /** While the class is missing, `MM!` cannot be parsed inside an expression: this only relies on the text. */
    protected completeClass(document: LangiumDocument, { position }: CompletionParams): CompletionList | undefined {
        const text = document.textDocument.getText({ start: { line: position.line, character: 0 }, end: position });
        const [, quoted, name] = CLASS_NAME.exec(text) ?? [];
        const metamodel = this.metamodels.get(document.parseResult.value, quoted ?? name);
        return metamodel && CompletionList.create(metamodel.classifiers.map(c => ({
            label: c.name,
            kind: c.kind === 'enum' ? CompletionItemKind.Enum : CompletionItemKind.Class,
            detail: `${c.abstract ? 'abstract ' : ''}${c.kind} of ${c.owner.name}`
        })));
    }
}
