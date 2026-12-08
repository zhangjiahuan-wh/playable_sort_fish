/** Fish-specific HUD labels; Bus UI text is loaded from resources/bus-ui/texts.json. */
export const TEXTS: Record<string, Record<string, string>> = {
  "level": {
    "en": "Level {n}",
    "ru": "Уровень {n}",
    "pt": "Nível {n}",
    "ja": "レベル {n}",
    "ko": "레벨 {n}",
    "es": "Nivel {n}",
    "de": "Level {n}",
    "fr": "Niveau {n}",
    "it": "Livello {n}",
    "id": "Level {n}",
    "hi": "लेवल {n}",
    "vi": "Màn {n}",
    "th": "ด่าน {n}",
    "tr": "Seviye {n}",
    "zh-tw": "第 {n} 關",
    "zh-cn": "第 {n} 关",
    "cs": "Úroveň {n}",
    "da": "Bane {n}",
    "el": "Επίπεδο {n}",
    "fi": "Taso {n}",
    "he": "שלב {n}",
    "hu": "{n}. szint",
    "is": "Borð {n}",
    "ms": "Tahap {n}",
    "nl": "Level {n}",
    "no": "Nivå {n}",
    "pl": "Poziom {n}",
    "ro": "Nivelul {n}",
    "sv": "Nivå {n}",
    "tl": "Antas {n}",
    "uk": "Рівень {n}",
    "es-mx": "Nivel {n}",
    "ar": "المستوى {n}"
  },
  "hard": {
    "en": "Hard",
    "ru": "Сложно",
    "pt": "Difícil",
    "ja": "難しい",
    "ko": "어려움",
    "es": "Difícil",
    "de": "Schwer",
    "fr": "Difficile",
    "it": "Difficile",
    "id": "Sulit",
    "hi": "कठिन",
    "vi": "Khó",
    "th": "ยาก",
    "tr": "Zor",
    "zh-tw": "困難",
    "zh-cn": "困难",
    "cs": "Těžké",
    "da": "Svær",
    "el": "Δύσκολο",
    "fi": "Vaikea",
    "he": "קשה",
    "hu": "Nehéz",
    "is": "Erfitt",
    "ms": "Sukar",
    "nl": "Moeilijk",
    "no": "Vanskelig",
    "pl": "Trudny",
    "ro": "Dificil",
    "sv": "Svår",
    "tl": "Mahirap",
    "uk": "Складно",
    "es-mx": "Difícil",
    "ar": "صعب"
  },
  "timeout": {
    "en": "TIME IS UP",
    "ru": "ВРЕМЯ ВЫШЛО",
    "pt": "O TEMPO ACABOU",
    "ja": "時間切れ",
    "ko": "시간 종료",
    "es": "SE ACABÓ EL TIEMPO",
    "de": "ZEIT ABGELAUFEN",
    "fr": "TEMPS ÉCOULÉ",
    "it": "TEMPO SCADUTO",
    "id": "WAKTU HABIS",
    "hi": "समय समाप्त",
    "vi": "HẾT GIỜ",
    "th": "หมดเวลา",
    "tr": "SÜRE DOLDU",
    "zh-tw": "時間到",
    "zh-cn": "时间到",
    "cs": "ČAS VYPRŠEL",
    "da": "TIDEN ER GÅET",
    "el": "ΤΕΛΟΣ ΧΡΟΝΟΥ",
    "fi": "AIKA LOPPUI",
    "he": "הזמן נגמר",
    "hu": "LEJÁRT AZ IDŐ",
    "is": "TÍMINN ER ÚTRUNNINN",
    "ms": "MASA TAMAT",
    "nl": "TIJD IS OM",
    "no": "TIDEN ER UTE",
    "pl": "CZAS MINĄŁ",
    "ro": "TIMPUL A EXPIRAT",
    "sv": "TIDEN ÄR UTE",
    "tl": "UBOS NA ANG ORAS",
    "uk": "ЧАС ВИЙШОВ",
    "es-mx": "SE ACABÓ EL TIEMPO",
    "ar": "انتهى الوقت"
  },
  "deadlock": {
    "en": "NO MORE MOVES",
    "ru": "НЕТ ДОСТУПНЫХ ХОДОВ",
    "pt": "SEM MOVIMENTOS",
    "ja": "動かせる魚がいません",
    "ko": "이동할 수 없어요",
    "es": "NO QUEDAN MOVIMIENTOS",
    "de": "KEINE ZÜGE MEHR",
    "fr": "PLUS DE COUPS",
    "it": "NESSUNA MOSSA",
    "id": "TIDAK ADA LANGKAH",
    "hi": "कोई चाल नहीं बची",
    "vi": "KHÔNG CÒN NƯỚC ĐI",
    "th": "ไม่มีตาเดินเหลือ",
    "tr": "HAMLE KALMADI",
    "zh-tw": "無法繼續移動",
    "zh-cn": "无法继续移动",
    "cs": "ŽÁDNÉ DALŠÍ TAHY",
    "da": "INGEN FLERE TRÆK",
    "el": "ΔΕΝ ΥΠΑΡΧΟΥΝ ΚΙΝΗΣΕΙΣ",
    "fi": "EI SIIRTOJA JÄLJELLÄ",
    "he": "אין עוד מהלכים",
    "hu": "NINCS TÖBB LÉPÉS",
    "is": "ENGAR FLEIRI FÆRSLUR",
    "ms": "TIADA LANGKAH LAGI",
    "nl": "GEEN ZETTEN MEER",
    "no": "INGEN FLERE TREKK",
    "pl": "BRAK RUCHÓW",
    "ro": "NU MAI SUNT MUTĂRI",
    "sv": "INGA DRAG KVAR",
    "tl": "WALA NANG GALAW",
    "uk": "НЕМАЄ ДОСТУПНИХ ХОДІВ",
    "es-mx": "NO QUEDAN MOVIMIENTOS",
    "ar": "لا توجد حركات متبقية"
  }
};
export type TextOverrides = Record<string, Record<string, string>>;
export const LANGUAGES = Object.keys(TEXTS.level);
export function resolveLanguage(language: unknown): string {
    const code = typeof language === 'string' ? language.trim().toLowerCase().replace(/_/g, '-').split(/-u-|-x-/)[0] : '';
    if (LANGUAGES.includes(code)) return code;
    const parts = code.split('-');
    let base = parts[0];
    if (base === 'zh') return parts.includes('hant') ? 'zh-tw' : parts.includes('hans') ? 'zh-cn'
        : parts.some(p => ['tw', 'hk', 'mo'].includes(p)) ? 'zh-tw' : 'zh-cn';
    const aliases: Record<string,string> = {iw:'he', in:'id', fil:'tl', nb:'no', nn:'no'};
    base = aliases[base] || base;
    return LANGUAGES.includes(base) ? base : 'en';
}
// Bus accepts both ISO language codes and its Language enum field names.
const LANGUAGE_NAMES = ['English','Russian','Portuguese','Japanese','Korean','Spanish','German','French','Italian','Indonesian','Hindi','Vietnamese','Thai','Turkish','ChineseTraditional','ChineseSimplified','Czech','Danish','Greek','Finnish','Hebrew','Hungarian','Icelandic','Malay','Dutch','Norwegian','Polish','Romanian','Swedish','Filipino','Ukrainian','SpanishMexico','Arabic'];
export class Localization {
    readonly language: string;
    readonly direction: 'rtl' | 'ltr';
    private texts: TextOverrides = {};
    constructor(language: unknown, private readonly overrides?: TextOverrides) {
        this.language = resolveLanguage(language);
        this.direction = ['ar','he'].includes(this.language) ? 'rtl' : 'ltr';
        this.setTexts({});
    }
    setTexts(busTexts: TextOverrides, ctaText?: string): void {
        this.texts = Object.fromEntries(Object.entries({...TEXTS, ...busTexts}).map(([key, values]) => [key, {...values}]));
        if (ctaText && this.texts.play_more) this.texts.play_more.en = ctaText;
        for (const [key, values] of Object.entries(this.overrides || {})) {
            if (!this.texts[key]) continue;
            for (const [language, value] of Object.entries(values || {})) {
                const index = LANGUAGE_NAMES.indexOf(language);
                this.texts[key][index < 0 ? language : LANGUAGES[index]] = value;
            }
        }
    }
    text(key: string, n?: number): string {
        const values = this.texts[key];
        const value = values?.[this.language] || values?.en || key;
        return typeof value === 'string' ? value.replace('{n}', String(n ?? '')) : key;
    }
}
