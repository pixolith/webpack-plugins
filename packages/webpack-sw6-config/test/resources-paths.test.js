const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const Fs = require('fs');
const Os = require('os');
const Path = require('path');
const {
    getResourcesPaths,
    isolateVendorPattern,
    expandResourcesPaths,
} = require('../src/resources-paths');

const vendorPattern =
    'vendor/pxsw/*/src/Resources/app/_global_resources/**/*.scss';
const resources = 'src/Resources/app/_global_resources';
const options = {
    uses: ['vendor/pxsw/project/src/Resources/app/uses.scss'],
    sharedVendorResourcePaths: [vendorPattern],
};
const themeNames = [
    'PxswFirnTheme',
    'PxswTarsaTheme',
    'PxswVogtUndHesseTheme',
    'PxswLegacyTheme',
    'PxswCopiedTheme',
];

let fixture;
let previousCwd;

const write = (file, content) => {
    Fs.mkdirSync(Path.dirname(file), { recursive: true });
    Fs.writeFileSync(file, content);
};

const composerJson = (pluginName) =>
    JSON.stringify({
        extra: { 'shopware-plugin-class': `${pluginName}\\${pluginName}` },
    });

const staticPlugin = (pluginName, files, withComposerJson = true) => {
    let root = Path.join('custom/static-plugins', pluginName);
    Fs.mkdirSync(root, { recursive: true });
    if (withComposerJson) {
        write(Path.join(root, 'composer.json'), composerJson(pluginName));
    }
    Object.keys(files).forEach((file) => {
        write(Path.join(root, resources, file), files[file]);
    });
};

const link = (vendorName, pluginName) => {
    Fs.symlinkSync(
        Path.join('../../custom/static-plugins', pluginName),
        Path.join('vendor/pxsw', vendorName),
        'dir',
    );
};

const filesFor = (themeName, names = themeNames) =>
    expandResourcesPaths(
        getResourcesPaths(themeName, options, { themeNames: names }),
    );

before(() => {
    previousCwd = process.cwd();
    fixture = Fs.mkdtempSync(Path.join(Os.tmpdir(), 'px-resources-'));
    process.chdir(fixture);

    Fs.mkdirSync('custom/plugins', { recursive: true });
    Fs.mkdirSync('vendor/pxsw', { recursive: true });

    staticPlugin('PxswCustomerTheme', { 'parent.scss': '$parent: 1;\n' });
    staticPlugin('PxswFirnTheme', {
        '__functions/firn-function.scss': '$firn-function: 1;\n',
        'firn.scss': '$firn: 1;\n',
    });
    staticPlugin('PxswTarsaTheme', { 'tarsa.scss': '$tarsa: 1;\n' });
    staticPlugin('PxswVogtUndHesseTheme', {});
    staticPlugin('PxswLegacyTheme', { 'legacy.scss': '$legacy: 1;\n' }, false);
    staticPlugin('PxswFaq', { 'faq.scss': '$faq: 1;\n' });

    link('customer-theme', 'PxswCustomerTheme');
    link('firn-theme', 'PxswFirnTheme');
    link('tarsa-theme', 'PxswTarsaTheme');
    link('vogt-und-hesse-theme', 'PxswVogtUndHesseTheme');
    link('legacy', 'PxswLegacyTheme');
    link('faq', 'PxswFaq');

    write(
        'vendor/pxsw/copied-theme/composer.json',
        composerJson('PxswCopiedTheme'),
    );
    write(
        Path.join('vendor/pxsw/copied-theme', resources, 'copied.scss'),
        '$copied: 1;\n',
    );
    write(
        'vendor/pxsw/enterprise-cms/composer.json',
        composerJson('PxswEnterpriseCms'),
    );
    write(
        Path.join(
            'vendor/pxsw/enterprise-cms',
            resources,
            '__functions/strip-unit.scss',
        ),
        '$strip-unit: 1;\n',
    );
    write(
        Path.join(
            'vendor/pxsw/enterprise-cms',
            resources,
            '_variables/vars.scss',
        ),
        '$enterprise-cms: 1;\n',
    );
    write(
        'vendor/pxsw/project/src/Resources/app/uses.scss',
        "@use 'sass:math';\n",
    );
    write(
        'vendor/other/otto-theme/composer.json',
        composerJson('PxswOttoTheme'),
    );
    write(
        'vendor/other/otto-care-theme/composer.json',
        composerJson('PxswOttoCareTheme'),
    );
});

after(() => {
    process.chdir(previousCwd);
    Fs.rmSync(fixture, { recursive: true, force: true });
});

test('excludes the vendor directories of the other themes', () => {
    assert.equal(
        isolateVendorPattern(vendorPattern, 'PxswFirnTheme', themeNames),
        'vendor/pxsw/!(copied-theme|legacy|tarsa-theme|vogt-und-hesse-theme)/src/Resources/app/_global_resources/**/*.scss',
    );
});

test('keeps other themes out, however they are installed', () => {
    let files = filesFor('PxswFirnTheme');

    ['tarsa.scss', 'legacy.scss', 'copied.scss'].forEach((name) => {
        assert.deepEqual(
            files.filter((file) => file.endsWith(name)),
            [],
        );
    });
});

test('still loads the built theme twice, last through the theme glob', () => {
    let files = filesFor('PxswFirnTheme');
    let own = files.filter((file) => file.endsWith('/firn.scss'));

    assert.deepEqual(own, [
        `vendor/pxsw/firn-theme/${resources}/firn.scss`,
        `custom/static-plugins/PxswFirnTheme/${resources}/firn.scss`,
    ]);
    assert.equal(files[files.length - 1], own[1]);
});

test('still loads regular plugins and a parent theme that is not listed', () => {
    let files = filesFor('PxswFirnTheme');

    assert.deepEqual(
        files.filter((file) => file.endsWith('/parent.scss')),
        [
            `vendor/pxsw/customer-theme/${resources}/parent.scss`,
            `custom/static-plugins/PxswCustomerTheme/${resources}/parent.scss`,
        ],
    );
    assert.equal(files.filter((file) => file.endsWith('/faq.scss')).length, 2);
    assert.ok(
        files.includes(
            `vendor/pxsw/enterprise-cms/${resources}/_variables/vars.scss`,
        ),
    );
});

test('removes foreign files only and keeps the order of the rest', () => {
    let isolated = getResourcesPaths('PxswFirnTheme', options, { themeNames });
    let unfiltered = isolated.map((pattern) =>
        pattern.indexOf('/!(') !== -1 ? vendorPattern : pattern,
    );
    let foreign = [
        'copied-theme',
        'legacy',
        'tarsa-theme',
        'vogt-und-hesse-theme',
    ];

    assert.deepEqual(
        expandResourcesPaths(isolated),
        expandResourcesPaths(unfiltered).filter(
            (file) =>
                !foreign.some((name) =>
                    file.startsWith(`vendor/pxsw/${name}/`),
                ),
        ),
    );
});

test('leaves the pattern untouched when a single theme is listed', () => {
    assert.equal(
        isolateVendorPattern(vendorPattern, 'PxswFirnTheme', ['PxswFirnTheme']),
        vendorPattern,
    );
    assert.ok(
        filesFor('PxswFirnTheme', ['PxswFirnTheme']).some((file) =>
            file.endsWith('/tarsa.scss'),
        ),
    );
});

test('tells themes with similar names apart', () => {
    let pattern =
        'vendor/other/*/src/Resources/app/_global_resources/**/*.scss';
    let names = ['PxswOttoTheme', 'PxswOttoCareTheme'];

    assert.equal(
        isolateVendorPattern(pattern, 'PxswOttoTheme', names),
        'vendor/other/!(otto-care-theme)/src/Resources/app/_global_resources/**/*.scss',
    );
    assert.equal(
        isolateVendorPattern(pattern, 'PxswOttoCareTheme', names),
        'vendor/other/!(otto-theme)/src/Resources/app/_global_resources/**/*.scss',
    );
});

test('leaves patterns of another shape untouched', () => {
    [
        'vendor/pxsw/project/src/Resources/app/uses.scss',
        'vendor/pxsw/enterprise-cms/src/Resources/app/_global_resources/**/*.scss',
        'vendor/pxsw/*-theme/src/Resources/app/_global_resources/**/*.scss',
        'vendor/missing/*/src/Resources/app/_global_resources/**/*.scss',
        '*/src/Resources/app/_global_resources/**/*.scss',
    ].forEach((pattern) => {
        assert.equal(
            isolateVendorPattern(pattern, 'PxswFirnTheme', themeNames),
            pattern,
        );
    });
});

test('sass-resources-loader expands the isolated pattern', async () => {
    let loader = require('sass-resources-loader');
    let dependencies = [];

    let output = await new Promise((resolve, reject) => {
        (loader.default || loader).call(
            {
                cacheable() {},
                async() {
                    return (error, result) =>
                        error ? reject(error) : resolve(result);
                },
                context: fixture,
                rootContext: fixture,
                addDependency(file) {
                    dependencies.push(file);
                },
                query: {
                    resources: getResourcesPaths('PxswFirnTheme', options, {
                        themeNames,
                    }),
                    hoistUseStatements: true,
                },
            },
            '.entry { color: red; }\n',
        );
    });

    assert.match(output, /\$firn: 1;/);
    assert.match(output, /\$parent: 1;/);
    assert.doesNotMatch(output, /\$(tarsa|legacy|copied): 1;/);
    assert.deepEqual(
        dependencies.filter((file) =>
            /(tarsa|legacy|copied)\.scss$/.test(file),
        ),
        [],
    );
    assert.ok(
        output.indexOf('$strip-unit: 1;') <
            output.indexOf('$enterprise-cms: 1;'),
    );
});
