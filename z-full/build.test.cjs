const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');

test('the macOS build passes Cargo flags with and without a vendor directory', (t) => {
    const fixture = mkdtempSync(join(tmpdir(), 'mindwtr-z-build-'));
    t.after(() => rmSync(fixture, { recursive: true, force: true }));

    mkdirSync(join(fixture, 'apps/desktop/src-tauri'), { recursive: true });
    mkdirSync(join(fixture, 'z-full'));
    const script = join(fixture, 'z-full/build.sh');
    copyFileSync(join(__dirname, 'build.sh'), script);

    // Exit after recording Cargo's arguments so the test needs no compiler or app bundle.
    writeFileSync(join(fixture, 'cargo'), '#!/bin/sh\nprintf "%s\\n" "$@"\nexit 23\n', { mode: 0o755 });
    const vendor = join(fixture, 'vendor with spaces');
    const buildArgs = ['build', '--locked', '--release', '--features', 'tauri/custom-protocol'];

    for (const [vendorDir, vendorArgs] of [
        ['', []],
        [vendor, ['--offline', '--config', 'source.crates-io.replace-with="local-vendor"',
            '--config', `source.local-vendor.directory="${vendor}"`]],
    ]) {
        const result = spawnSync('/bin/bash', [script, '--rust-only'], {
            env: { ...process.env, PATH: `${fixture}:${process.env.PATH}`, Z_VENDOR: vendorDir },
            encoding: 'utf8',
        });
        assert.ifError(result.error);
        assert.equal(result.status, 23, result.stderr);
        assert.deepEqual(result.stdout.trimEnd().split('\n'), [...buildArgs, ...vendorArgs]);
    }
});
