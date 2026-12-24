import { DefaultWorkspaceManager, DocumentState, stream, URI } from 'langium';
import { DefaultDocumentUpdateHandler, type LangiumSharedServices } from 'langium/lsp';
import { DidChangeWatchedFilesNotification, type DidChangeWatchedFilesParams, FileChangeType, type WorkspaceFolder } from 'vscode-languageserver-protocol';
import { isMetamodelFile, type Metamodels } from '../metamodel/metamodels.js';
import type { AtlSharedServices } from './atl-module.js';

export class AtlWorkspaceManager extends DefaultWorkspaceManager {

    private readonly metamodels: Metamodels;

    constructor(services: AtlSharedServices) {
        super(services);
        this.metamodels = services.metamodel.Metamodels;
        // The types of a transformation, which its references need, come from its metamodels
        services.workspace.DocumentBuilder.onBuildPhase(DocumentState.IndexedContent, async documents => {
            for (const document of documents) {
                await this.metamodels.prepare(document);
            }
        });
    }

    protected override async loadAdditionalDocuments(folders: WorkspaceFolder[]): Promise<void> {
        await this.metamodels.scan(folders);
    }
}

export class AtlDocumentUpdateHandler extends DefaultDocumentUpdateHandler {

    private readonly metamodels: Metamodels;

    constructor(services: AtlSharedServices) {
        super(services);
        this.metamodels = services.metamodel.Metamodels;
    }

    protected override registerFileWatcher(services: LangiumSharedServices): void {
        super.registerFileWatcher(services);
        services.lsp.Connection?.client.register(DidChangeWatchedFilesNotification.type, { watchers: [{ globPattern: '**/*.{ecore,xcore}' }] });
    }

    override didChangeWatchedFiles(params: DidChangeWatchedFilesParams): void {
        const isMetamodel = (change: { uri: string }) => isMetamodelFile(URI.parse(change.uri));
        const metamodels = params.changes.filter(isMetamodel);
        const others = params.changes.filter(c => !isMetamodel(c));
        if (metamodels.length > 0) {
            const uris = (isDeleted: boolean) => stream(metamodels).filter(c => (c.type === FileChangeType.Deleted) === isDeleted).map(c => URI.parse(c.uri)).toArray();
            this.metamodels.update(uris(false), uris(true))
                .then(documents => this.fireDocumentUpdate(documents.map(d => d.uri), []))
                .catch(e => console.error('Could not update the metamodels.', e));
        }
        if (others.length > 0) {
            super.didChangeWatchedFiles({ changes: others });
        }
    }
}
