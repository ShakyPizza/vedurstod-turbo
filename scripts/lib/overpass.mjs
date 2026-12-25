// Overpass fetch with an on-disk cache for the map build scripts.
//
// A country-wide query takes 30-90 s, and the scripts are often rerun only to
// try other simplification settings. The raw response is kept in
// .cache/overpass/<sha1 of the query>.json (gitignored), so a rerun with the
// same query reads it from disk. Pass --refresh to fetch fresh OSM data.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const OVERPASS = 'https://overpass-api.de/api/interpreter';
const CACHE_DIR = fileURLToPath(new URL('../../.cache/overpass/', import.meta.url));

export const refresh = process.argv.includes('--refresh');

/** Elements for an Overpass QL query, from the cache unless --refresh. */
export async function overpass(query, ua) {
  const file = `${CACHE_DIR}${createHash('sha1').update(query).digest('hex')}.json`;
  if (!refresh) {
    try {
      const text = await readFile(file, 'utf8');
      console.log(`  cached Overpass response ${file} (--refresh to refetch)`);
      return JSON.parse(text).elements;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
  const res = await fetch(OVERPASS, {
    method: 'POST',
    headers: { 'user-agent': ua, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ data: query }),
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  const text = await res.text();
  const data = JSON.parse(text);
  // A remark means Overpass hit a limit and the answer may be partial: use it
  // as before, but do not cache it.
  if (data.remark) {
    console.warn(`  Overpass remark, not cached: ${data.remark}`);
  } else {
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(file, text);
  }
  return data.elements;
}
