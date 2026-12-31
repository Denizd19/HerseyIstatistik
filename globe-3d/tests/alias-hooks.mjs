import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const srcDir = path.resolve(process.cwd(), 'src') + path.sep;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'next/server') {
    return nextResolve(
      pathToFileURL(path.resolve(process.cwd(), 'tests/next-server-shim.mjs')).href,
      context
    );
  }
  if (specifier.startsWith('@/')) {
    const base = path.join(srcDir, specifier.slice(2));
    const candidates = [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      `${base}.json`,
      path.join(base, 'index.ts'),
      path.join(base, 'index.tsx'),
    ];
    const found = candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
    if (found) return nextResolve(pathToFileURL(found).href, context);
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && url.endsWith('.json')) {
    const raw = fs.readFileSync(fileURLToPath(url), 'utf8');
    return {
      format: 'module',
      shortCircuit: true,
      source: `export default ${raw};`,
    };
  }
  return nextLoad(url, context);
}
