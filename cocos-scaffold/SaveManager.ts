/**
 * 养虫记 · 存档管理
 * 借鉴 Scratcher-Clicker 的"存档 + 默认值兜底 + dispose 时自动保存"思想。
 * 迁移到微信小游戏时，把 sys.localStorage 换成 wx.getStorageSync / wx.setStorageSync 即可。
 */

import { sys } from 'cc'; // Cocos Creator 的本地存储；微信小游戏迁移时替换
import { ISaveManager } from './interfaces';
import { GameData, SaveData, DEFAULT_SAVE_DATA, freshData } from './GameData';

const SAVE_KEY = 'yangchongji_save_v4';
const MIGRATION_KEY = 'yangchongji_save_version';
const CURRENT_VERSION = 4;

export class SaveManager implements ISaveManager {
    load(): void {
        const raw = sys.localStorage.getItem(SAVE_KEY);
        if (!raw) {
            console.log('[SaveManager] 没有存档，使用新档。');
            GameData.instance.deserialize(freshData());
            return;
        }

        try {
            const parsed = JSON.parse(raw) as Partial<SaveData>;
            // 版本迁移钩子：以后 v4→v5 在这里加转换逻辑
            this.migrate(parsed);
            // 默认值兜底：旧档缺字段自动补齐
            GameData.instance.deserialize({ ...DEFAULT_SAVE_DATA, ...parsed });
            console.log('[SaveManager] 存档已加载。');
        } catch (e) {
            // 存档损坏不崩溃，重开新档（灰盒现在遇到坏档会直接白屏）
            console.error('[SaveManager] 存档损坏，重置为新档。', e);
            GameData.instance.deserialize(freshData());
        }
    }

    save(): void {
        const data = GameData.instance.serialize();
        sys.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
        sys.localStorage.setItem(MIGRATION_KEY, String(CURRENT_VERSION));
    }

    get<T>(key: string, defaultValue: T): T {
        const raw = sys.localStorage.getItem(key);
        if (raw == null) return defaultValue;
        try { return JSON.parse(raw) as T; }
        catch { return defaultValue; }
    }

    set<T>(key: string, value: T): void {
        sys.localStorage.setItem(key, JSON.stringify(value));
    }

    reset(): void {
        sys.localStorage.removeItem(SAVE_KEY);
        GameData.instance.deserialize(freshData());
        this.save();
    }

    /** 预留：离线收益（微信小游戏常见，回来领奖励/看广告翻倍） */
    getOfflineEarnings(): number {
        const last = GameData.instance.data.lastSaveTimestamp;
        if (!last) return 0;
        const elapsedSec = Math.max(0, (Date.now() - last) / 1000);
        // 示例：每秒 0.5 金币，最多累计 8 小时。Rate 以后从 CONFIG 读
        const rate = 0.5;
        const capSec = 8 * 3600;
        return Math.floor(Math.min(elapsedSec, capSec) * rate);
    }

    /** 版本迁移：目前只有 v4，留空壳等以后用 */
    private migrate(data: Partial<SaveData>): void {
        const ver = Number(sys.localStorage.getItem(MIGRATION_KEY) || 0);
        if (ver === CURRENT_VERSION) return;
        // 示例（以后 v5 加字段时）：
        // if (ver < 5 && (data as any).farm == null) { (data as any).farm = [makePen()]; }
    }

    /** 退出/切后台时自动保存 */
    dispose(): void {
        this.save();
    }
}
