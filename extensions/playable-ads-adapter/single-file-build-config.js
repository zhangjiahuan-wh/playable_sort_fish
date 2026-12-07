'use strict';

const fs = require('fs');
const path = require('path');

function disablePlatformExports() {
    const projectPath = Editor.Project.path;
    const configPath = path.join(projectPath, '.adapterrc');
    const configExists = fs.existsSync(configPath);
    const originalConfig = configExists ? fs.readFileSync(configPath, 'utf8') : null;
    const config = originalConfig ? JSON.parse(originalConfig) : {};

    // The adapter's serial exporter treats a non-zero negative length as an
    // empty export list, while still allowing the generic single-file step.
    config.exportChannels = { length: -1 };
    fs.writeFileSync(configPath, JSON.stringify(config), 'utf8');

    return function restorePlatformExports() {
        if (configExists) {
            fs.writeFileSync(configPath, originalConfig, 'utf8');
        } else if (fs.existsSync(configPath)) {
            fs.unlinkSync(configPath);
        }
    };
}

function runWithoutPlatformExports(task) {
    const restorePlatformExports = disablePlatformExports();
    let taskResult;

    try {
        taskResult = task();
    } catch (error) {
        restorePlatformExports();
        return Promise.reject(error);
    }

    return Promise.resolve(taskResult).then(function (result) {
        restorePlatformExports();
        return result;
    }, function (error) {
        restorePlatformExports();
        throw error;
    });
}

module.exports = { runWithoutPlatformExports };
