import webpack from 'webpack';
import { merge } from 'webpack-merge';
import common from './webpack.common.js';
import packageJson from './package.json' with { type: "json" };

export default merge(common, {
  mode: 'production',
  // * webpack warns when a bundle is larger than 250 000 bytes by default.
  // * That limit is meant for web pages that download their scripts on every
  // * visit. This library is loaded once, to lay out a document, and often
  // * from a local file next to it, so a bundle of this size is not a
  // * problem. The limit is kept so that an unexpected growth of the bundle,
  // * such as a large dependency pulled in by mistake, is still noticed. It
  // * is set well above the current size (about 300 000 bytes), so that the
  // * usual growth of the library by its own new code does not set it off:
  // * a warning on every build would be ignored, also when it matters.
  performance: {
    maxAssetSize: 400000,
    maxEntrypointSize: 400000,
  },
  plugins: [
    new webpack.BannerPlugin({
      banner: `/*! Version: ${packageJson.version} */`,
      raw: true,
    }),
  ],
});
