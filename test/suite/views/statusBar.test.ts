/**
 * Tests for StatusBarManager
 * 
 * Tests status bar updates and defensive null checks.
 * Focus: Core functionality (avoiding excessive doesNotThrow tests)
 */

import * as assert from 'assert';
import { StatusBarManager } from '../../../src/views/statusBar';
import { MeasurementResponse as Measurement } from 'globalping';
import { successfulPingMeasurement, failedProbeResults, failureSourcePingMeasurement, allExcludedPingMeasurement } from '../fixtures/measurements';


suite('StatusBarManager Test Suite', () => {
	let statusBar: StatusBarManager;

	setup(() => {
		statusBar = new StatusBarManager();
	});

	teardown(() => {
		statusBar.dispose();
	});

	test('Should handle completed measurement with results', () => {
		const measurement: Measurement = {
			id: 'test-123',
			type: 'ping',
			status: 'finished',
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
				probesCount: 1,
			target: 'example.com',
			results: [
				{
					probe: {
						id: 'probe-1',
						continent: 'NA',
						country: 'US',
						city: 'New York',
						network: 'Test Network',
						tags: [],
						resolvers: []
					},
					result: {
						status: 'finished',
						stats: {
							min: 10,
							avg: 15,
							max: 20,
							total: 3,
							rcv: 3,
							drop: 0,
							loss: 0
						}
					}
				} as any
			]
		};

		statusBar.updateCompleted(measurement);
		assert.ok(true, 'Should handle completed measurement');
	});

	test('Should handle measurement with empty results', () => {
		const measurement: Measurement = {
			id: 'test-123',
			type: 'ping',
			status: 'finished',
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
				probesCount: 1,
			target: 'example.com',
			results: []
		};

		statusBar.updateCompleted(measurement);
		assert.ok(true, 'Should handle empty results');
	});

	test('Should handle measurement with missing properties defensively', () => {
		const measurement: Measurement = {
			id: 'test-123',
			type: 'http',
			status: 'finished',
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
				probesCount: 1,
			target: 'https://example.com',
			results: [
				{
					probe: {
						id: 'probe-1',
						continent: 'NA',
						country: 'US',
						city: 'New York',
						network: 'Test Network',
						tags: [],
						resolvers: []
					},
					result: {
						status: 'finished'
						// Missing statusCode and timings
					}
				} as any
			]
		};

		statusBar.updateCompleted(measurement);
		assert.ok(true, 'Should handle missing properties');
	});

	test('getLastMeasurement returns null initially', () => {
		const lastMeasurement = statusBar.getLastMeasurement();
		assert.strictEqual(lastMeasurement, null);
	});

	test('getLastMeasurement returns measurement after updateCompleted', () => {
		const measurement: Measurement = {
			id: 'test-123',
			type: 'ping',
			status: 'finished',
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
				probesCount: 1,
			target: 'example.com',
			results: []
		};

		statusBar.updateCompleted(measurement);
		const lastMeasurement = statusBar.getLastMeasurement();
		
		assert.strictEqual(lastMeasurement?.id, 'test-123');
	});

	test('Should count only target-facing failures and report exclusions for mixed results', () => {
		statusBar.updateCompleted(failureSourcePingMeasurement);
		const item = statusBar['statusBarItem'];

		assert.strictEqual(item.text, '$(warning) Ping: 3/5 OK, 56.0ms avg');
		assert.strictEqual(item.backgroundColor?.id, 'statusBarItem.warningBackground');
		assert.ok(String(item.tooltip).includes('Status: 3/5 probes succeeded, 3 excluded (Resolver error: 1, Internal error: 1, Probe offline: 1)'));
	});

	test('Should show success when only non-target failures occur', () => {
		statusBar.updateCompleted({
			...successfulPingMeasurement,
			results: [...successfulPingMeasurement.results, failedProbeResults.internal, failedProbeResults.offline]
		});

		const item = statusBar['statusBarItem'];

		assert.strictEqual(item.text, '$(check) Ping: 56.0ms avg, 0% loss');
		assert.strictEqual(item.backgroundColor, undefined);
		assert.ok(String(item.tooltip).includes('Status: 3/3 probes succeeded, 2 excluded (Internal error: 1, Probe offline: 1)'));
	});

	test('Should show an error when no probe counts against the target', () => {
		statusBar.updateCompleted(allExcludedPingMeasurement);
		const item = statusBar['statusBarItem'];

		assert.strictEqual(item.text, '$(error) Ping: Not measured');
		assert.strictEqual(item.backgroundColor?.id, 'statusBarItem.errorBackground');
		assert.ok(String(item.tooltip).includes('Status: Could not be measured: 3 excluded (Internal error: 1, Resolver error: 1, Probe offline: 1)'));
	});
});
