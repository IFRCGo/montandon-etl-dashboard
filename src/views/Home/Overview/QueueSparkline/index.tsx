import {
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    YAxis,
} from 'recharts';

import { type QueueStat } from '../utils';

import styles from './styles.module.css';

type Sample = QueueStat['history'][number];

interface SparklineTooltipProps {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: unknown }>;
}

function SparklineTooltip(props: SparklineTooltipProps) {
    const {
        active,
        payload,
    } = props;
    const sample = payload?.[0]?.payload as Sample | undefined;
    if (!active || !sample) {
        return null;
    }
    return (
        <div className={styles.tooltip}>
            <div className={styles.time}>
                {new Date(sample.timestamp).toLocaleTimeString()}
            </div>
            <div>
                {`${sample.ready.toLocaleString()} waiting`}
            </div>
            <div>
                {`${sample.unacknowledged.toLocaleString()} with workers`}
            </div>
        </div>
    );
}

interface Props {
    history: QueueStat['history'];
}

function QueueSparkline(props: Props) {
    const { history } = props;

    if (history.length < 2) {
        return <span className={styles.empty}>No data</span>;
    }

    return (
        <div className={styles.sparkline}>
            <ResponsiveContainer width="100%" height="100%">
                <LineChart
                    data={history}
                    margin={{
                        top: 4,
                        right: 4,
                        bottom: 4,
                        left: 4,
                    }}
                >
                    <YAxis hide domain={[0, 'auto']} />
                    <Tooltip
                        content={SparklineTooltip}
                        cursor={{ stroke: 'var(--go-ui-color-gray-40)' }}
                        isAnimationActive={false}
                    />
                    <Line
                        dataKey="ready"
                        type="monotone"
                        stroke="var(--go-ui-color-primary-blue)"
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4 }}
                        isAnimationActive={false}
                    />
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}

export default QueueSparkline;
