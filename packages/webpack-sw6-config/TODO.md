# TODO

## Roll out the per-theme isolation of `_global_resources`

`getResourcesPaths()` (`src/resources-paths.js`) takes the vendor directories of the other themes of `THEME_NAMES` out of
the vendor pattern, for the storefront and the admin build:

```
Tarsa build:  vendor/pxsw/!(firn-theme|vogt-und-hesse-theme)/src/Resources/app/_global_resources/**/*.scss
```

Until now the `*` of that pattern matched every theme that composer links into `vendor/pxsw`, so each theme build loaded
the global resources of all other themes. The change is implemented and tested (`npm test`), but not released.

### What the release changes per shop

Measured on 2026-12-02 on the local checkouts. Only a project with more than one theme on `THEME_NAMES` is affected.
vertriebs, stabilo and zurbrueggen: the generated `public/.theme-entries` compiled with Sass through the real
`sass-resources-loader`, no webpack run. praesent-service: real production builds of the storefront and the admin, with
the installed 12.0.5 and with the change, in a scratch copy of the project (its plugins, the locked enterprise-cms 3.1.4,
lazy-loader 5.0.2 and project 10.3.3, Shopware storefront 6.7.16.2 and `node_modules` borrowed from vertriebs).

- **One theme listed** (checked on butze, riess, shopware-shopware, the vertriebs admin build): the pattern stays untouched.
- **vertriebs** storefront: the pattern changes, the 30 files and their order do not. All 18 entries compile byte-identical.
- **stabilo**: `PxswCustomerTheme` keeps its 36 files, all 7 entries byte-identical. `PxswStabilo` goes from 28 to 20
  files and stops at `Undefined variable $px-gray-300`, because it has no global resources of its own.
- **zurbrueggen** (`feature/theme-rebrush-2026`): `PxswCustomerTheme` goes from 43 to 28 files, and 5 of its 6 storefront
  entries stop compiling (see below). `PxswTheme` goes from 54 to 50 and no longer gets the new theme's colors.
- **praesent-service**: each of the 12 theme builds goes from 71 to 38 files. Both builds pass. Storefront: 40 of the
  72 CSS files are byte-identical, 32 differ in one to four declarations. Admin: all 12 CSS files differ in two to six
  declarations. JS and sprites are identical.

### Before a shop takes the release

- **zurbrueggen**: the new theme must stop relying on `PxswTheme`. The same breakage happens on the day `PxswTheme` is
  deleted, with or without this release.
    - The mixins `fontsize-lineheight` and `font-weight` and seven variables (`$box-shadow-manufacturer-card`,
      `$box-shadow-manufacturer-card-hover`, `$box-shadow-manufacturer-quick-switch`, `$promotion-banner-badge`,
      `$hint-text`, `$weirdCheckoutGray`, `$text-color-secondary`) exist only in the old theme. They are used by PxswLoyalty,
      PxswPromotionBanner, PxswDiscountBanner, PxswPackageDimensions, PxswFactFinder and PxswManufacturer.
    - Two files import from the old theme by path. They keep working after the release and break when the old theme is
      deleted: `PxswLoyalty/.../scss-route-split/navigation/module/registration.scss` imports its `account/module/registration`
      SCSS, and `PxswFactFinder/.../js/async/ff-filter-range.js` imports its `px-filter-range.plugin.js`.
    - Six enterprise-cms settings are only set by the old theme: `$repeaterModeSliderMax1` to `4`, `$buttonContainerGap`,
      `$adminShowDisabledPagination`.
    - 17 variables lose the old theme's value, among them `$font-size-base` (1rem becomes 0.9375rem), `$border-radius`
      (0.25rem becomes 0.5rem) and `$gutter` (20 becomes 16). The old theme assigns plainly, the new one uses `!default`,
      so today the old values win.
- **stabilo**: stop building `PxswStabilo` as a theme. The plugin itself has to stay (28 PHP files, and the
  `PxswCustomerTheme` templates read its config and constants). Taking it off `THEME_NAMES` alone pulls its 2 SCSS files
  and 1 JS file into the `PxswCustomerTheme` build. `THEME_NAMES=PxswCustomerTheme` together with
  `SKIP_PLUGINS=PxswStabilo` keeps the entries and the 36 resource files identical; deleting its `storefront/private`
  files and `theme.json` does the same for good.
- **praesent-service**: nothing breaks. Review what changes, then clean up.
    - Ebert's text colors leave the other 11 themes: `#152730` becomes `#000` in the floating form labels, `.icon` and the
      quantity selector unit, and in `--bs-body-color` of the admin CSS; `--bs-heading-color` goes from `#242628` to
      `inherit`.
    - The gallery thumbnails get `var(--bs-border-radius)` back in the 10 themes that do not set
      `$imageGalleryThumbnailBorderRadius` themselves. Today the `0` of Ebert and Ottobock applies to all 12.
    - ToelkeFischer's button radius (8px) leaves the admin CSS of Demo, Lindemann and Rituals, and its font (Poppins) the
      admin CSS of Demo, Ebert, Lindemann and Rituals. Those four then get the Inter of `PxswBasicTheme`, which is only
      right for Demo: they declare `$font-family-sans-serif` with `!default`, and that loses against the parent theme,
      which is loaded first. Without the flag Ebert, Lindemann and Rituals get their own font, before and after the release.
    - 14 of the 16 `// sad :(, need to override for now` lines are dead afterwards: the 11 `$footerBackground` lines
      (undoing Lindemann's value) and the 3 `$form-label-color` lines (undoing Ebert's). The build output is the same
      with and without them. The two `$imageGalleryThumbnailBorderRadius: 0;` lines in Ebert and Ottobock are those
      themes' own setting and stay.

### Open

- **vertriebs admin**: the admin build lists only `PxswCustomerTheme`, so the child themes are regular plugins there and
  a child's `_global_resources` would land in the one admin build. Either list the children in the admin `THEME_NAMES`
  too, or keep child overrides out of the admin.
- Until the release a project can exclude themes itself in the `sharedVendorResourcePaths` of its `webpack.config.js`,
  as long as one pattern fits all of its builds:
    - vertriebs, storefront: `vendor/pxsw/!(firn-theme|tarsa-theme|vogt-und-hesse-theme)/src/Resources/app/_global_resources/**/*.scss`
    - zurbrueggen, while only `PxswCustomerTheme` is built: `vendor/pxsw/!(pxsw-theme)/src/Resources/app/_global_resources/**/*.scss`

  praesent-service needs a different pattern per theme, so it has to wait for the release.

### If the resource list is touched again

- **Keep it a list of glob patterns.** The package uses glob 11, which returns files in filesystem order.
  `sass-resources-loader` expands the patterns itself with glob 7, which sorts, and the folder naming (`__functions`,
  `_variables`, `mixins`) relies on that sort: with an unsorted file list vertriebs fails with
  `Undefined operation "1 * strip-unit(20px)"`. A fixed file list also ignores resource files added during `sf:dev`, and
  a removed one makes the loader throw `Couldn't find any files with the glob` for every SCSS module.
- **Keep both loads of the theme that is built** (vendor pattern first, theme glob last). The first one feeds values
  that are derived afterwards: enterprise-cms computes `$gutter: strip-unit($grid-gutter-width) !default`, and in
  praesent-service `PxswBasicTheme`, which the plugin pool loads a second time, assigns `$link-color: $px-primary`. Without it `--px-cms-max-width`
  goes from 1216px to 1220px in vertriebs and butze, and similar values move in riess and stabilo. The last load repairs
  what plugins overwrite; without it riess fails, because enterprise-cms 3.7.14 ships a broken `str-replace`. Loading the
  theme once is a separate change that needs a CSS diff per shop.
- **Do not use `classifyPlugin()` of the watcher for this.** It matches slugs by substring, so `theme` (from `PxswTheme`)
  matches `customer-theme`, and it would make `SKIP_PLUGINS` apply to resources.

### Noticed on the way

- `webpack-watcher` requires `change-case` but does not declare it in its `package.json`.
- `classifyPlugin()` in `webpack-watcher` matches by slug substring (see above). A `PxswTheme` build would take
  `customer-theme` for itself. This goes away with `PxswTheme`, but any short theme name brings it back.
