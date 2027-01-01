import { build } from 'esbuild';
import { mkdirSync, statSync } from 'fs';
import { resolve } from 'path';

const distDir = resolve('sonora-frontend/dist');
mkdirSync(distDir, { recursive: true });

const jobs = [
    {
        label: 'sonora.min.css',
        src: 'sonora-frontend/sonora.css',
        out: 'sonora-frontend/dist/sonora.min.css',
        opts: { bundle: false, minify: true, loader: { '.css': 'css' } }
    },
    {
        label: 'keyword-store.min.js',
        src: 'sonora-frontend/keyword-store.js',
        out: 'sonora-frontend/dist/keyword-store.min.js',
        opts: { bundle: false, minify: true, target: 'es2020' }
    },
    {
        label: 'sonora.min.js',
        src: 'sonora-frontend/sonora.js',
        out: 'sonora-frontend/dist/sonora.min.js',
        opts: { bundle: false, minify: true, target: 'es2020' }
    },
    {
        label: 'shorts-engine.min.js (lazy ESM)',
        src: 'sonora-frontend/shorts-engine.js',
        out: 'sonora-frontend/dist/shorts-engine.min.js',
        opts: { bundle: false, minify: true, format: 'esm', target: 'es2020' }
    },
    {
        label: 'audio-catalog.min.js (lazy ESM)',
        src: 'sonora-frontend/audio-catalog.js',
        out: 'sonora-frontend/dist/audio-catalog.min.js',
        opts: { bundle: false, minify: true, format: 'esm', target: 'es2020' }
    },
    {
        label: 'study-streak.min.js (lazy ESM)',
        src: 'sonora-frontend/study-streak.js',
        out: 'sonora-frontend/dist/study-streak.min.js',
        opts: { bundle: false, minify: true, format: 'esm', target: 'es2020' }
    },
    {
        label: 'study-streak.min.css (lazy CSS)',
        src: 'sonora-frontend/study-streak.css',
        out: 'sonora-frontend/dist/study-streak.min.css',
        opts: { bundle: false, minify: true, loader: { '.css': 'css' } }
    }
];

let totalSrc = 0;
let totalOut = 0;

for (const job of jobs) {
    await build({
        entryPoints: [job.src],
        outfile: job.out,
        ...job.opts
    });
    const sBytes = statSync(job.src).size;
    const oBytes = statSync(job.out).size;
    totalSrc += sBytes;
    totalOut += oBytes;
    const pct = ((1 - oBytes / sBytes) * 100).toFixed(1);
    console.log(`${job.label.padEnd(34)} ${(sBytes / 1024).toFixed(1).padStart(6)} KB -> ${(oBytes / 1024).toFixed(1).padStart(6)} KB  (-${pct}%)`);
}

console.log('-------------------------------------------------------------------');
console.log(`TOTAL`.padEnd(34) + ` ${(totalSrc / 1024).toFixed(1).padStart(6)} KB -> ${(totalOut / 1024).toFixed(1).padStart(6)} KB  (-${((1 - totalOut / totalSrc) * 100).toFixed(1)}%)`);
