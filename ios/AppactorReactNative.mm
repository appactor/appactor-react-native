#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE(AppactorReactNative, RCTEventEmitter)

RCT_EXTERN_METHOD(execute:(NSString *)method
                  payload:(NSString *)payload
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)

@end

#import <AppActorSpec/AppActorSpec.h>

// The Swift emitter supplies execute:payload:resolve:reject: and inherits the
// listener methods from RCTEventEmitter. Keep the C++ adapter in Objective-C++.
@interface AppactorReactNative (SwiftMethods)
- (void)execute:(NSString *)method
        payload:(NSString *)payload
        resolve:(RCTPromiseResolveBlock)resolve
         reject:(RCTPromiseRejectBlock)reject;
@end

@interface AppactorReactNative (TurboModule) <NativeAppActorSpec>
@end

@implementation AppactorReactNative (TurboModule)
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeAppActorSpecJSI>(params);
}
@end
