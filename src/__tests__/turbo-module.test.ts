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
  const email = 'user@example.com';
  await AppActor.instance.setEmail(email);
  expect(TurboModuleRegistry.get).toHaveBeenCalledWith('AppactorReactNative');
  expect(mockTurboExecute).toHaveBeenCalledTimes(1);
  expect(mockTurboExecute).toHaveBeenCalledWith(
    'set_email',
    JSON.stringify({ email })
  );
  expect(NativeModules.AppactorReactNative.execute).not.toHaveBeenCalled();
});
