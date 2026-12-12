export function parseArgs() {
  const out: { force?: boolean; only?: string[]; target?: number; exam?: string } = {};
  for (const a of process.argv.slice(2)) {
    if (a === '--force') out.force = true;
    else if (a.startsWith('--only=')) out.only = a.slice(7).split(',');
    else if (a.startsWith('--target=')) out.target = Number(a.slice(9));
    else if (a.startsWith('--exam=')) out.exam = a.slice(7);
  }
  return out;
}

/** Run `fn` over items with limited concurrency. */
export async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(size, queue.length) }, async () => {
      while (queue.length) await fn(queue.shift()!);
    }),
  );
}
