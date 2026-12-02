# Webpack Shopware 6 Config

## How to use

### Install

```bash
npm install @pixolith/webpack-sw6-config --save-dev
```

### Require the plugin

Require the plugin in your projects `webpack.config.js` in the version you desire;

```javascript
const sw6Config = require('webpack-sw6-config');
```

## Themes and global resources

`THEME_NAMES` lists the themes of a project. Each of them gets its own build:

```javascript
process.env.THEME_NAMES = 'PxswFirstTheme,PxswSecondTheme';
```

The SCSS files in `src/Resources/app/_global_resources` are put in front of every SCSS module of a build. A theme build
loads them in this order:

1. `uses`
2. `sharedVendorResourcePaths`, usually `vendor/pxsw/*/src/Resources/app/_global_resources/**/*.scss`
3. the plugins in `custom/plugins` and `custom/static-plugins` that are not a theme of `THEME_NAMES`
4. the theme itself

A theme never gets the global resources of another theme of `THEME_NAMES`. This also holds for themes that composer links
or installs into `vendor/pxsw`: their directories are taken out of the vendor pattern for every build but their own.

A parent theme whose variables its child themes need therefore stays off `THEME_NAMES`. It is then a regular plugin, and
its global resources are part of every build.

`DEBUG=1` prints the resource files of each theme in the order they are loaded.
