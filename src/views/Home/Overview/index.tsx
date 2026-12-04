import { useMemo } from 'react';
import {
    gql,
    useQuery,
} from '@apollo/client';
import {
    Container,
    InfoPopup,
    KeyFigure,
    Message,
    Table,
} from '@ifrc-go/ui';
import {
    createElementColumn,
    createNumberColumn,
    createStringColumn,
} from '@ifrc-go/ui/utils';
import { sum } from '@togglecorp/fujs';

import {
    type PipelineSummaryQuery,
    type QueueStatsQuery,
} from '#generated/types/graphql';

import QueueSparkline from './QueueSparkline';
import QueueStateBadge from './QueueStateBadge';
import {
    getNextLoadRun,
    getQueueMeta,
    getQueueState,
    getWaitingChange,
    isLoadPaused,
    MAX_WORKERS_PER_QUEUE,
    type QueueStat,
} from './utils';

import styles from './styles.module.css';

const QUEUE_POLL_INTERVAL = 15 * 1000;
const SUMMARY_POLL_INTERVAL = 60 * 1000;

const QUEUE_STATS = gql`
    query QueueStats {
        queueStats {
            fetchedAt
            windowSeconds
            error
            queues {
                name
                exists
                messagesReady
                messagesUnacknowledged
                consumers
                publishRate
                ackRate
                publishedInWindow
                ackedInWindow
                history {
                    timestamp
                    ready
                    unacknowledged
                    publishRate
                    ackRate
                }
            }
        }
    }
`;

const PIPELINE_SUMMARY = gql`
    query PipelineSummary {
        statusCountExtraction {
            inProgressCount
            failedCount
            onRetryCount
        }
        statusCountTransform {
            inProgressCount
            failedCount
            onRetryCount
        }
        statusSourceCountsPystac {
            source
            pendingCount
            failedCount
        }
    }
`;

const queueKeySelector = (queue: QueueStat) => queue.name;

function formatSigned(value: number) {
    if (value > 0) {
        return `+${value.toLocaleString()}`;
    }
    return value.toLocaleString();
}

// NOTE: Table cells receive `name` (the column id), so the prop is called queueName
function QueueName({ queueName }: { queueName: string }) {
    const meta = getQueueMeta(queueName);
    return (
        <div className={styles.queueName}>
            <span className={styles.label}>{meta.label}</span>
            <span className={styles.description}>{meta.description}</span>
            <code className={styles.rawName}>{queueName}</code>
        </div>
    );
}

function Overview() {
    const {
        data: queueData,
        loading: queueLoading,
        error: queueRequestError,
    } = useQuery<QueueStatsQuery>(QUEUE_STATS, {
        pollInterval: QUEUE_POLL_INTERVAL,
        notifyOnNetworkStatusChange: false,
    });

    const {
        data: summaryData,
    } = useQuery<PipelineSummaryQuery>(PIPELINE_SUMMARY, {
        pollInterval: SUMMARY_POLL_INTERVAL,
    });

    const queueStats = queueData?.queueStats;
    const queues = queueStats?.queues;
    const queueError = queueStats?.error ?? queueRequestError?.message;

    const queueTotals = useMemo(() => {
        if (!queues || queues.length === 0) {
            return undefined;
        }
        const existingQueues = queues.filter((queue) => queue.exists);
        return {
            waiting: sum(queues.map((queue) => queue.messagesReady)),
            withWorkers: sum(queues.map((queue) => queue.messagesUnacknowledged)),
            completed: sum(queues.map((queue) => queue.ackedInWindow)),
            waitingChange: sum(queues.map(getWaitingChange)),
            queuesWithoutWorkers: existingQueues.filter((queue) => queue.consumers === 0),
        };
    }, [queues]);

    const pipelineTotals = useMemo(() => {
        if (!summaryData) {
            return undefined;
        }
        const extraction = summaryData.statusCountExtraction[0];
        const transform = summaryData.statusCountTransform[0];
        const load = summaryData.statusSourceCountsPystac;
        return {
            running: (extraction?.inProgressCount ?? 0) + (transform?.inProgressCount ?? 0),
            onRetry: (extraction?.onRetryCount ?? 0) + (transform?.onRetryCount ?? 0),
            failed: (extraction?.failedCount ?? 0)
                + (transform?.failedCount ?? 0)
                + sum(load.map((item) => item.failedCount)),
            waitingForLoad: sum(load.map((item) => item.pendingCount)),
        };
    }, [summaryData]);

    const fetchedAt = queueStats?.fetchedAt ? new Date(queueStats.fetchedAt) : undefined;
    const loadReference = fetchedAt ?? new Date();
    const nextLoadRun = getNextLoadRun(loadReference);
    const loadPaused = isLoadPaused(loadReference);

    const columns = useMemo(() => ([
        createElementColumn<QueueStat, string, { queueName: string }>(
            'name',
            'Queue',
            QueueName,
            (_, queue) => ({ queueName: queue.name }),
            { columnClassName: styles.queueColumn },
        ),
        createElementColumn<QueueStat, string, { state: ReturnType<typeof getQueueState> }>(
            'state',
            'Status',
            QueueStateBadge,
            (_, queue) => ({ state: getQueueState(queue) }),
        ),
        createNumberColumn<QueueStat, string>(
            'messagesReady',
            'Waiting',
            (queue) => queue.messagesReady,
        ),
        createNumberColumn<QueueStat, string>(
            'messagesUnacknowledged',
            'With workers',
            (queue) => queue.messagesUnacknowledged,
        ),
        createStringColumn<QueueStat, string>(
            'consumers',
            'Workers',
            (queue) => (queue.exists ? `${queue.consumers} of ${MAX_WORKERS_PER_QUEUE}` : '-'),
        ),
        createStringColumn<QueueStat, string>(
            'window',
            'Last 5 min',
            (queue) => (queue.exists
                ? `${queue.publishedInWindow.toLocaleString()} in · ${queue.ackedInWindow.toLocaleString()} done`
                : '-'),
        ),
        createElementColumn<QueueStat, string, { history: QueueStat['history'] }>(
            'history',
            'Waiting, last 5 min',
            QueueSparkline,
            (_, queue) => ({ history: queue.history }),
        ),
    ]), []);

    return (
        <div className={styles.overview}>
            <div className={styles.healthStrip}>
                <KeyFigure
                    className={styles.keyFigure}
                    value={queueTotals?.waiting}
                    label="Waiting in queues"
                    description={queueTotals && `${formatSigned(queueTotals.waitingChange)} in last 5 min`}
                    info={<InfoPopup description="Tasks sitting in RabbitMQ queues that no worker has picked up yet" />}
                />
                <KeyFigure
                    className={styles.keyFigure}
                    value={queueTotals?.withWorkers}
                    label="With workers"
                    info={<InfoPopup description="Tasks a worker has picked up and is running (or has reserved to run next)" />}
                />
                <KeyFigure
                    className={styles.keyFigure}
                    value={queueTotals?.completed}
                    label="Tasks completed, last 5 min"
                />
                <KeyFigure
                    className={styles.keyFigure}
                    value={queueTotals?.queuesWithoutWorkers.length}
                    label="Queues without workers"
                    description={queueTotals && queueTotals.queuesWithoutWorkers.length > 0
                        ? queueTotals.queuesWithoutWorkers
                            .map((queue) => getQueueMeta(queue.name).label)
                            .join(', ')
                        : undefined}
                    info={<InfoPopup description="Tasks in these queues will not be processed until a worker starts" />}
                />
                <KeyFigure
                    className={styles.keyFigure}
                    value={pipelineTotals?.running}
                    label="ETL records running"
                    info={<InfoPopup description="Extraction and transform records with status In progress in the database. This is not the same as tasks with workers: a record can stay In progress if its worker crashed" />}
                />
                <KeyFigure
                    className={styles.keyFigure}
                    value={pipelineTotals?.onRetry}
                    label="ETL records on retry"
                    info={<InfoPopup description="Extraction and transform records waiting to be retried" />}
                />
                <KeyFigure
                    className={styles.keyFigure}
                    value={pipelineTotals?.waitingForLoad}
                    label="Items waiting for STAC load"
                    description={loadPaused
                        ? `Load paused for DB maintenance, resumes ${nextLoadRun.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : `Next load run ${nextLoadRun.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                    info={<InfoPopup description="STAC items pending load. The load runs every 20 minutes (up to 10,000 items per run) and pauses 01:00 to 02:59 UTC. Items rejected with a server error stay pending and are retried" />}
                />
                <KeyFigure
                    className={styles.keyFigure}
                    value={pipelineTotals?.failed}
                    label="Failed records"
                    info={<InfoPopup description="Failed extraction, transform and load records currently in the database. Old successful load rows are cleaned up daily, so this is not a full history" />}
                />
            </div>
            <Container
                className={styles.queues}
                heading="Queues"
                headerDescription={(
                    <div className={styles.queuesDescription}>
                        <span>
                            Live RabbitMQ queues. Waiting: not picked up yet.
                            With workers: picked up and running.
                            Workers scale automatically, up to
                            {` ${MAX_WORKERS_PER_QUEUE} `}
                            per queue.
                        </span>
                        {fetchedAt && (
                            <span className={styles.updatedAt}>
                                {`Updated ${fetchedAt.toLocaleTimeString()} · refreshes every ${QUEUE_POLL_INTERVAL / 1000}s`}
                            </span>
                        )}
                    </div>
                )}
                withHeaderBorder
            >
                {queueError ? (
                    <Message
                        variant="error"
                        title="Could not load queue stats"
                        description={queueError}
                    />
                ) : (
                    <Table
                        className={styles.queueTable}
                        columns={columns}
                        data={queues}
                        keySelector={queueKeySelector}
                        pending={queueLoading && !queueData}
                        filtered={false}
                    />
                )}
            </Container>
        </div>
    );
}

export default Overview;
