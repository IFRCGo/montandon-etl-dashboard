import { type QueueStatsQuery } from '#generated/types/graphql';

export type QueueStat = QueueStatsQuery['queueStats']['queues'][number];

interface QueueMeta {
    label: string;
    description: string;
}

// NOTE: Keep in sync with CeleryQueue in montandon-etl/main/celery.py
const QUEUE_META: Record<string, QueueMeta> = {
    default: {
        label: 'Scheduler & STAC load',
        description: 'Scheduled triggers, loading items into STAC and maintenance tasks',
    },
    extraction: {
        label: 'Fetch: shared sources',
        description: 'Fetches raw data for most sources (GDACS, GLIDE, EM-DAT, IFRC, CEMS, ...)',
    },
    transform: {
        label: 'Transform to STAC',
        description: 'Converts fetched data into Monty STAC items',
    },
    'usgs-extraction': {
        label: 'Fetch: USGS',
        description: 'Fetches USGS ShakeMaps data',
    },
    'pdc-extraction': {
        label: 'Fetch: PDC',
        description: 'Fetches PDC hazards and exposures',
    },
};

export function getQueueMeta(name: string): QueueMeta {
    return QUEUE_META[name] ?? {
        label: name,
        description: 'Queue not described in the dashboard yet',
    };
}

// NOTE: Keep in sync with KEDA maxReplicaCount in montandon-etl/helm/values.yaml
export const MAX_WORKERS_PER_QUEUE = 8;

export type QueueState = 'missing' | 'noWorkers' | 'growing' | 'draining' | 'steady' | 'idle';

export function getQueueState(queue: QueueStat): QueueState {
    if (!queue.exists) {
        return 'missing';
    }
    if (queue.consumers === 0) {
        return 'noWorkers';
    }
    const isQuiet = queue.messagesReady === 0
        && queue.messagesUnacknowledged === 0
        && queue.publishedInWindow === 0
        && queue.ackedInWindow === 0;
    if (isQuiet) {
        return 'idle';
    }

    const first = queue.history[0];
    const last = queue.history[queue.history.length - 1];
    if (!first || !last) {
        return 'steady';
    }
    const change = last.ready - first.ready;
    // Ignore small fluctuations: 10 messages or 5% of the starting backlog
    const threshold = Math.max(10, first.ready * 0.05);
    if (change > threshold) {
        return 'growing';
    }
    if (change < -threshold) {
        return 'draining';
    }
    return 'steady';
}

export function getWaitingChange(queue: QueueStat): number {
    const first = queue.history[0];
    const last = queue.history[queue.history.length - 1];
    if (!first || !last) {
        return 0;
    }
    return last.ready - first.ready;
}

const LOAD_RUN_EVERY_MINUTES = 20;
// The load does not run between 01:00 and 02:59 UTC, while the STAC database is under maintenance
const LOAD_PAUSED_UTC_HOURS = [1, 2];

// NOTE: Keep in sync with load_data_to_stac in montandon-etl/main/cronjobs.py
export function getNextLoadRun(now: Date): Date {
    const next = new Date(now);
    next.setUTCSeconds(0, 0);
    next.setUTCMinutes(
        Math.floor(next.getUTCMinutes() / LOAD_RUN_EVERY_MINUTES) * LOAD_RUN_EVERY_MINUTES
            + LOAD_RUN_EVERY_MINUTES,
    );
    while (LOAD_PAUSED_UTC_HOURS.includes(next.getUTCHours())) {
        next.setUTCMinutes(next.getUTCMinutes() + LOAD_RUN_EVERY_MINUTES);
    }
    return next;
}

export function isLoadPaused(now: Date): boolean {
    return LOAD_PAUSED_UTC_HOURS.includes(now.getUTCHours());
}
