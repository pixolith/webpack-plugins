const Fs = require('fs');
const Path = require('path');
const Glob = require('glob');

const globalResourcesSuffix = '/src/Resources/app/_global_resources';
const scssGlob = '/**/*.scss';
const pluginDirs = ['custom/plugins', 'custom/static-plugins'];

const readJson = (file) => {
    try {
        return JSON.parse(Fs.readFileSync(file, 'utf8'));
    } catch {
        return null;
    }
};

const realDirName = (dir) => {
    try {
        return Path.basename(Fs.realpathSync(dir));
    } catch {
        return Path.basename(dir);
    }
};

const pluginNameOf = (dir) => {
    let composer = readJson(Path.join(dir, 'composer.json'));
    let pluginClass =
        composer && composer.extra && composer.extra['shopware-plugin-class'];

    return pluginClass ? pluginClass.split('\\').pop() : realDirName(dir);
};

const belongsToTheme = (pluginName, themeName) =>
    pluginName.indexOf(themeName) !== -1;

/**
 * Keep other themes out of a vendor resource pattern.
 *
 * Composer links path repositories into vendor/pxsw, so the plugin wildcard of
 * the vendor pattern also matches every theme of THEME_NAMES. The directories
 * that belong to another theme are excluded with an extglob negation:
 * 'vendor/pxsw/!(a-theme|b-theme)/src/Resources/app/_global_resources/...'.
 *
 * The result stays a glob pattern on purpose. sass-resources-loader expands it
 * itself, sorted and on every build, and the order of the resource files is
 * load-bearing. The theme that is being built keeps its vendor directory too:
 * its resources are loaded early here and again last through the theme glob,
 * and shops rely on both.
 *
 * @param {string} pattern - One entry of sharedVendorResourcePaths
 * @param {string} themeName - Theme that is being built
 * @param {string[]} themeNames - All themes of THEME_NAMES
 * @returns {string} The pattern, untouched if nothing has to be excluded
 */
const isolateVendorPattern = (pattern, themeName, themeNames) => {
    let suffixStart = pattern.indexOf(globalResourcesSuffix);
    if (suffixStart === -1) {
        return pattern;
    }

    let wildcardStart = pattern.lastIndexOf('/', suffixStart - 1) + 1;
    let vendorDir = pattern.slice(0, Math.max(wildcardStart - 1, 0));
    if (
        pattern.slice(wildcardStart, suffixStart) !== '*' ||
        !vendorDir ||
        !Fs.existsSync(vendorDir)
    ) {
        return pattern;
    }

    let foreign = Fs.readdirSync(vendorDir)
        .filter((name) => {
            let pluginName = pluginNameOf(Path.join(vendorDir, name));

            return (
                !belongsToTheme(pluginName, themeName) &&
                themeNames.some((theme) => belongsToTheme(pluginName, theme))
            );
        })
        .sort();

    if (!foreign.length) {
        return pattern;
    }

    return (
        vendorDir + '/!(' + foreign.join('|') + ')' + pattern.slice(suffixStart)
    );
};

/**
 * Build per-theme resource paths for sass-resources-loader.
 *
 * Each theme gets:
 *   1. uses.scss (shared vendor utilities)
 *   2. vendor global resources (vendor/pxsw/...), without the directories that
 *      belong to another theme of THEME_NAMES
 *   3. all non-theme plugin _global_resources (custom/plugins + custom/static-plugins
 *      that are NOT in THEME_NAMES)
 *   4. this theme's _global_resources (overrides everything)
 *
 * Other themes' global resources are excluded to prevent style bleeding.
 *
 * @param {string} themeName - Theme name (e.g. 'PxswEbertTheme')
 * @param {Object} options
 * @param {string[]} options.uses - Paths to shared vendor uses.scss
 * @param {string[]} options.sharedVendorResourcePaths - Paths to shared vendor _global_resources
 * @param {Object} config
 * @param {string[]} config.themeNames - All themes of THEME_NAMES
 * @param {string} [config.pluginPrefixes] - Comma separated plugin prefixes
 * @returns {string[]} Array of SCSS resource paths
 */
const getResourcesPaths = (themeName, options, config) => {
    let uses = options.uses || [];
    let sharedVendorResourcePaths = (
        options.sharedVendorResourcePaths || []
    ).map((pattern) =>
        isolateVendorPattern(pattern, themeName, config.themeNames),
    );
    let paths = [].concat(uses, sharedVendorResourcePaths);

    // Collect base plugin global resources (plugins NOT in THEME_NAMES)
    pluginDirs.forEach((dir) => {
        if (!Fs.existsSync(dir)) {
            return;
        }

        let entries = Fs.readdirSync(dir).filter((name) => {
            // Must match plugin prefix pattern
            let prefixes = (config.pluginPrefixes || 'Pxsw').split(',');
            let matchesPrefix = prefixes.some((p) =>
                name.startsWith(p.trim()),
            );
            if (!matchesPrefix) {
                return false;
            }
            // Exclude ALL themes from base pool — prevents style bleeding
            let isTheme = config.themeNames.some((t) =>
                belongsToTheme(name, t),
            );
            return !isTheme;
        });

        entries.forEach((name) => {
            let glob = dir + '/' + name + globalResourcesSuffix + scssGlob;
            if (Glob.sync(glob).length) {
                paths.push(glob);
            }
        });
    });

    // Add this theme's global resources LAST (overrides base)
    pluginDirs.forEach((dir) => {
        if (!Fs.existsSync(dir)) {
            return;
        }

        let themeGlob =
            dir + '/*' + themeName + '*' + globalResourcesSuffix + scssGlob;
        if (Glob.sync(themeGlob).length) {
            paths.push(themeGlob);
        }
    });

    return paths;
};

/**
 * Expand resource paths to files in the order sass-resources-loader loads them
 * (its glob sorts each pattern's matches). For debug output and tests only, the
 * loader always gets the patterns.
 *
 * @param {string[]} paths - Result of getResourcesPaths()
 * @returns {string[]} Resource files in load order
 */
const expandResourcesPaths = (paths) =>
    [].concat(
        ...paths.map((pattern) =>
            Glob.sync(pattern).sort((a, b) => a.localeCompare(b, 'en')),
        ),
    );

module.exports = {
    getResourcesPaths: getResourcesPaths,
    isolateVendorPattern: isolateVendorPattern,
    expandResourcesPaths: expandResourcesPaths,
};
