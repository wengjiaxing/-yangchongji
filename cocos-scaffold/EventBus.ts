/**
 * 养虫记 · 事件总线
 * 借鉴 Scratcher-Clicker 用 EventTarget 做事件总线的思想，独立重写。
 * Cocos Creator 里 EventTarget 来自 'cc'；这里写法保持通用，迁移时改 import 即可。
 */

import { IEventBus } from './interfaces';

/** 轻量事件总线。也可用 Cocos 的 EventTarget 替换内部实现。 */
export class EventBus implements IEventBus {
    private _handlers: Map<string, Array<{ cb: Function; target?: object }>> = new Map();

    on<T>(event: string, callback: (data: T) => void, target?: object): void {
        let list = this._handlers.get(event);
        if (!list) {
            list = [];
            this._handlers.set(event, list);
        }
        list.push({ cb: callback, target });
    }

    off<T>(event: string, callback: (data: T) => void, target?: object): void {
        const list = this._handlers.get(event);
        if (!list) return;
        this._handlers.set(
            event,
            list.filter(h => !(h.cb === callback && h.target === target))
        );
    }

    emit<T>(event: string, data?: T): void {
        const list = this._handlers.get(event);
        if (!list) return;
        // 复制一份再遍历：允许回调里注册/注销监听，不影响本次派发
        [...list].forEach(h => {
            try {
                h.cb.call(h.target ?? null, data);
            } catch (e) {
                console.error(`[EventBus] 处理事件 ${event} 出错:`, e);
            }
        });
    }

    clear(): void {
        this._handlers.clear();
    }
}

/**
 * 用法示例（迁移时）：
 *
 * const bus = new EventBus();
 * // 图鉴模块：只关心"新物种"事件
 * bus.on(NewSpeciesPayload, p => {
 *   codex.record(p.speciesId);
 *   showNewBadge(p.speciesId);
 * });
 * // 采集模块：完成时发事件，完全不知道图鉴模块的存在
 * bus.emit(GameEvent.NEW_SPECIES, { speciesId: 'yudai', rarity: 3 });
 */
export interface NewSpeciesPayload {
    speciesId: string;
    rarity: number;
}
