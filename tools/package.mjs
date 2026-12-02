import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import archiver from 'archiver';

const toolsDir = dirname(fileURLToPath(import.meta.url));
const themeDir = await realpath(resolve(toolsDir, '..'));
const themeName = 'tamshen';

// List each distributed file; local files must not enter the public archive by accident.
const releaseFiles = [
    '404.php',
    'comments.php',
    'footer.php',
    'functions.php',
    'header.php',
    'index.php',
    'page-archives.php',
    'page-links.php',
    'page.php',
    'post.php',
    'readme.md',
    'screenshot.png',
    'search.php',
    'sidebar.php',
    'function/admin.php',
    'function/comments.php',
    'function/icons.php',
    'function/likes.php',
    'function/links.php',
    'function/settings.php',
    'function/template.php',
    'function/update-admin.php',
    'function/update.php',
    'function/views.php',
    'static/css/style.css',
    'static/css/style.min.css',
    'static/css/vendor/lenis.css',
    'static/js/theme.js',
    'static/js/theme.min.js',
    'static/js/vendor/HIGHLIGHT-LICENSE',
    'static/js/vendor/LENIS-LICENSE',
    'static/js/vendor/MERMAID-LICENSE',
    'static/js/vendor/highlight.min.js',
    'static/js/vendor/lenis.min.js',
    'static/js/vendor/mermaid.min.js'
];

const contents = await Promise.all(releaseFiles.map(async (name) => {
    const file = resolve(themeDir, name);
    if (!(await lstat(file)).isFile() || await realpath(file) !== file) {
        throw new Error(`Release entry must be a regular file inside the theme: ${name}`);
    }
    return await readFile(file);
}));
const indexSource = contents[releaseFiles.indexOf('index.php')].toString('utf8');
const version = indexSource.match(/@version\s+([^\s*]+)/)?.[1];
if (!version || !/^(0|[1-9][0-9]{0,5})(\.(0|[1-9][0-9]{0,5})){2}$/.test(version)) {
    throw new Error('Expected a stable @version (X.Y.Z) in index.php');
}
const distDir = resolve(themeDir, 'dist');
const filename = `${themeName}-${version}.zip`;
const outputFile = resolve(distDir, filename);
const manifestFile = resolve(distDir, 'update.json');
await mkdir(distDir, { recursive: true });
await rm(manifestFile, { force: true });
await rm(outputFile, { force: true });

const output = createWriteStream(outputFile);
const archive = archiver('zip', { zlib: { level: 9 } });
const completed = new Promise((resolvePromise, rejectPromise) => {
    output.on('close', resolvePromise);
    output.on('error', rejectPromise);
    archive.on('error', rejectPromise);
});

archive.pipe(output);
// Keep the archive digest stable when Actions retries the same release commit.
const entryDate = new Date('1980-01-01T00:00:00Z');
for (const [i, name] of releaseFiles.entries()) {
    archive.append(contents[i], { name: `${themeName}/${name}`, date: entryDate });
}

await archive.finalize();
await completed;
const zip = await readFile(outputFile);
const manifest = { version, file: filename, sha256: createHash('sha256').update(zip).digest('hex') };
await writeFile(manifestFile, `${JSON.stringify(manifest, null, 4)}\n`);
process.stdout.write(`${outputFile} (${(zip.length / 1024 / 1024).toFixed(2)} MB)\n${manifestFile}\n`);
