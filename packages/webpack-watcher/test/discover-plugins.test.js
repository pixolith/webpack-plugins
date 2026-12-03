const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const Fs = require('fs');
const Os = require('os');
const Path = require('path');
const watcher = require('../src/index');

let fixture;

const touch = (file) => {
    Fs.mkdirSync(Path.dirname(file), { recursive: true });
    Fs.writeFileSync(file, '');
};

const configFor = (pxEntryPath, pxSharedPath) => ({
    pluginGlobBase: Path.join(fixture, 'custom/plugins/+(Pxsw*)'),
    vendorGlobBase: Path.join(fixture, 'vendor/+(pxsw)/*'),
    pluginMatch: /\/plugins\/((Pxsw)\w*)\//,
    vendorMatch: /\/(vendor\/(pxsw)\/[\w-]*)\//,
    pxEntryPath: pxEntryPath,
    pxSharedPath: pxSharedPath,
});

const adminConfig = () =>
    configFor('src/Resources/app/administration/src/px', '../../../shared');
const storefrontConfig = () =>
    configFor('src/Resources/app/storefront/private', '../../shared');

const app = (plugin, file) =>
    Path.join(fixture, 'vendor/pxsw', plugin, 'src/Resources/app', file);

before(() => {
    fixture = Fs.realpathSync(
        Fs.mkdtempSync(Path.join(Os.tmpdir(), 'px-watcher-')),
    );

    touch(app('cms', 'administration/src/px/scss/cms.scss'));
    touch(app('cms', 'storefront/private/scss/cms.scss'));
    touch(app('child-theme', 'shared/scss/fonts.scss'));
    touch(app('child-theme', 'storefront/private/scss/header.scss'));
    touch(app('php-only', 'config/services.xml'));
});

after(() => {
    Fs.rmSync(fixture, { recursive: true, force: true });
});

const names = (config) =>
    watcher
        .discoverPlugins(config)
        .map((plugin) => plugin.name)
        .sort();

test('a plugin with only a shared folder takes part in the admin build', () => {
    assert.deepEqual(names(adminConfig()), ['child-theme', 'cms']);
});

test('the path of a shared-only plugin points at its entry folder', () => {
    let childTheme = watcher
        .discoverPlugins(adminConfig())
        .find((plugin) => plugin.name === 'child-theme');

    assert.equal(
        childTheme.path,
        app('child-theme', 'administration/src/px'),
    );
    assert.equal(
        Path.resolve(childTheme.path, adminConfig().pxSharedPath),
        app('child-theme', 'shared'),
    );
});

test('plugins with neither an entry nor a shared folder stay out', () => {
    assert.ok(!names(adminConfig()).includes('php-only'));
    assert.ok(!names(storefrontConfig()).includes('php-only'));
});

test('the storefront build finds plugins with their private folder as before', () => {
    let cms = watcher
        .discoverPlugins(storefrontConfig())
        .find((plugin) => plugin.name === 'cms');

    assert.equal(cms.path, app('cms', 'storefront/private'));
    assert.deepEqual(names(storefrontConfig()), ['child-theme', 'cms']);
});
