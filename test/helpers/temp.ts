import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { v4 as uuid } from 'uuid';

export interface TmpRoot {
  dir: string;
  cleanup: () => Promise<void>;
}

export async function tmpRoot(): Promise<TmpRoot> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'somnia-test-'));
  return {
    dir,
    cleanup: async () => fs.rm(dir, { recursive: true, force: true }),
  };
}

export async function writeFile(p: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, content, 'utf8');
}

export const id = () => uuid();
