/** Built-in resource paths; IDs are the original Unity level IDs. */
export const LEVEL_PATHS: Readonly<Record<number, string>> = {
    1: 'levels/lv_1_c2',
    2: 'levels/lv_2_c2',
    3: 'levels/lv_3_f2',
    4: 'levels/lv_4_c2',
    5: 'levels/lv_5_c2',
    6: 'levels/lv_6_c2',
    7: 'levels/lv_7_c2',
    8: 'levels/lv_8_c2',
    9: 'levels/lv_9_c',
    10: 'levels/lv_10_f',
    11: 'levels/lv_11_c',
    12: 'levels/lv_12_c2',
    13: 'levels/lv_13_c2',
    14: 'levels/lv_14_c2',
    15: 'levels/lv_15_c',
    16: 'levels/lv_16_c',
    17: 'levels/lv_17_c2',
    18: 'levels/lv_18_c2',
    19: 'levels/lv_19_c2',
    20: 'levels/lv_20_c2',
    21: 'levels/lv_21_c',
    22: 'levels/lv_22_c',
    23: 'levels/lv_23_c2',
    24: 'levels/lv_24_f2',
    25: 'levels/lv_25_c2',
    26: 'levels/lv_26_c',
    27: 'levels/lv_27_c',
    28: 'levels/lv_28_c2',
    29: 'levels/lv_29_c2',
    30: 'levels/lv_30_c2',
    31: 'levels/lv_31_c',
    32: 'levels/lv_32_c',
    33: 'levels/lv_33_c2',
    34: 'levels/lv_34_c2',
    35: 'levels/lv_35_c2',
    36: 'levels/lv_36_c',
    37: 'levels/lv_37_c',
    38: 'levels/lv_38_c2',
    39: 'levels/lv_39_c2',
    40: 'levels/lv_40_c2',
    41: 'levels/lv_41_c',
    42: 'levels/lv_42_c',
    43: 'levels/lv_43_c2',
    44: 'levels/lv_44_c2',
    45: 'levels/lv_45_c2',
    46: 'levels/lv_46_c',
    47: 'levels/lv_47_c',
    48: 'levels/lv_48_c2',
    49: 'levels/lv_49_c2',
    50: 'levels/lv_50_c2',
};

export type LevelRequest = { kind: 'inline'; json: unknown } | { kind: 'resource'; path: string };

// Only Creator preview supplies a query. Never let a URL override host data.
export function previewLevelId(search: string, fallback: number): number {
    const values = new URLSearchParams(search).getAll('level');
    return values.length === 1 && Object.prototype.hasOwnProperty.call(LEVEL_PATHS, values[0])
        ? Number(values[0]) : fallback;
}

/** Keep the existing full-JSON override; otherwise use the host ID or Inspector selection. */
export function selectLevel(config: { level?: unknown; levelId?: unknown } | undefined, inspectorId: number): LevelRequest {
    if (config?.level != null) return { kind: 'inline', json: config.level };
    const value = config?.levelId ?? inspectorId;
    const key = typeof value === 'string' ? value.trim() : String(value);
    if (!['number', 'string'].includes(typeof value) || !Object.prototype.hasOwnProperty.call(LEVEL_PATHS, key))
        throw new Error(`关卡选择无效：${String(value)}；levelId 可选 ${Object.keys(LEVEL_PATHS).join('、')}`);
    return { kind: 'resource', path: LEVEL_PATHS[Number(key)] };
}
