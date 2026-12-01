/**
 * DNS Formatter
 *
 * Formats DNS test results into a readable format.
 */

import { MeasurementResponse as Measurement, FinishedDnsTestResult } from 'globalping';
import { IFormatter } from './formatterFactory';
import { formatLocation, formatSummaryStatus, formatSuccessRate } from './formatterUtils';
import { getResultStatusLabel, summarizeProbeResults } from '../utils/probeResults';

export class DnsFormatter implements IFormatter {
	public format(measurement: Measurement): string {
		const lines: string[] = [];

		// Simple header
		lines.push(`DNS ${measurement.target}`);
		lines.push('');

		// Results
		measurement.results.forEach((result, index) => {
			const probe = result.probe;
			const location = formatLocation(probe);

			if (result.result.status === 'finished') {
				const dnsResult = result.result as FinishedDnsTestResult;
				if ('resolver' in dnsResult) {
					lines.push(`📍 ${location} (Resolver: ${dnsResult.resolver || 'Unknown'})`);
				} else {
					lines.push(`📍 ${location}`);
				}

				if ('timings' in dnsResult && dnsResult.timings) {
					lines.push(`   Time: ${dnsResult.timings.total || 0}ms`);
				}

				if ('answers' in dnsResult) {
					// Now TypeScript knows that dnsResult is a FinishedSimpleDnsTestResult
					if (dnsResult.answers && dnsResult.answers.length > 0) {
						lines.push('   Answers:');
						dnsResult.answers.forEach(answer => {
							lines.push(`     ${answer.type}: ${answer.value} (TTL: ${answer.ttl}s)`);
						});
					} else {
						lines.push('   ❌ No answers received');
					}
				} else if ('hops' in dnsResult) {
					// Now TypeScript knows that dnsResult is a FinishedTraceDnsTestResult
					dnsResult.hops.forEach(hop => {
						if (hop.answers && hop.answers.length > 0) {
							lines.push(`   Answers from ${hop.resolver}:`);
							hop.answers.forEach(answer => {
								lines.push(`     ${answer.type}: ${answer.value} (TTL: ${answer.ttl}s)`);
							});
						}
					});
				}
			} else {
				const location = formatLocation(probe);
				lines.push(`📍 ${location}`);
				lines.push(`   ❌ ${getResultStatusLabel(result.result)}`);
			}
			
			if (index < measurement.results.length - 1) {
				lines.push('');
			}
		});

		lines.push('');
		lines.push('');

		// Metadata section - compact 2-line format
		const summary = summarizeProbeResults(measurement);

		lines.push(`📋 Target: ${measurement.target} | Probes: ${measurement.results.length} | Status: ${formatSummaryStatus(summary)} | Executed: ${new Date(measurement.createdAt).toUTCString()}`);

		// Statistics
		if (summary.succeeded > 0) {
			lines.push(formatSuccessRate(summary));
		}

		return lines.join('\n');
	}
}

