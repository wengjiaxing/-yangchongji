/**
 * 养虫记 · 模块接口定义
 * 参考 Scratcher-Clicker 的"接口分离"思想，用我们自己的字段重写。
 * 每个模块只暴露该暴露的能力，调用方依赖接口而非具体实现。
 */

/** 可释放资源的模块 */
export interface IDisposable {
    dispose(): void;
}

/** 事件总线：模块之间靠它通信，互不直接引用 */
export interface IEventBus {
    on<T>(event: string, callback: (data: T) => void, target?: object): void;
    off<T>(event: string, callback: (data: T) => void, target?: object): void;
    emit<T>(event: string, data?: T): void;
}

/** 存档管理 */
export interface ISaveManager extends IDisposable {
    load(): void;
    save(): void;
    /** 读取单个键（带默认值兜底） */
    get<T>(key: string, defaultValue: T): T;
    /** 写入单个键 */
    set<T>(key: string, value: T): void;
    /** 清空存档（调试/重开局用） */
    reset(): void;
}

/** 游戏事件名（统一登记，避免拼写错误） */
export enum GameEvent {
    // 采集与养成
    COLLECT_START   = 'collect_start',    // 进入某个采集点
    COLLECT_REVEAL  = 'collect_reveal',   // 揭晓新虫
    NEW_SPECIES     = 'new_species',      // 图鉴录入新物种
    STAGE_ADVANCE   = 'stage_advance',    // 生命周期推进（卵→幼虫→蛹→成虫）

    // 经济
    COIN_CHANGED    = 'coin_changed',     // 金币变化
    PEN_UPGRADED    = 'pen_upgraded',     // 坑位升级
    PEN_HARVEST     = 'pen_harvest',      // 一键收获

    // 世界
    WEATHER_CHANGED = 'weather_changed',  // 天气切换
    DAY_TICK        = 'day_tick',         // 昼夜推进

    // 社交
    TRADE_DONE      = 'trade_done',       // 好友交换完成

    // UI
    PANEL_OPEN      = 'panel_open',
    PANEL_CLOSE     = 'panel_close',
}
