import * as fs from 'node:fs/promises';
const files = await fs.readdir('dist');
for (const f of files) {
  if (f.endsWith('.js')) {
    const p = `dist/${f}`;
    let content = await fs.readFile(p, 'utf8');
    if (!content.startsWith('#!/usr/bin/env node')) {
      content = '#!/usr/bin/env node\n' + content;
      await fs.writeFile(p, content, 'utf8');
    }
    await fs.chmod(p, 0o755);
  }
}
console.log('postbuild: shebang & chmod applied to dist/*.js');
