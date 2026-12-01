/**
 * Probe Results
 *
 * Labels failed/offline probe results and decides which results count against the target.
 */

import { FailureSource, MeasurementResponse as Measurement, MeasurementType, TestResult } from 'globalping';
import { TestHistoryEntry } from '../types/measurement';

const FAILURE_SOURCE_LABELS: Record<FailureSource, string> = {
	target: 'Target error',
	resolver: 'Resolver error',
	internal: 'Internal error'
};

type ProbeResultsOutcome = 'success' | 'partial' | 'failed' | 'unmeasured';

export interface ProbeResultsSummary {
	outcome: ProbeResultsOutcome;
	succeeded: number;
	failed: number;
	counted: number;
	/** e.g. "2 excluded (Internal error: 1, Probe offline: 1)", empty when nothing was excluded */
	excludedText: string;
}

/**
 * Label for a result that did not finish
 */
export function getResultStatusLabel(result: TestResult): string {
	if (result.status === 'offline') {
		return 'Probe offline';
	}

	const label = result.status === 'failed' && result.failureSource && FAILURE_SOURCE_LABELS[result.failureSource];
	return label || 'Error';
}

/**
 * Internal failures, offline probes and resolver failures outside DNS measurements do not count against the target
 */
function countsAgainstTarget(result: TestResult, type: MeasurementType): boolean {
	if (result.status === 'failed') {
		return result.failureSource !== 'internal' && (result.failureSource !== 'resolver' || type === 'dns');
	}

	return result.status !== 'offline';
}

function getOutcome(succeeded: number, failed: number, excludedCount: number): ProbeResultsOutcome {
	if (succeeded + failed === 0 && excludedCount > 0) {
		return 'unmeasured';
	}

	if (failed === 0) {
		return 'success';
	}

	return succeeded > 0 ? 'partial' : 'failed';
}

export function summarizeProbeResults(measurement: Measurement): ProbeResultsSummary {
	let succeeded = 0;
	let failed = 0;
	const excludedByLabel = new Map<string, number>();

	for (const { result } of measurement.results) {
		if (result.status === 'finished') {
			succeeded++;
		} else if (countsAgainstTarget(result, measurement.type)) {
			failed++;
		} else {
			const label = getResultStatusLabel(result);
			excludedByLabel.set(label, (excludedByLabel.get(label) ?? 0) + 1);
		}
	}

	const counted = succeeded + failed;
	const excludedCount = measurement.results.length - counted;
	const breakdown = [...excludedByLabel].map(([label, count]) => `${label}: ${count}`).join(', ');

	return {
		outcome: getOutcome(succeeded, failed, excludedCount),
		succeeded,
		failed,
		counted,
		excludedText: excludedCount > 0 ? `${excludedCount} excluded (${breakdown})` : ''
	};
}

/** A run where no probe counts against the target stays on the failure path */
export function getTestStatus(summary: ProbeResultsSummary): TestHistoryEntry['status'] {
	return summary.outcome === 'unmeasured' ? 'failed' : summary.outcome;
}

/** The status with its excluded probes, or why the target could not be measured */
export function describeStatus(status: string, summary: ProbeResultsSummary): string {
	if (summary.outcome === 'unmeasured') {
		return `Could not be measured: ${summary.excludedText}`;
	}

	return summary.excludedText ? `${status}, ${summary.excludedText}` : status;
}
