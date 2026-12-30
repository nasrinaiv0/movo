'use strict';

// HtmlWebpackPlugin requires a CommonJS module, but awaits the result of minify().
// HTML Minifier 5 is ESM-only and combines the old style/script type switches.
exports.minify = async (html, { removeStyleLinkTypeAttributes, removeScriptTypeAttributes, ...options } = {}) => {
  const { minify } = await import('html-minifier');
  return minify(html, {
    removeDefaultTypeAttributes: Boolean(removeStyleLinkTypeAttributes || removeScriptTypeAttributes),
    ...options,
  });
};
