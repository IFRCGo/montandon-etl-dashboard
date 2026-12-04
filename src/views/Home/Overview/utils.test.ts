import {
    describe,
    expect,
    test,
} from 'vitest';

import {
    getNextLoadRun,
    getQueueState,
    type QueueStat,
} from './utils';

function sample(ready: number) {
    return {
        timestamp: '2026-11-27T10:00:00Z',
        ready,
        unacknowledged: 0,
        publishRate: null,
        ackRate: null,
    };
}

function queue(overrides: Partial<QueueStat>): QueueStat {
    return {
        name: 'extraction',
        exists: true,
        messagesReady: 100,
        messagesUnacknowledged: 2,
        consumers: 1,
        publishRate: 0,
        ackRate: 0,
        publishedInWindow: 10,
        ackedInWindow: 10,
        history: [sample(100), sample(100)],
        ...overrides,
    };
}

describe('getQueueState', () => {
    test('missing and no workers take priority', () => {
        expect(getQueueState(queue({ exists: false }))).toBe('missing');
        expect(getQueueState(queue({ consumers: 0 }))).toBe('noWorkers');
    });

    test('idle when nothing is waiting or moving', () => {
        expect(getQueueState(queue({
            messagesReady: 0,
            messagesUnacknowledged: 0,
            publishedInWindow: 0,
            ackedInWindow: 0,
            history: [sample(0), sample(0)],
        }))).toBe('idle');
    });

    test('trend ignores small changes', () => {
        expect(getQueueState(queue({ history: [sample(100), sample(108)] }))).toBe('steady');
        expect(getQueueState(queue({ history: [sample(100), sample(150)] }))).toBe('growing');
        expect(getQueueState(queue({ history: [sample(100), sample(50)] }))).toBe('draining');
        // 5% of a large backlog
        expect(getQueueState(queue({ history: [sample(20000), sample(20500)] }))).toBe('steady');
    });
});

describe('getNextLoadRun', () => {
    const next = (iso: string) => getNextLoadRun(new Date(iso)).toISOString();

    test('runs every 20 minutes', () => {
        expect(next('2026-11-27T10:05:30Z')).toBe('2026-11-27T10:20:00.000Z');
        expect(next('2026-11-27T10:20:00Z')).toBe('2026-11-27T10:40:00.000Z');
        expect(next('2026-11-27T10:59:00Z')).toBe('2026-11-27T11:00:00.000Z');
    });

    test('skips the 01:00-02:59 UTC maintenance window', () => {
        expect(next('2026-11-27T00:45:00Z')).toBe('2026-11-27T03:00:00.000Z');
        expect(next('2026-11-27T01:30:00Z')).toBe('2026-11-27T03:00:00.000Z');
        expect(next('2026-11-27T00:30:00Z')).toBe('2026-11-27T00:40:00.000Z');
    });
});
