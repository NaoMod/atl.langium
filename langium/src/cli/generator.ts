import type { Unit } from '../language/generated/ast.js';
import { toString } from 'langium/generate';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { extractDestinationAndName } from './cli-util.js';
import { DefaultJsonSerializer } from 'langium';
import { LangiumServices } from 'langium/lsp';

export function dumpJSON(model: Unit, service : LangiumServices, filePath: string, destination: string | undefined): string {
    const data = extractDestinationAndName(filePath, destination);
    const generatedFilePath = `${path.join(data.destination, data.name)}.json`;
    const serializer = new DefaultJsonSerializer(service);

    const fileNode = serializer.serialize(model, {space: 4});

    if (!fs.existsSync(data.destination)) {
        fs.mkdirSync(data.destination, { recursive: true });
    }
    fs.writeFileSync(generatedFilePath, toString(fileNode));
    return generatedFilePath;
}
