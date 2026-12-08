/** Built-in resource paths; IDs are the original Unity level IDs. */
export const LEVEL_PATHS: Readonly<Record<number, string>> = {
    3: 'levels/lv_3_f2',
    24: 'levels/lv_24_f2',
};

export type LevelRequest = { kind: 'inline'; json: unknown } | { kind: 'resource'; path: string };

/** Keep the existing full-JSON override; otherwise use the host ID or Inspector selection. */
export function selectLevel(config: { level?: unknown; levelId?: unknown } | undefined, inspectorId: number): LevelRequest {
    if (config?.level != null) return { kind: 'inline', json: config.level };
    const value = config?.levelId ?? inspectorId;
    const key = typeof value === 'string' ? value.trim() : String(value);
    if (!['number', 'string'].includes(typeof value) || !Object.prototype.hasOwnProperty.call(LEVEL_PATHS, key))
        throw new Error(`关卡选择无效：${String(value)}；levelId 可选 3、24`);
    return { kind: 'resource', path: LEVEL_PATHS[Number(key)] };
}
