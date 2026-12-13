/**
 * 养虫记 · 游戏数据模型（单例）
 * 借鉴 Scratcher-Clicker 的"单例 + 默认值兜底 + serialize/deserialize"思想。
 * 字段完全来自灰盒原型的 S 状态对象，保证迁移时数据能对上。
 */

/** 坑位：固定资产，虫是可换的住客；等级属于坑，不属于虫 */
export interface Pen {
    id: string | null;   // 虫种 id，null 表示空坑
    level: number;       // 坑位等级 1~10
    at: number;          // 本次放养起始时间戳
}

/** 存档数据结构 —— 对应灰盒 index.html 里的 S */
export interface SaveData {
    region: string | null;          // 初始选择的地点 id
    coin: number;                   // 金币
    codex: Record<string, boolean>; // 图鉴： speciesId -> 是否已收集
    farm: Pen[];                    // 坑位列表
    slots: number;                  // 已解锁坑位数
    newIds: string[];               // 标记"新"的物种，图鉴红点用
    unlocked: Record<string, boolean>; // 解锁的采集点
    pending: unknown;               // 待处理的交互（交换/揭晓）
    timeBase: number;               // 昼夜计算基准时间
    weather: string;                // 当前天气 id
    weatherEnd: number;             // 天气结束时间戳
    lastSaveTimestamp: number;      // 上次存档时间（算离线收益用）
}

/** 默认值 —— 对应灰盒的 fresh() */
export const DEFAULT_SAVE_DATA: Readonly<SaveData> = {
    region: null,
    coin: 60,
    codex: {},
    farm: [makePen(), makePen()],
    slots: 2,
    newIds: [],
    unlocked: { chitang: false, guanmu: false },
    pending: null,
    timeBase: 0,          // 实际用 Date.now()，见 freshData()
    weather: 'sun',
    weatherEnd: 0,
    lastSaveTimestamp: 0,
};

function makePen(): Pen {
    return { id: null, level: 1, at: 0 };
}

/** 生成一份全新存档（timeBase 用当前时间） */
export function freshData(): SaveData {
    return {
        ...DEFAULT_SAVE_DATA,
        farm: [makePen(), makePen()],  // 避免数组引用共享
        timeBase: Date.now(),
    };
}

/** 单例数据容器 */
export class GameData {
    private static _instance: GameData | null = null;
    static get instance(): GameData {
        if (!this._instance) this._instance = new GameData();
        return this._instance;
    }

    private _data: SaveData = freshData();

    get data(): Readonly<SaveData> { return this._data; }

    // 常用字段的快捷 getter
    get coin(): number { return this._data.coin; }
    get region(): string | null { return this._data.region; }
    get farm(): Pen[] { return this._data.farm; }

    addCoins(amount: number): void {
        this._data.coin = Math.max(0, this._data.coin + amount);
    }

    /** 花钱：钱不够返回 false，不扣款 */
    trySpendCoins(amount: number): boolean {
        if (this._data.coin < amount) return false;
        this._data.coin -= amount;
        return true;
    }

    /** 录入图鉴：返回是否首次收集 */
    recordSpecies(speciesId: string): boolean {
        if (this._data.codex[speciesId]) return false;
        this._data.codex[speciesId] = true;
        this._data.newIds.push(speciesId);
        return true;
    }

    serialize(): SaveData {
        return { ...this._data, lastSaveTimestamp: Date.now() };
    }

    /**
     * 反序列化：用默认值兜底，旧存档缺字段也不会崩。
     * 这是相比灰盒直接 JSON.parse 的关键改进。
     */
    deserialize(raw: Partial<SaveData>): void {
        this._data = {
            ...DEFAULT_SAVE_DATA,
            ...raw,
            // 嵌套对象单独兜底，防止旧存档这些字段是 undefined
            codex: raw.codex ?? {},
            farm: raw.farm?.length ? raw.farm : [makePen(), makePen()],
            unlocked: raw.unlocked ?? { chitang: false, guanmu: false },
            newIds: raw.newIds ?? [],
        };
    }
}
