'use strict';

const adapter = require('./3x-968d6a14.js');
const { runWithoutPlatformExports } = require('./single-file-build-config.js');

exports.configs = { '*': { hooks: './hooks' } };
exports.load = function () {
    console.log(`${adapter.BUILDER_NAME} is loaded`);
};
exports.methods = {
    builder3x: function () {
        return runWithoutPlatformExports(function () {
            return adapter.builder3x();
        });
    },
};
exports.unload = function () {
    console.log(`${adapter.BUILDER_NAME} is unloaded`);
};
