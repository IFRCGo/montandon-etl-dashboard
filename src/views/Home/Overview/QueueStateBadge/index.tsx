import {
    ArrowDownLineIcon,
    ArrowUpLineIcon,
    ErrorWarningLineIcon,
    IndeterminateCircleLineIcon,
    SubtractLineIcon,
} from '@ifrc-go/icons';
import { _cs } from '@togglecorp/fujs';

import { type QueueState } from '../utils';

import styles from './styles.module.css';

const STATE_DISPLAY: Record<QueueState, {
    label: string;
    title: string;
    icon: React.ReactNode;
    className: string;
}> = {
    noWorkers: {
        label: 'No workers',
        title: 'No worker is consuming this queue, so nothing here will be processed',
        icon: <ErrorWarningLineIcon />,
        className: styles.critical,
    },
    growing: {
        label: 'Growing',
        title: 'More tasks are arriving than being completed (last 5 min)',
        icon: <ArrowUpLineIcon />,
        className: styles.warning,
    },
    draining: {
        label: 'Draining',
        title: 'Workers are clearing the backlog (last 5 min)',
        icon: <ArrowDownLineIcon />,
        className: styles.good,
    },
    steady: {
        label: 'Steady',
        title: 'Backlog roughly unchanged over the last 5 min',
        icon: <SubtractLineIcon />,
        className: styles.neutral,
    },
    idle: {
        label: 'Idle',
        title: 'Nothing waiting, running or moving',
        icon: <SubtractLineIcon />,
        className: styles.neutral,
    },
    missing: {
        label: 'Not created',
        title: 'The queue does not exist on the broker yet. It is created when a task is first sent or a worker starts',
        icon: <IndeterminateCircleLineIcon />,
        className: styles.neutral,
    },
};

interface Props {
    state: QueueState;
}

function QueueStateBadge(props: Props) {
    const { state } = props;
    const display = STATE_DISPLAY[state];

    return (
        <span
            className={_cs(styles.badge, display.className)}
            title={display.title}
        >
            {display.icon}
            {display.label}
        </span>
    );
}

export default QueueStateBadge;
