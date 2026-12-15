import { expect, it, jest } from '@jest/globals';
import { NativeModules, TurboModuleRegistry } from 'react-native';
import AppActor from '../index';

var mockTurboExecute: jest.Mock<() => Promise<string>>;

jest.mock('react-native', () => {
  mockTurboExecute = jest.fn(async () => '{"success":true}');
  return {
    TurboModuleRegistry: { get: jest.fn(() => ({ execute: mockTurboExecute })) },
    NativeModules: { AppactorReactNative: { execute: jest.fn() } },
    NativeEventEmitter: jest.fn(() => ({ addListener: jest.fn() })),
    Platform: { OS: 'android' },
  };
});

it('prefers the generated TurboModule over the legacy module', async () => {
  const url = 'app://open?gclid=g&fbclid=f';
  await AppActor.instance.collectAttributionFromUrl(url);
  expect(TurboModuleRegistry.get).toHaveBeenCalledWith('AppactorReactNative');
  expect(mockTurboExecute).toHaveBeenCalledTimes(1);
  expect(mockTurboExecute).toHaveBeenCalledWith(
    'collect_attribution_from_url',
    JSON.stringify({ url })
  );
  expect(NativeModules.AppactorReactNative.execute).not.toHaveBeenCalled();
});
