// extensions/playable-html/dist/3x/inject-custom-game-data.js
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// Adjust splash background color here. Supports #RGB / #RRGGBB.
const SPLASH_BG_HEX = '#FFFFFF';
const SPLASH_WATERMARK_LOCATION = 'none';
const COCOS_WATERMARK_TEXT = ['Created', 'with', 'Cocos'].join(' ');
const WATERMARK_I18N_TS_PATH = path.join(__dirname, 'watermark-i18n.ts');
const WATERMARK_LANGUAGE_ENUM_FOR_EVAL = {
    English: 'en',
    Russian: 'ru',
    Portuguese: 'pt',
    Japanese: 'ja',
    Korean: 'ko',
    Spanish: 'es',
    German: 'de',
    French: 'fr',
    Italian: 'it',
    Indonesian: 'id',
    Hindi: 'hi',
    Vietnamese: 'vi',
    Thai: 'th',
    Turkish: 'tr',
    ChineseTraditional: 'zh-tw',
    ChineseSimplified: 'zh-cn',
    Czech: 'cs',
    Danish: 'da',
    Greek: 'el',
    Finnish: 'fi',
    Hebrew: 'he',
    Hungarian: 'hu',
    Icelandic: 'is',
    Malay: 'ms',
    Dutch: 'nl',
    Norwegian: 'no',
    Polish: 'pl',
    Romanian: 'ro',
    Swedish: 'sv',
    Filipino: 'tl',
    Ukrainian: 'uk',
    SpanishMexico: 'es-mx',
    Arabic: 'ar',
};
const FALLBACK_WATERMARK_MAIN_TEXT_BY_LANG = {
    'zh-cn': '每天玩30分钟，你会睡得更好、更香。',
    'zh-tw': '每天玩30分鐘，你會睡得更好、更香。',
    en: 'Play 30 minutes a day, sleep better and deeper.',
    ja: '毎日30分遊ぶと、もっとぐっすり眠れます。',
    ko: '하루 30분 플레이하면 더 깊고 편안하게 잘 수 있어요.',
};
const CUSTOM_WATERMARK_BRAND_TEXT = '';
const CUSTOM_WATERMARK_MAIN_TEXT_BY_LANG = { en: '', 'zh-cn': '' };
const CUSTOM_WATERMARK_MAIN_TEXT = CUSTOM_WATERMARK_MAIN_TEXT_BY_LANG['zh-cn'] || CUSTOM_WATERMARK_MAIN_TEXT_BY_LANG.en;
const CUSTOM_WATERMARK_TEXT = [CUSTOM_WATERMARK_MAIN_TEXT, CUSTOM_WATERMARK_BRAND_TEXT]
    .filter(Boolean)
    .join(' ');
const SINGLE_FILE_BUILD_NAME = 'single-file-3x';
const GENERIC_CHANNEL_NAME = 'generic';
const LEGACY_PLATFORM_BUILD_NAMES = [
    'AppLovin',
    'Bigo',
    'Facebook',
    'Google',
    'IronSource',
    'Liftoff',
    'Mintegral',
    'Moloco',
    'Pangle',
    'Rubeex',
    'Tiktok',
    'Unity',
];

function getProjectRoot() {
    return (global.Editor && global.Editor.Project && global.Editor.Project.path)
        ? global.Editor.Project.path
        : process.cwd();
}

function loadProjectBrandText() {
    try {
        const projectRoot = getProjectRoot();
        const packageJsonPath = path.join(projectRoot, 'package.json');
        if (!fs.existsSync(packageJsonPath)) {
            return '';
        }

        const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
        return packageJson && packageJson.name ? String(packageJson.name) : '';
    } catch (error) {
        console.warn('[playable-ads-adapter] load project brand text failed:', error);
        return '';
    }
}

function loadWatermarkMainTextByLang() {
    try {
        const tsContent = fs.readFileSync(WATERMARK_I18N_TS_PATH, 'utf8');
        const match = tsContent.match(/WATERMARK_MAIN_TEXT_BY_LANG\s*=\s*({[\s\S]*?});/);
        if (!match) {
            return FALLBACK_WATERMARK_MAIN_TEXT_BY_LANG;
        }

        const parsed = Function('Language', '"use strict"; return (' + match[1] + ');')(WATERMARK_LANGUAGE_ENUM_FOR_EVAL);
        return parsed && typeof parsed === 'object'
            ? parsed
            : FALLBACK_WATERMARK_MAIN_TEXT_BY_LANG;
    } catch (error) {
        console.warn('[playable-ads-adapter] load watermark i18n failed:', error);
        return FALLBACK_WATERMARK_MAIN_TEXT_BY_LANG;
    }
}

function buildCustomGameDataSnippet(channelName) {
    let countdown = 180;
    let levelId = 3;
    const envCountdown = Number(process.env.PLAYABLE_DEFAULT_TIME_LIMIT);
    const envLevelId = Number(process.env.PLAYABLE_DEFAULT_LEVEL_ID);
    if (Number.isFinite(envCountdown) && envCountdown > 0) countdown = envCountdown;
    if (Number.isSafeInteger(envLevelId) && envLevelId > 0) levelId = envLevelId;
    // Match the saved Creator setting when preparing the editable HTML parameter.
    const scenePath = path.join(Editor.Project.path, 'assets/scenes/Main.scene');
    if (fs.existsSync(scenePath)) {
        const scene = JSON.parse(fs.readFileSync(scenePath, 'utf8'));
        const playable = scene.find(item => item.node && Object.hasOwn(item, 'levelId') && Object.hasOwn(item, 'timeLimit'));
        if (playable) {
            if (!Number.isFinite(envCountdown) && Number.isFinite(playable.timeLimit)) countdown = playable.timeLimit;
            if (!Number.isSafeInteger(envLevelId) && Number.isSafeInteger(playable.levelId)) levelId = playable.levelId;
        }
    }
    return '\n    <script>\n' +
        '        // 全局游戏数据，在游戏加载前注入，供 Main 等脚本读取\n' +
        '        window.CustomGameData = window.CustomGameData || {};\n' +
        '        window.CustomGameData.levelId = window.CustomGameData.levelId ?? ' + levelId + '; // 内置关卡编号，可改为 1、2、3、4、5、6、7、8、10、12、13、14、17、18、19、20、23、24、25、28、29、30、33、34、35、38、39、40、43、44、45、48、49、50\n' +
        '        window.CustomGameData.timeLimit = window.CustomGameData.timeLimit ?? ' + countdown + '; // 关卡倒计时时间（秒），1~180；最终不超过关卡 JSON 时限\n' +
        '        window.CustomGameData.maxClickCount = 0;   // 最大点击次数，达到后跳转，0表示不限制\n' +
        '    </script>\n';
}

function buildHeadAdaptSnippet(templateContent, channelName) {
    return String(templateContent || '')
        .replace(/__PLAYABLE_ADAPTER_CHANNEL__/g, String(channelName || 'unknown'))
        .replace(/__PLAYABLE_ADAPTER_WATERMARK_MAP__/g, JSON.stringify(CUSTOM_WATERMARK_MAIN_TEXT_BY_LANG))
        .replace(/__PLAYABLE_ADAPTER_WATERMARK_DEFAULT__/g, JSON.stringify(CUSTOM_WATERMARK_MAIN_TEXT))
        .replace(/__PLAYABLE_ADAPTER_WATERMARK_BRAND__/g, JSON.stringify(CUSTOM_WATERMARK_BRAND_TEXT));
}

function normalizeHexColor(hex) {
    const raw = String(hex || '').trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(raw)) {
        return `#${raw.split('').map((c) => c + c).join('').toUpperCase()}`;
    }
    if (/^[0-9a-fA-F]{6}$/.test(raw)) {
        return `#${raw.toUpperCase()}`;
    }
    return '#FFFFFF';
}

function hexToColorVec4(hex) {
    const normalized = normalizeHexColor(hex).slice(1);
    const r = parseInt(normalized.slice(0, 2), 16) / 255;
    const g = parseInt(normalized.slice(2, 4), 16) / 255;
    const b = parseInt(normalized.slice(4, 6), 16) / 255;
    return { x: r, y: g, z: b, w: 1 };
}

function makeSolidSvgDataUrl(hex) {
    const color = normalizeHexColor(hex);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="${color}"/></svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function removeCocosWatermarkText(content) {
    return String(content || '').split(COCOS_WATERMARK_TEXT).join(CUSTOM_WATERMARK_TEXT);
}

function patchCocosWatermarkRenderer(content) {
    const source = String(content || '');
    const mainTextMapLiteral = JSON.stringify(CUSTOM_WATERMARK_MAIN_TEXT_BY_LANG);
    const brandTextLiteral = JSON.stringify(CUSTOM_WATERMARK_BRAND_TEXT);
    const initWaterMarkPattern = /\.initWaterMark=function\(\)\{([\s\S]*?)\},([a-zA-Z_$][\w$]*)\.frame=function\(\)\{/;
    const match = source.match(initWaterMarkPattern);
    if (!match) {
        return source;
    }

    const originalBody = match[1];
    const frameOwner = match[2];
    const envOwner = originalBody.match(/=([A-Za-z_$][\w$]*)\.document\.createElement\("canvas"\)/)
        ? originalBody.match(/=([A-Za-z_$][\w$]*)\.document\.createElement\("canvas"\)/)[1]
        : '';
    const extentCtor = originalBody.match(/new\s+([A-Za-z_$][\w$]*)\s*;\s*[A-Za-z_$][\w$]*\.texExtent\.width=/)
        ? originalBody.match(/new\s+([A-Za-z_$][\w$]*)\s*;\s*[A-Za-z_$][\w$]*\.texExtent\.width=/)[1]
        : '';
    const textureCtorMatch = originalBody.match(/createTexture\(new\s+([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*)\.TEX2D,([A-Za-z_$][\w$]*)\.SAMPLED\|\3\.TRANSFER_DST,([A-Za-z_$][\w$]*)\.RGBA8,/);
    const materialCtor = originalBody.match(/this\.watermarkMat=new\s+([A-Za-z_$][\w$]*)/)
        ? originalBody.match(/this\.watermarkMat=new\s+([A-Za-z_$][\w$]*)/)[1]
        : '';

    if (!envOwner || !extentCtor || !textureCtorMatch || !materialCtor) {
        console.warn('[playable-ads-adapter] watermark renderer patch skipped: unable to resolve minified symbols');
        return source;
    }

    const textureCtor = textureCtorMatch[1];
    const textureTypeEnum = textureCtorMatch[2];
    const textureFlagEnum = textureCtorMatch[3];
    const textureFormatEnum = textureCtorMatch[4];
    const replacement = '.initWaterMark=function(){var e=' + envOwner + '.document.createElement("canvas"),t=' + mainTextMapLiteral + ',i=(function(){var e=' + envOwner + '.navigator||{},i=[];e.languages&&e.languages.length&&(i=i.concat(e.languages)),e.language&&i.push(e.language);for(var n=0;n<i.length;n++){var r=String(i[n]||"").toLowerCase().replace("_","-"),s=r.split("-")[0];if(t[r])return t[r];if("zh"===r||"zh-hans"===r)return t["zh-cn"]||t.en;if("zh-hant"===r||"zh-hk"===r||"zh-mo"===r)return t["zh-tw"]||t.en;if("zh"===s)return t["zh-cn"]||t.en;if(t[s])return t[s]}return t.en||t["zh-cn"]})(),n=' + brandTextLiteral + ',r=e.getContext("2d"),s=this.textSize*this.scaleSize,o=Math.ceil(10*this.scaleSize),h=Math.ceil(5*this.scaleSize),a=Math.ceil(4*this.scaleSize),u=a+s+o,f=u+s+a;r.font=s+"px Arial",r.textBaseline="top",r.fillStyle="#707070";var c=Math.max(r.measureText(i).width,r.measureText(n).width);e.width=Math.ceil(c+2*h),e.height=Math.ceil(f),e.style.width=""+e.width,e.style.height=""+e.height,r=e.getContext("2d"),r.clearRect(0,0,e.width,e.height),r.font=s+"px Arial",r.textBaseline="top",r.fillStyle="#707070",r.textAlign="left",r.fillText(i,h,a),r.textAlign="right",r.fillText(n,e.width-h,u);var l=new ' + extentCtor + ';l.texExtent.width=e.width,l.texExtent.height=e.height,l.texExtent.depth=1,this.watermarkTexture=this.device.createTexture(new ' + textureCtor + '(' + textureTypeEnum + '.TEX2D,' + textureFlagEnum + '.SAMPLED|' + textureFlagEnum + '.TRANSFER_DST,' + textureFormatEnum + '.RGBA8,e.width,e.height)),this.device.copyTexImagesToTexture([e],this.watermarkTexture,[l]),this.watermarkMat=new ' + materialCtor + ',this.watermarkMat.initialize({effectName:"util/splash-screen"});var d=this.watermarkMat.passes[0],p=d.getBinding("mainTexture");d.bindTexture(p,this.watermarkTexture),d.descriptorSet.update()}';

    return source.replace(
        initWaterMarkPattern,
        replacement + ',' + frameOwner + '.frame=function(){'
    );
}

function patchCocosWatermarkRendererFor387(content) {
    const source = String(content || '');
    const mainTextMapLiteral = JSON.stringify(CUSTOM_WATERMARK_MAIN_TEXT_BY_LANG);
    const brandTextLiteral = JSON.stringify(CUSTOM_WATERMARK_BRAND_TEXT);
    const rendererPattern = /\.([A-Za-z_$][\w$]*)=function\(\)\{var ([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*)\.document\.createElement\("canvas"\);([\s\S]*?)this\.uw=new\s+([A-Za-z_$][\w$]*)[\s\S]*?descriptorSet\.update\(\)\}/;
    const match = source.match(rendererPattern);

    if (!match) {
        return source;
    }

    const methodName = match[1];
    const canvasVar = match[2];
    const envOwner = match[3];
    const originalBody = match[4];
    const materialCtor = match[5];
    const extentCtorMatch = originalBody.match(/var [A-Za-z_$][\w$]*=new\s+([A-Za-z_$][\w$]*)/);
    const textureCtorMatch = originalBody.match(/createTexture\(new\s+([A-Za-z_$][\w$]*)\(([^)]*)\,([A-Za-z_$][\w$]*)\.width,([A-Za-z_$][\w$]*)\.height\)\)/);

    if (!extentCtorMatch || !textureCtorMatch) {
        console.warn('[playable-ads-adapter] watermark renderer 3.8.7 patch skipped: unable to resolve minified symbols');
        return source;
    }

    const extentCtor = extentCtorMatch[1];
    const textureCtor = textureCtorMatch[1];
    const textureCtorArgs = textureCtorMatch[2];
    const textureWidthVar = textureCtorMatch[3];
    const textureHeightVar = textureCtorMatch[4];
    const replacement = '.' + methodName + '=function(){var ' + canvasVar + '=' + envOwner + '.document.createElement("canvas"),m=' + mainTextMapLiteral + ',f=' + JSON.stringify(CUSTOM_WATERMARK_MAIN_TEXT) + ',b=' + brandTextLiteral + ',x=(function(){var i=' + envOwner + '.navigator||{},n=[];i.languages&&i.languages.length&&(n=n.concat(i.languages)),i.language&&n.push(i.language);for(var r=0;r<n.length;r++){var e=String(n[r]||"").toLowerCase().replace("_","-"),s=e.split("-")[0];if(m[e])return m[e];if("zh"===e||"zh-hans"===e)return m["zh-cn"]||m.en||f;if("zh-hant"===e||"zh-hk"===e||"zh-mo"===e)return m["zh-tw"]||m.en||f;if("zh"===s)return m["zh-cn"]||m.en||f;if(m[s])return m[s]}return m.en||m["zh-cn"]||f})(),y=[x,b].filter(Boolean).join(" "),g=' + canvasVar + '.getContext("2d");' + canvasVar + '.height=this.yw*this.Ew,' + canvasVar + '.style.width=""+' + canvasVar + '.width,' + canvasVar + '.style.height=""+' + canvasVar + '.height,g.font=this.mw*this.Ew+"px Arial",g.textBaseline="top",g.textAlign="center",g.fillStyle="#707070";var h=g.measureText(y).width+10;' + canvasVar + '.width=h,g=' + canvasVar + '.getContext("2d"),g.font=this.mw*this.Ew+"px Arial",g.textBaseline="top",g.textAlign="center",g.fillStyle="#707070",g.fillText(y,' + canvasVar + '.width/2,0);var u=new ' + extentCtor + ',o=u.texExtent;o.width=' + canvasVar + '.width,o.height=' + canvasVar + '.height,o.depth=1,this.ow=this.Vd.createTexture(new ' + textureCtor + '(' + textureCtorArgs + ',' + textureWidthVar + '.width,' + textureHeightVar + '.height)),this.Vd.copyTexImagesToTexture([' + canvasVar + '],this.ow,[u]),this.uw=new ' + materialCtor + ',this.uw.initialize({effectName:"util/splash-screen"});var a=this.uw.passes[0],c=a.getBinding("mainTexture");a.bindTexture(c,this.ow),a.descriptorSet.update()}';

    return source
        .replace(/"default"===this\.jd\.Nw\.type&&this\.Pw\(\);/g, '"none"!==this.jd.Ow&&this.Pw();')
        .replace(/if\("default"===this\.jd\.Nw\.type&&this\.uw\)\{/g, 'if("none"!==this.jd.Ow&&this.uw){')
        .replace(/if\("default"===s\.Nw\.type&&e\)\{/g, 'if("none"!==s.Ow&&e){')
        .replace(match[0], replacement);
}

function patchCocosWatermarkFile(filePath) {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        return false;
    }

    const code = fs.readFileSync(filePath, 'utf8');
    const textPatched = removeCocosWatermarkText(code);
    const patched = patchCocosWatermarkRendererFor387(patchCocosWatermarkRenderer(textPatched));
    if (patched === code) {
        return false;
    }

    fs.writeFileSync(filePath, patched, 'utf8');
    return true;
}

function patchHtmlWatermarkContent(content) {
    return patchPlayableAdapterResourceResolver(
        patchCocosWatermarkRendererFor387(
            patchCocosWatermarkRenderer(removeCocosWatermarkText(content))
        )
    );
}

function patchPlayableAdapterResourceResolver(content) {
    const source = String(content || '');
    const originalResolver = 'function __adapter_get_res_path(e,t){if(t[e])return e;for(var r in t){var a=e.indexOf(r);if(-1!==a&&a+r.length===e.length)return r}return null}';
    const patchedResolver = 'function __adapter_get_res_path(e,t){if(t[e])return e;var r=String(e||"").replace(/\\\\/g,"/"),a=r.split("?")[0].split("#")[0],o=a.split("/").pop(),n=null;for(var _ in t){var i=String(_||"").replace(/\\\\/g,"/"),s=a.indexOf(i);if(-1!==s&&s+i.length===a.length)return _;if(!n&&o&&i.split("/").pop()===o){n=_}}return n}';

    if (source.indexOf(originalResolver) === -1) {
        return source;
    }

    return source.replace(originalResolver, patchedResolver);
}

function walkFiles(dir, callback) {
    if (!fs.existsSync(dir)) return;

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walkFiles(full, callback);
            continue;
        }

        if (entry.isFile()) {
            callback(full);
        }
    }
}

function resolveBuildBase(buildOptions) {
    const projectRoot = getProjectRoot();
    const buildPath = buildOptions && buildOptions.buildPath;

    if (!buildPath || typeof buildPath !== 'string') {
        return path.join(projectRoot, 'build');
    }

    if (buildPath.startsWith('project://')) {
        return path.join(projectRoot, buildPath.replace('project://', ''));
    }

    return path.isAbsolute(buildPath) ? buildPath : path.join(projectRoot, buildPath);
}

function patchWebMobileSplash(buildOptions) {
    try {
        const platform = buildOptions && buildOptions.platform;
        if (platform !== 'web-mobile') {
            return;
        }

        const outputName = (buildOptions && buildOptions.outputName) || platform;
        const buildBase = resolveBuildBase(buildOptions);
        const settingsPath = path.join(buildBase, outputName, 'src', 'settings.json');

        if (!fs.existsSync(settingsPath)) {
            console.warn(`[playable-ads-adapter] settings.json not found: ${settingsPath}`);
            return;
        }

        const raw = fs.readFileSync(settingsPath, 'utf-8');
        const settings = JSON.parse(raw);

        if (!settings.splashScreen) {
            settings.splashScreen = {};
        }

        if (!settings.splashScreen.background) {
            settings.splashScreen.background = {};
        }

        const splashBgHex = SPLASH_BG_HEX;

        // Keep splash enabled, force configured background color.
        settings.splashScreen.background.type = 'color';
        settings.splashScreen.background.color = hexToColorVec4(splashBgHex);
        // Cocos 3.7.4 splash actually uses bgBase64/base64src at runtime.
        // Override bgBase64 with a solid-color data URL.
        settings.splashScreen.bgBase64 = makeSolidSvgDataUrl(splashBgHex);
        settings.splashScreen.watermarkLocation = SPLASH_WATERMARK_LOCATION;

        fs.writeFileSync(settingsPath, JSON.stringify(settings));
        console.warn(`[playable-ads-adapter] patched splash setting: ${settingsPath}`);

        // Patch built engine output directly to remove hardcoded watermark text.
        // Cocos may emit it into cc.js or an instantiated-*.js chunk depending on build settings.
        const cocosJsDir = path.join(buildBase, outputName, 'cocos-js');
        const patchedFiles = [];
        walkFiles(cocosJsDir, (filePath) => {
            if (filePath.toLowerCase().endsWith('.js') && patchCocosWatermarkFile(filePath)) {
                patchedFiles.push(filePath);
            }
        });

        if (patchedFiles.length > 0) {
            console.warn(`[playable-ads-adapter] patched watermark text in ${patchedFiles.length} cocos-js file(s)`);
        }
    } catch (error) {
        console.warn('[playable-ads-adapter] patch splash setting failed:', error);
    }
}

function patchWebMobileSpineLoader(buildOptions) {
    try {
        const platform = buildOptions && buildOptions.platform;
        if (platform !== 'web-mobile') {
            return;
        }

        const outputName = (buildOptions && buildOptions.outputName) || platform;
        const buildBase = resolveBuildBase(buildOptions);
        const ccJsPath = path.join(buildBase, outputName, 'cocos-js', 'cc.js');
        if (!fs.existsSync(ccJsPath)) {
            console.warn(`[playable-ads-adapter] cc.js not found: ${ccJsPath}`);
            return;
        }

        const source = fs.readFileSync(ccJsPath, 'utf8');
        // 压缩变量名会随构建变化，只移除二进制加载前基于模块地址的 URL 转换，并保留前导分隔符。
        const originalSnippet = /(^|[^\w$.])([A-Za-z_$][\w$]*)\s*=\s*new\s+URL\s*\(\s*\2\s*,\s*[A-Za-z_$][\w$]*\s*\.\s*meta\s*\.\s*url\s*\)\s*\.\s*href\s*,\s*(?=fetch\s*\(\s*\2\s*\)\s*\.\s*then\s*\(\s*\(\s*function\s*\(\s*([A-Za-z_$][\w$]*)\s*\)\s*\{\s*return\s+\3\s*\.\s*arrayBuffer\s*\(\s*\)\s*\.\s*then\s*\()/g;
        const patched = source.replace(originalSnippet, '$1');

        if (patched === source) {
            console.warn('[playable-ads-adapter] spine loader patch skipped: target snippet not found');
            return;
        }

        fs.writeFileSync(ccJsPath, patched, 'utf8');
        console.warn(`[playable-ads-adapter] patched spine loader: ${ccJsPath}`);
    } catch (error) {
        console.warn('[playable-ads-adapter] patch spine loader failed:', error);
    }
}

function removeLegacyPlatformBuilds(targetDir) {
    for (const name of LEGACY_PLATFORM_BUILD_NAMES) {
        const candidates = [
            path.join(targetDir, name),
            path.join(targetDir, `${name}.html`),
        ];

        for (const candidate of candidates) {
            if (fs.existsSync(candidate)) {
                fs.rmSync(candidate, { recursive: true, force: true });
            }
        }
    }
}

function run() {
    try {
        // 项目根目录（优先用 Editor.Project.path）
        const root = (global.Editor && global.Editor.Project && global.Editor.Project.path)
            ? global.Editor.Project.path
            : process.cwd();

        const targetDir = path.join(root, 'build');
        const playableDir = path.join(targetDir, 'playable');
        fs.rmSync(playableDir, { recursive: true, force: true });

        let gameName = path.basename(root);
        const packageJsonPath = path.join(root, 'package.json');
        if (fs.existsSync(packageJsonPath)) {
            const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
            if (packageJson && packageJson.name) {
                gameName = packageJson.name;
            }
        }

        const moveTargets = [SINGLE_FILE_BUILD_NAME];

        const headAdaptPath = path.join(__dirname, 'htmlHeadAdapt.html');
        const headAdaptSnippet = fs.existsSync(headAdaptPath)
            ? fs.readFileSync(headAdaptPath, 'utf8')
            : '';

        fs.mkdirSync(playableDir, { recursive: true });
        removeLegacyPlatformBuilds(targetDir);
        const inlineExternalScripts = (htmlContent, baseDir) => {
            const scriptTagRegex = /<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi;
            return htmlContent.replace(scriptTagRegex, (fullMatch, beforeAttr, src, afterAttr) => {
                const normalized = src.trim();

                if (!normalized) return fullMatch;
                if (/^(https?:)?\/\//i.test(normalized)) return fullMatch;
                if (/^(data:|blob:|javascript:)/i.test(normalized)) return fullMatch;

                const jsPath = path.resolve(baseDir, normalized);
                if (!fs.existsSync(jsPath) || !fs.statSync(jsPath).isFile()) {
                    return fullMatch;
                }

                const jsCode = fs.readFileSync(jsPath, 'utf8');
                return `<script${beforeAttr || ''}${afterAttr || ''}>\n${jsCode}\n</script>`;
            });
        };

        for (const name of moveTargets) {
            const entries = fs.readdirSync(targetDir, { withFileTypes: true });
            const matchedEntries = entries.filter((entry) => {
                if (entry.name === 'playable') return false;

                if (entry.isDirectory()) {
                    return entry.name === name;
                }

                if (entry.isFile()) {
                    const parsed = path.parse(entry.name);
                    return entry.name === name || parsed.name === name;
                }

                return false;
            });

            for (const entry of matchedEntries) {
                const from = path.join(targetDir, entry.name);

                if (entry.isFile()) {
                    const fileName = `${gameName}.html`;
                    const fileTarget = path.join(playableDir, fileName);
                    if (fs.existsSync(fileTarget)) {
                        fs.rmSync(fileTarget, { recursive: true, force: true });
                    }
                    fs.renameSync(from, fileTarget);
                    continue;
                }

                const dirTarget = path.join(playableDir, entry.name);
                if (fs.existsSync(dirTarget)) {
                    fs.rmSync(dirTarget, { recursive: true, force: true });
                }
                fs.renameSync(from, dirTarget);

                const indexPath = path.join(dirTarget, 'index.html');
                if (fs.existsSync(indexPath)) {
                    const outputFilePath = path.join(playableDir, `${gameName}_${entry.name}.html`);
                    if (fs.existsSync(outputFilePath)) {
                        fs.rmSync(outputFilePath, { recursive: true, force: true });
                    }
                    let indexHtmlContent = fs.readFileSync(indexPath, 'utf8');
                    indexHtmlContent = inlineExternalScripts(indexHtmlContent, dirTarget);
                    fs.writeFileSync(outputFilePath, indexHtmlContent, 'utf8');
                }

                fs.rmSync(dirTarget, { recursive: true, force: true });
            }
        }

        const getChannelByHtmlPath = (htmlPath) => {
            return path.parse(htmlPath).name === gameName
                ? GENERIC_CHANNEL_NAME
                : 'unknown';
        };

        const injectHtml = (htmlPath) => {
            const snippet = buildCustomGameDataSnippet(getChannelByHtmlPath(htmlPath));
            let content = fs.readFileSync(htmlPath, 'utf8');
            content = patchHtmlWatermarkContent(content);

            if (content.includes('<head>')) {
                content = content.replace('<head>', '<head>' + snippet);
            } else if (content.includes('<body>')) {
                content = content.replace('<body>', '<body>' + snippet);
            } else {
                content = snippet + content;
            }

            const channelHeadAdaptSnippet = buildHeadAdaptSnippet(headAdaptSnippet, getChannelByHtmlPath(htmlPath));
            const normalizedHeadAdapt = channelHeadAdaptSnippet.trim();
            if (normalizedHeadAdapt && !content.includes(normalizedHeadAdapt)) {
                if (content.includes('</head>')) {
                    content = content.replace('</head>', `\n${channelHeadAdaptSnippet}\n</head>`);
                } else if (content.includes('<body>')) {
                    content = content.replace('<body>', `\n${channelHeadAdaptSnippet}\n<body>`);
                } else {
                    content = `\n${channelHeadAdaptSnippet}\n${content}`;
                }
            }

            const licensePath = path.join(root, 'docs/art/SPINE-RUNTIMES-LICENSE.txt');
            if (fs.existsSync(licensePath) && !content.includes('Spine Runtimes License Agreement')) {
                const notice = fs.readFileSync(licensePath, 'utf8').replace(/--/g, '—');
                content += '\n<!-- Offline sampled Unity Spine artwork.\n' + notice + '\n-->\n';
            }
            fs.writeFileSync(htmlPath, content, 'utf8');
        };

        const walk = (dir) => {
            if (!fs.existsSync(dir)) return;
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
                const full = path.join(dir, entry.name);
                if (entry.isFile()) {
                    const lower = full.toLowerCase();
                    if (lower.endsWith('.html')) {
                        injectHtml(full);
                    }
                }
            }
        };

        walk(playableDir);
        console.warn('[playable][CustomGameData] injected');
    } catch (err) {
        console.warn('[playable][CustomGameData] inject failed:', err);
    }
}

module.exports = { run, patchWebMobileSplash, patchWebMobileSpineLoader, patchHtmlWatermarkContent };
