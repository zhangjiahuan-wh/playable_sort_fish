'use strict';
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const crypto = require('node:crypto'), assert = require('node:assert/strict');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const textExtensions = new Set(['.txt','.xml','.vsh','.fsh','.atlas','.tmx','.tsx','.json','.ExportJson','.plist','.fnt','.js','.zip']);
function files(root) {
    const result = [];
    function walk(dir) {
        for (const item of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
            if (item.name.startsWith('.') || item.name.endsWith('.map')) continue;
            assert(!item.isSymbolicLink(), 'Symlinks are not export inputs');
            const file = path.join(dir, item.name);
            if (item.isDirectory()) walk(file);
            else result.push({ path: path.relative(root, file).split(path.sep).join('/'), file });
        }
    }
    walk(root); return result;
}
function check(htmlPath, build) {
    const bytes = fs.readFileSync(htmlPath), html = bytes.toString('utf8');
    const chunks = [...html.matchAll(/<script\b[^>]*data-id="adapter-zip-(\d+)"[^>]*>\s*window\.__adapter_zip__\s*(=|\+=)\s*"([A-Za-z0-9+/=]+)";?\s*<\/script>/g)];
    assert(chunks.length, 'Missing compressed adapter payload');
    chunks.forEach((c,i) => { assert.equal(Number(c[1]), i); assert.equal(c[2], i ? '+=' : '='); });
    const compressed = Buffer.from(chunks.map(c => c[3]).join(''), 'base64');
    const dictionary = JSON.parse(zlib.inflateSync(compressed, { maxOutputLength: 512 * 1024 * 1024 }));
    const expected = files(build).filter(row => !['.html','.css','.ico'].includes(path.extname(row.path)));
    assert.deepEqual(Object.keys(dictionary).sort(), expected.map(row => row.path).sort(), 'Embedded resource set differs');
    const resources = expected.map(row => {
        const value = dictionary[row.path]; assert.equal(typeof value, 'string');
        const encoded = textExtensions.has(path.extname(row.path)) ? Buffer.from(value) : Buffer.from(value.match(/^data:[^;,]+;base64,([A-Za-z0-9+/=]+)$/)?.[1] || '', 'base64');
        let source = fs.readFileSync(row.file);
        if (row.path.endsWith('.js')) source = Buffer.from(source.toString('utf8').replace(/XMLHttpRequest/g, 'adapterFetch'));
        if (row.path === 'src/settings.json') {
            const settings = JSON.parse(source); settings.plugins = { jsList: [], ...settings.plugins }; settings.plugins.jsList = [];
            source = Buffer.from(JSON.stringify(settings));
        }
        assert(encoded.equals(source), 'Embedded resource bytes differ: ' + row.path);
        return { path: row.path, bytes: encoded.length, sha256: sha(encoded) };
    });
    // Creator's template contains commented icon examples; inline JS can also contain markup strings.
    const markup = html.replace(/<!--[\s\S]*?-->/g, '').replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1</script>');
    assert(!/<script\b[^>]*\bsrc\s*=\s*["'](?!data:|blob:)/i.test(markup), 'External script in HTML');
    assert(!/<link\b[^>]*\b(?:href)\s*=\s*["'](?!data:|#)/i.test(markup), 'External stylesheet/icon in HTML');
    return { file: path.basename(htmlPath), bytes: bytes.length, sha256: sha(bytes), format: 'adapter-deflate-json', compressedBytes: compressed.length,
        resources: resources.length, resourceManifest: resources, under5MB: bytes.length < 5_000_000 };
}
module.exports = { sha, files, check };
