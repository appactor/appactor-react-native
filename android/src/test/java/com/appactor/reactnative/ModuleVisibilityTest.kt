package com.appactor.reactnative

import java.lang.reflect.Modifier
import org.junit.Assert.assertTrue
import org.junit.Test

class ModuleVisibilityTest {
  @Test
  fun invalidationIsVisibleAcrossThreads() {
    val flag = AppactorReactNativeModule::class.java.getDeclaredField("invalidated")
    assertTrue(Modifier.isVolatile(flag.modifiers))
  }
}
