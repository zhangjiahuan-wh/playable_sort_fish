// iso 639-1 代码，用于表示语言。保持与 assets/scripts/i18n.ts 一致。
export enum Language {
    English = 'en',
    Russian = 'ru',
    Portuguese = 'pt',
    Japanese = 'ja',
    Korean = 'ko',
    Spanish = 'es',
    German = 'de',
    French = 'fr',
    Italian = 'it',
    Indonesian = 'id',
    Hindi = 'hi',
    Vietnamese = 'vi',
    Thai = 'th',
    Turkish = 'tr',
    ChineseTraditional = 'zh-tw',
    ChineseSimplified = 'zh-cn',
    Czech = 'cs',
    Danish = 'da',
    Greek = 'el',
    Finnish = 'fi',
    Hebrew = 'he',
    Hungarian = 'hu',
    Icelandic = 'is',
    Malay = 'ms',
    Dutch = 'nl',
    Norwegian = 'no',
    Polish = 'pl',
    Romanian = 'ro',
    Swedish = 'sv',
    Filipino = 'tl',
    Ukrainian = 'uk',
    SpanishMexico = 'es-mx',
    Arabic = 'ar',
}

export type WatermarkLanguage = Language;

export const DEFAULT_WATERMARK_LANGUAGE = Language.English;

export const WATERMARK_MAIN_TEXT_BY_LANG = {
    [Language.English]: 'Play 30 minutes a day, sleep better and deeper.',
    [Language.Russian]: 'Играйте 30 минут в день и спите крепче.',
    [Language.Portuguese]: 'Jogue 30 minutos por dia e durma melhor.',
    [Language.Japanese]: '毎日30分遊ぶと、もっとぐっすり眠れます。',
    [Language.Korean]: '하루 30분 플레이하면 더 깊고 편안하게 잘 수 있어요.',
    [Language.Spanish]: 'Juega 30 minutos al día y duerme mejor.',
    [Language.German]: 'Spiele 30 Minuten am Tag und schlafe besser.',
    [Language.French]: 'Jouez 30 minutes par jour et dormez mieux.',
    [Language.Italian]: 'Gioca 30 minuti al giorno e dormi meglio.',
    [Language.Indonesian]: 'Main 30 menit sehari, tidur lebih nyenyak.',
    [Language.Hindi]: 'रोज 30 मिनट खेलें, बेहतर नींद पाएं।',
    [Language.Vietnamese]: 'Chơi 30 phút mỗi ngày, ngủ ngon hơn.',
    [Language.Thai]: 'เล่นวันละ 30 นาที หลับสบายขึ้น.',
    [Language.Turkish]: 'Günde 30 dakika oyna, daha iyi uyu.',
    [Language.ChineseTraditional]: '每天玩30分鐘，你會睡得更好、更香。',
    [Language.ChineseSimplified]: '每天玩30分钟，你会睡得更好、更香。',
    [Language.Czech]: 'Hrajte 30 minut denně a spěte lépe.',
    [Language.Danish]: 'Spil 30 minutter om dagen og sov bedre.',
    [Language.Greek]: 'Παίξτε 30 λεπτά τη μέρα και κοιμηθείτε καλύτερα.',
    [Language.Finnish]: 'Pelaa 30 minuuttia päivässä ja nuku paremmin.',
    [Language.Hebrew]: 'שחקו 30 דקות ביום ותישנו טוב יותר.',
    [Language.Hungarian]: 'Játssz napi 30 percet, és aludj jobban.',
    [Language.Icelandic]: 'Spilaðu 30 mínútur á dag og sofðu betur.',
    [Language.Malay]: 'Main 30 minit sehari, tidur lebih lena.',
    [Language.Dutch]: 'Speel 30 minuten per dag en slaap beter.',
    [Language.Norwegian]: 'Spill 30 minutter om dagen og sov bedre.',
    [Language.Polish]: 'Graj 30 minut dziennie i śpij lepiej.',
    [Language.Romanian]: 'Joacă 30 de minute pe zi și dormi mai bine.',
    [Language.Swedish]: 'Spela 30 minuter om dagen och sov bättre.',
    [Language.Filipino]: 'Maglaro ng 30 minuto araw-araw, mas mahimbing ang tulog.',
    [Language.Ukrainian]: 'Грайте 30 хвилин на день і спіть краще.',
    [Language.SpanishMexico]: 'Juega 30 minutos al día y duerme mejor.',
    [Language.Arabic]: 'العب 30 دقيقة يوميًا ونم بشكل أفضل.',
};

export function normalizeWatermarkLanguage(languageCode) {
    const normalized = String(languageCode || '').trim().toLowerCase().replace('_', '-');
    if (normalized in WATERMARK_MAIN_TEXT_BY_LANG) {
        return normalized;
    }

    if (normalized === 'zh' || normalized === 'zh-hans') {
        return Language.ChineseSimplified;
    }

    if (normalized === 'zh-hant' || normalized === 'zh-hk' || normalized === 'zh-mo') {
        return Language.ChineseTraditional;
    }

    const baseLanguage = normalized.split('-')[0];
    if (baseLanguage in WATERMARK_MAIN_TEXT_BY_LANG) {
        return baseLanguage;
    }

    return DEFAULT_WATERMARK_LANGUAGE;
}

export function getWatermarkMainText(languageCode) {
    return WATERMARK_MAIN_TEXT_BY_LANG[normalizeWatermarkLanguage(languageCode)]
        || WATERMARK_MAIN_TEXT_BY_LANG[DEFAULT_WATERMARK_LANGUAGE]
        || '';
}
