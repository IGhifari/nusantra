import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
let files = 0;

function visitDirectory(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      visitDirectory(filename);
      continue;
    }
    const relative = path.relative(root, filename);
    if (/\.jsx?$/.test(filename)) {
      failures.push(`${relative}: JavaScript source is not allowed`);
      continue;
    }
    if (!/\.tsx?$/.test(filename)) continue;
    files++;
    const text = fs.readFileSync(filename, 'utf8');
    const source = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true);
    if (/@ts-(?:ignore|nocheck|expect-error)\b/.test(text)) {
      failures.push(`${relative}: prohibited TypeScript suppression`);
    }
    function visit(node) {
      const nonConstAssertion = ts.isAsExpression(node) &&
        !(ts.isTypeReferenceNode(node.type) && ts.isIdentifier(node.type.typeName) && node.type.typeName.text === 'const');
      if (node.kind === ts.SyntaxKind.AnyKeyword || nonConstAssertion || ts.isTypeAssertionExpression(node)) {
        const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        failures.push(`${relative}:${line}: any/type assertion is not allowed (except as const)`);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
}

for (const sourceRoot of ['packages/shared/src', 'apps/api/src', 'apps/web/src']) {
  visitDirectory(path.join(root, sourceRoot));
}
if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`TypeScript source audit passed: ${files} files; no JS/JSX, any, unsafe assertions, or suppressions.`);
}
