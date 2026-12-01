/**
 * Status Bar Manager
 * 
 * Manages the status bar indicator showing last test status.
 */

import * as vscode from 'vscode';
import { MeasurementResponse as Measurement, FinishedPingTestResult, FinishedDnsTestResult, FinishedHttpTestResult, FinishedTracerouteTestResult, FinishedMtrTestResult } from 'globalping';
import { COMMANDS } from '../constants';
import { ProbeResultsSummary, describeStatus, summarizeProbeResults } from '../utils/probeResults';

export class StatusBarManager {
	private statusBarItem: vscode.StatusBarItem;
	private lastMeasurement: Measurement | null = null;

	constructor() {
		this.statusBarItem = vscode.window.createStatusBarItem(
			vscode.StatusBarAlignment.Left,
			100
		);
		this.statusBarItem.command = COMMANDS.OPEN_LAST_RESULT;
		this.updateIdle();
		this.statusBarItem.show();
	}

	/**
	 * Update status bar for idle state
	 */
	public updateIdle(): void {
		this.statusBarItem.text = '$(globe) Globalping';
		this.statusBarItem.tooltip = 'Click to run a new test';
		this.statusBarItem.command = COMMANDS.RUN_NEW_TEST;
		this.statusBarItem.backgroundColor = undefined;
	}

	/**
	 * Update status bar for running state
	 */
	public updateRunning(target: string): void {
		this.statusBarItem.text = '$(sync~spin) Globalping: Testing...';
		this.statusBarItem.tooltip = `Testing ${target}`;
		this.statusBarItem.command = undefined;
		this.statusBarItem.backgroundColor = undefined;
	}

	/**
	 * Update status bar for completed test
	 */
	public updateCompleted(measurement: Measurement): void {
		this.lastMeasurement = measurement;

		const summary = summarizeProbeResults(measurement);

		// Generate test-specific status text
		const statusText = this.generateStatusText(measurement, summary);
		const tooltip = this.generateTooltip(measurement, summary);

		this.statusBarItem.text = statusText;
		this.statusBarItem.tooltip = tooltip;

		// Set background color based on status
		if (summary.outcome === 'success') {
			this.statusBarItem.backgroundColor = undefined;
		} else if (summary.outcome === 'partial') {
			this.statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
		} else {
			this.statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
		}

		this.statusBarItem.command = COMMANDS.SHOW_OUTPUT_CHANNEL;
	}

	/**
	 * Generate test-specific status text
	 */
	private generateStatusText(measurement: Measurement, summary: ProbeResultsSummary): string {
		const icon = summary.outcome === 'success' ? '$(check)' : summary.outcome === 'partial' ? '$(warning)' : '$(error)';
		const type = measurement.type.toUpperCase();

		switch (measurement.type) {
			case 'ping':
				return this.generatePingStatus(measurement, summary, icon);
			case 'dns':
				return this.generateDnsStatus(measurement, summary, icon);
			case 'http':
				return this.generateHttpStatus(measurement, summary, icon);
			case 'traceroute':
			case 'mtr':
				return this.generateTracerouteStatus(measurement, summary, icon);
			default:
				return `${icon} ${type}: ${summary.succeeded}/${summary.counted} OK`;
		}
	}

	private describeNoSuccess(summary: ProbeResultsSummary): string {
		return summary.outcome === 'unmeasured' ? 'Not measured' : 'All failed';
	}

	private generatePingStatus(measurement: Measurement, summary: ProbeResultsSummary, icon: string): string {
		if (summary.succeeded === 0) {
			return `${icon} Ping: ${this.describeNoSuccess(summary)}`;
		}

		// Add defensive checks for results array
		if (!measurement.results || !Array.isArray(measurement.results) || measurement.results.length === 0) {
			return `${icon} Ping: ${summary.succeeded}/${summary.counted} OK`;
		}

		const results = measurement.results.filter(r => r.result.status === 'finished');

		const avgLatencies = results
			.map(r => (r.result as FinishedPingTestResult).stats?.avg)
			.filter((avg): avg is number => avg !== null && avg !== undefined);

		if (avgLatencies.length === 0) {
			return `${icon} Ping: ${summary.succeeded}/${summary.counted} OK`;
		}

		const globalAvg = avgLatencies.reduce((a, b) => a + b, 0) / avgLatencies.length;
		
		// Calculate average packet loss
		const lossValues = results
			.map(r => (r.result as FinishedPingTestResult).stats?.loss)
			.filter((loss): loss is number => loss !== null && loss !== undefined);
		
		const avgLoss = lossValues.length > 0 
			? lossValues.reduce((a, b) => a + b, 0) / lossValues.length 
			: 0;

		if (summary.failed > 0) {
			return `${icon} Ping: ${summary.succeeded}/${summary.counted} OK, ${globalAvg.toFixed(1)}ms avg`;
		}

		return `${icon} Ping: ${globalAvg.toFixed(1)}ms avg, ${avgLoss.toFixed(0)}% loss`;
	}

	private generateDnsStatus(measurement: Measurement, summary: ProbeResultsSummary, icon: string): string {
		if (summary.succeeded === 0) {
			return `${icon} DNS: ${this.describeNoSuccess(summary)}`;
		}

		// Get first successful result to show query type and answer
		const successResult = measurement.results.find(r => r.result.status === 'finished');

		if (!successResult || successResult.result.status !== 'finished') {
			return `${icon} DNS: ${summary.succeeded}/${summary.counted} OK`;
		}

		const result = successResult.result as FinishedDnsTestResult;
		
		if ('answers' in result) {
			// Add defensive checks for nested properties
			if (!result || !result.answers || !Array.isArray(result.answers) || result.answers.length === 0) {
				return `${icon} DNS: ${summary.succeeded}/${summary.counted} OK`;
			}
			
			const queryType = result.answers[0]?.type || 'A';
			const firstAnswer = result.answers[0]?.value || '';

			if (summary.failed > 0) {
				return `${icon} DNS ${queryType}: ${summary.succeeded}/${summary.counted} OK`;
			}

			if (firstAnswer) {
				// Truncate long answers
				const displayAnswer = firstAnswer.length > 20 ? firstAnswer.substring(0, 20) + '...' : firstAnswer;
				return `${icon} DNS ${queryType}: ${displayAnswer}`;
			}

			return `${icon} DNS ${queryType}: ${summary.succeeded} records`;
		}
		
		return `${icon} DNS: ${summary.succeeded}/${summary.counted} OK`;
	}

	private generateHttpStatus(measurement: Measurement, summary: ProbeResultsSummary, icon: string): string {
		if (summary.succeeded === 0) {
			return `${icon} HTTP: ${this.describeNoSuccess(summary)}`;
		}

		// Get first successful result
		const successResult = measurement.results.find(r => r.result.status === 'finished');

		if (!successResult || successResult.result.status !== 'finished') {
			return `${icon} HTTP: ${summary.succeeded}/${summary.counted} OK`;
		}

		const result = successResult.result as FinishedHttpTestResult;
		
		// Add defensive checks
		if (!result) {
			return `${icon} HTTP: ${summary.succeeded}/${summary.counted} OK`;
		}
		
		const statusCode = result.statusCode || 200;
		const totalTime = result.timings?.total || 0;

		if (summary.failed > 0) {
			return `${icon} HTTP: ${summary.succeeded}/${summary.counted} OK`;
		}

		return `${icon} HTTP ${statusCode}: ${totalTime.toFixed(0)}ms`;
	}

	private generateTracerouteStatus(measurement: Measurement, summary: ProbeResultsSummary, icon: string): string {
		const testType = measurement.type === 'mtr' ? 'MTR' : 'Trace';
		
		if (summary.succeeded === 0) {
			return `${icon} ${testType}: ${this.describeNoSuccess(summary)}`;
		}

		// Get first successful result
		const successResult = measurement.results.find(r => r.result.status === 'finished');

		if (!successResult || successResult.result.status !== 'finished') {
			return `${icon} ${testType}: ${summary.succeeded}/${summary.counted} OK`;
		}

		const result = successResult.result as FinishedTracerouteTestResult | FinishedMtrTestResult;
		
		// Add defensive checks
		if (!result) {
			return `${icon} ${testType}: ${summary.succeeded}/${summary.counted} OK`;
		}
		
		const hopCount = result.hops?.length || 0;

		// Calculate average latency for MTR
		if (measurement.type === 'mtr' && result.hops && Array.isArray(result.hops) && result.hops.length > 0) {
			const avgLatencies = (result as FinishedMtrTestResult).hops
				.map((hop) => hop?.stats?.avg)
				.filter((avg) => avg !== null && avg !== undefined) as number[];
			
			if (avgLatencies.length > 0) {
				const lastHopAvg = avgLatencies[avgLatencies.length - 1];
				if (summary.failed > 0) {
					return `${icon} ${testType}: ${summary.succeeded}/${summary.counted} OK, ${hopCount} hops`;
				}
				return `${icon} ${testType}: ${hopCount} hops, ${lastHopAvg.toFixed(0)}ms`;
			}
		}

		if (summary.failed > 0) {
			return `${icon} ${testType}: ${summary.succeeded}/${summary.counted} OK`;
		}

		return `${icon} ${testType}: ${hopCount} hops`;
	}

	/**
	 * Generate detailed tooltip
	 */
	private generateTooltip(measurement: Measurement, summary: ProbeResultsSummary): string {
		const status = describeStatus(`${summary.succeeded}/${summary.counted} probes succeeded`, summary);

		const lines: string[] = [];
		lines.push(`${measurement.type.toUpperCase()} Test: ${measurement.target}`);
		lines.push(`Status: ${status}`);
		lines.push(`Test ID: ${measurement.id}`);
		lines.push('Click to view detailed results');
		return lines.join('\n');
	}

	/**
	 * Get last measurement
	 */
	public getLastMeasurement(): Measurement | null {
		return this.lastMeasurement;
	}

	/**
	 * Dispose
	 */
	public dispose(): void {
		this.statusBarItem.dispose();
	}
}

