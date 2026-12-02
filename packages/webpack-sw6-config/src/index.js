const config = require('./config');
const {
    getResourcesPaths,
    expandResourcesPaths,
} = require('./resources-paths');
const production = require('./webpack.config.production');
const createStorefrontConfig = require('./webpack.config.storefront');
const createDevConfig = require('./webpack.config.dev');
const createAdministrationConfig = require('./webpack.config.administration');
const pkg = require('./../package.json');
const watcher = require('@pixolith/webpack-watcher');
const { merge } = require('webpack-merge');
const ChangeCase = require('change-case');

const setup = () => {
    watcher.clean(config);
    config.buildThemes.forEach((themeName) => {
        watcher.compileTheme(themeName, config);
    });

    if (config.isDebug) {
        console.table({
            ...config,

            version: pkg.version,

            pluginMatch: config.pluginMatch.toString(),
            vendorMatch: config.vendorMatch.toString(),
            routeSplitMatch: config.routeSplitMatch.toString(),
            allowedExtensions: config.allowedExtensions.toString(),
            spriteOrder: config.spriteOrder.toString(),
            ignoreIcons: config.ignoreIcons.toString(),
        });
    } else {
        console.table({
            isProd: config.isProd,
            shopwareMode: config.shopwareMode,
            assetUrl: config.assetUrl,
            themeNames: config.themeNames.join(', ') + (config.buildThemes.length < config.themeNames.length ? ' (building: ' + config.buildThemes.join(', ') + ')' : ''),
            parallelism: config.buildParallelism + ' / ' + config.buildThemes.length + ' themes',
            version: pkg.version,
        });
    }
};

const resolveResourcesPaths = (themeName, options) => {
    let resourcesPaths = getResourcesPaths(themeName, options, config);

    if (config.isDebug) {
        let files = expandResourcesPaths(resourcesPaths);
        console.log(
            `[${themeName}] ${files.length} global resource files:\n` +
                files.map((file) => `  ${file}`).join('\n'),
        );
    }

    return resourcesPaths;
};

/**
 * Create an array of webpack configs, one per theme.
 * Each theme gets its own dev config (with per-theme resourcesPaths for
 * sass-resources-loader) and its own storefront config (with per-theme entry).
 *
 * @param {Object} options
 * @param {string[]} options.uses - Paths to shared vendor uses.scss
 * @param {string[]} options.sharedVendorResourcePaths - Paths to shared vendor _global_resources
 * @returns {Object[]} Array of webpack config objects (one per theme)
 */
const createThemeConfigs = (options) => {
    setup();

    let themeConfigs = config.buildThemes.map((themeName, index) => {
        let resourcesPaths = resolveResourcesPaths(themeName, options);
        let themeSlug = ChangeCase.kebabCase(themeName);
        let themeOptions = {
            themeName: themeName,
            resourcesPaths: resourcesPaths,
        };

        let devCfg = createDevConfig(themeOptions);
        let storefrontCfg = createStorefrontConfig(themeOptions);
        let merged = merge(
            devCfg,
            storefrontCfg,
            config.isProd ? production : {},
        );

        // Only the first compiler should have devServer (webpack multi-compiler limitation)
        if (index > 0) {
            delete merged.devServer;
        }

        // Per-theme filesystem cache to avoid collisions between compilers
        merged.cache = {
            type: 'filesystem',
            name: themeSlug,
            buildDependencies: {
                config: [__filename],
            },
        };

        return merged;
    });

    // Limit how many theme compilers run concurrently (webpack MultiCompiler).
    // Without this webpack runs all of them in parallel in a single process.
    themeConfigs.parallelism = config.buildParallelism;

    return themeConfigs;
};

const setupAdministration = () => {
    watcher.clean(config);
    config.buildThemes.forEach((themeName) => {
        watcher.compileAdministration(themeName, config);
    });

    if (config.isDebug) {
        console.table({
            ...config,

            version: pkg.version,

            pluginMatch: config.pluginMatch.toString(),
            vendorMatch: config.vendorMatch.toString(),
            allowedExtensions: config.allowedExtensions.toString(),
        });
    } else {
        console.table({
            isProd: config.isProd,
            shopwareMode: config.shopwareMode,
            assetUrl: config.assetUrl,
            themeNames: config.themeNames.join(', ') + (config.buildThemes.length < config.themeNames.length ? ' (building: ' + config.buildThemes.join(', ') + ')' : ''),
            parallelism: config.buildParallelism + ' / ' + config.buildThemes.length + ' themes',
            version: pkg.version,
        });
    }
};

/**
 * Create an array of webpack configs for administration, one per theme.
 * Each theme gets its own dev config (with per-theme resourcesPaths for
 * sass-resources-loader) and its own administration config (with per-theme
 * SCSS entries for theme-specific styling).
 *
 * @param {Object} options
 * @param {string[]} options.uses - Paths to shared vendor uses.scss
 * @param {string[]} options.sharedVendorResourcePaths - Paths to shared vendor _global_resources
 * @returns {Object[]} Array of webpack config objects (one per theme)
 */
const createAdminConfigs = (options) => {
    setupAdministration();

    let adminConfigs = config.buildThemes.map((themeName, index) => {
        let resourcesPaths = resolveResourcesPaths(themeName, options);
        let themeSlug = ChangeCase.kebabCase(themeName);
        let themeOptions = {
            themeName: themeName,
            resourcesPaths: resourcesPaths,
        };

        let devCfg = createDevConfig(themeOptions);
        let adminCfg = createAdministrationConfig(themeOptions);
        let merged = merge(
            devCfg,
            adminCfg,
            config.isProd ? production : {},
        );

        // Only the first compiler should have devServer (webpack multi-compiler limitation)
        if (index > 0) {
            delete merged.devServer;
        }

        // Per-theme filesystem cache to avoid collisions between compilers
        merged.cache = {
            type: 'filesystem',
            name: themeSlug + '-admin',
            buildDependencies: {
                config: [__filename],
            },
        };

        return merged;
    });

    // Limit how many theme compilers run concurrently (webpack MultiCompiler).
    adminConfigs.parallelism = config.buildParallelism;

    return adminConfigs;
};

module.exports = {
    createThemeConfigs: createThemeConfigs,
    createAdminConfigs: createAdminConfigs,
};
