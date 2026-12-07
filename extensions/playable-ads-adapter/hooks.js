"use strict";

Object.defineProperty(exports, "__esModule", { value: true });

const adapter = require("./3x-968d6a14.js");
const injectCustomGameData = require("./inject-custom-game-data.js");
const { runWithoutPlatformExports } = require("./single-file-build-config.js");

exports.onAfterBuild = async function (options, result) {
  console.log(options);
  injectCustomGameData.patchWebMobileSplash(options);
  injectCustomGameData.patchWebMobileSpineLoader(options);
  await runWithoutPlatformExports(async function () {
    await adapter.initBuildFinishedEvent(options);
    injectCustomGameData.run();
  });
};

exports.onBeforeBuild = function (options) {
  console.log(options);
  adapter.initBuildStartEvent();
};
