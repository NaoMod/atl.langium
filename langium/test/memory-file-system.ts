import { type FileSystemNode, type FileSystemProvider, type LangiumDocument, URI } from 'langium';
import { createAtlServices } from '../src/language/atl-module.js';

/** A workspace, in the directory `/w`, whose files are only in memory. */
export class MemoryWorkspace implements FileSystemProvider {

    readonly services = createAtlServices({ fileSystemProvider: () => this });

    constructor(readonly files: Record<string, string>) {
    }

    async readFile(uri: URI): Promise<string> {
        if (this.files[uri.path] === undefined) {
            throw new Error(`${uri.path} does not exist`);
        }
        return this.files[uri.path];
    }

    async readDirectory(uri: URI): Promise<FileSystemNode[]> {
        const children = Object.keys(this.files).filter(f => f.startsWith(uri.path + '/')).map(f => f.slice(uri.path.length + 1).split('/'));
        return [...new Map(children.map(([name, ...rest]) => [name, rest.length > 0])).entries()].map(([name, isDirectory]) =>
            ({ uri: URI.file(`${uri.path}/${name}`), isDirectory, isFile: !isDirectory }));
    }

    async open(): Promise<this> {
        const { WorkspaceManager } = this.services.shared.workspace;
        WorkspaceManager.initialBuildOptions = { validation: true };
        await WorkspaceManager.initializeWorkspace([{ name: 'w', uri: 'file:///w' }]);
        return this;
    }

    document(path: string): LangiumDocument {
        return this.services.shared.workspace.LangiumDocuments.getDocument(URI.file(path))!;
    }

    diagnostics(path: string): string[] {
        return (this.document(path).diagnostics ?? []).map(d => `${d.range.start.line + 1}: ${d.message}`);
    }
}
