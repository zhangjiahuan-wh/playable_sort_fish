const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { DownloadController } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'DownloadController.js'));
const { Localization, LANGUAGES, TEXTS, resolveLanguage } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Localization.js'));

test('download requires gameplay followed by a separate real gesture, and throttles reentry', () => {
    let time = 0, active = true, calls = 0, clicks = 0;
    const d = new DownloadController({ now: () => time, canDownload: () => active,
        bridge: () => () => { calls++; assert.equal(d.request('footer').reason, 'throttled'); }, clicked: () => clicks++ });
    assert.equal(d.request('footer').reason, 'gesture');
    d.gesture(false); d.confirmGameplayInteraction(); assert.equal(d.request('footer').reason, 'gesture');
    d.gesture(true); assert.equal(d.request('footer').reason, 'gameplay-required');
    d.confirmGameplayInteraction(); d.gesture(true, 'end');
    assert.equal(d.request('end-card').reason, 'gameplay-required');
    d.gesture(true); assert.equal(d.request('footer').status, 'invoked'); assert.equal(calls, 1);
    assert.equal(d.request('end-card').reason, 'throttled');
    time = 1300; assert.equal(d.request('end-card').reason, 'gesture');
    d.gesture(true); assert.equal(d.request('end-card').status, 'invoked'); assert.equal(calls, 2);
    active = false; assert.equal(d.request('footer').reason, 'inactive');
    d.dispose(); assert.equal(d.request('footer').reason, 'disposed'); assert.ok(clicks >= 2);
});
test('missing and throwing platform bridge are reported without fallback navigation', () => {
    for (const bridge of [undefined, () => { throw new Error('host unavailable'); }]) {
        const d = new DownloadController({ now: () => 0, canDownload: () => true, bridge: () => bridge, clicked: () => {} });
        d.gesture(true); d.confirmGameplayInteraction(); d.gesture(true);
        assert.equal(d.request('end-card').status, bridge ? 'error' : 'unavailable');
    }
});
const busTexts = require('../assets/resources/bus-ui/texts.json');
function locale(lang, overrides) { const l = new Localization(lang, overrides); l.setTexts(busTexts); return l; }
test('all 33 Bus locales cover every Fish Sort label; scripts and locale aliases normalize', () => {
    assert.equal(LANGUAGES.length, 33);
    for (const lang of LANGUAGES) for (const [key, values] of Object.entries({...TEXTS,...busTexts})) {
        assert.ok(values[lang], `${key}/${lang}`);
        assert.notEqual(locale(lang).text(key, 7), key);
    }
    for (const [input, expected] of Object.entries({ 'zh-Hant-HK': 'zh-tw', 'zh-Hans-TW': 'zh-cn',
        'zh_HK': 'zh-tw', 'en-US-u-nu-latn': 'en', 'es-MX': 'es-mx', 'iw-IL': 'he', 'in-ID': 'id',
        'fil-PH': 'tl', 'nb-NO': 'no', 'pt-BR': 'pt', 'xx': 'en' })) assert.equal(resolveLanguage(input), expected);
    const l = locale('zh-cn', { download_now: { 'zh-cn': '马上体验' } });
    assert.equal(l.text('download_now'), '马上体验'); assert.equal(l.text('level', 7), '第 7 关');
    assert.equal(new Localization('ar-SA').direction, 'rtl'); assert.equal(new Localization('he').direction, 'rtl');
    assert.equal(new Localization('en').direction, 'ltr');
});

test('actual Bus JSON drives all end-card and footer labels and supports enum overrides', () => {
    assert.equal(Object.keys(busTexts).length, 11);
    assert.equal(locale('zh-cn').text('play_more'), '体验更多');
    assert.equal(locale('zh-cn').text('end_card_title'), busTexts.end_card_title['zh-cn']);
    assert.equal(locale('zh-cn').text('download_now'), '立即下载');
    assert.equal(locale('ja', {play_more:{Japanese:'カスタム'}}).text('play_more'), 'カスタム');
    const l = locale('en'); l.setTexts(busTexts, 'CUSTOM CTA');
    assert.equal(l.text('play_more'), 'CUSTOM CTA');
    assert.equal(busTexts.play_more.en, 'PLAY MORE');
});
