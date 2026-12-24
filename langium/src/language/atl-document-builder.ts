import { DefaultDocumentBuilder, type LangiumDocument } from 'langium';
import { describe } from './atl-document-validator.js';

export class AtlDocumentBuilder extends DefaultDocumentBuilder {

    /** Most documents have names without a target that are not errors: they do not make every change relink them. */
    protected override shouldRelink(document: LangiumDocument, changedUris: Set<string>): boolean {
        return document.references.some(({ error }) => error && describe(error, document.parseResult.value))
            || this.indexManager.isAffected(document, changedUris);
    }
}
