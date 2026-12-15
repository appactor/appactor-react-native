package com.appactor.reactnative

import com.appactor.plugin.AppActorPlugin
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.mockito.ArgumentCaptor
import org.mockito.Mockito

@OptIn(ExperimentalCoroutinesApi::class)
class BridgeRemovedCommandsTest {
  private val mainDispatcher = StandardTestDispatcher()
  private lateinit var module: AppactorReactNativeModule

  @Before
  fun setUp() {
    Dispatchers.setMain(mainDispatcher)
    val reactContext = Mockito.mock(ReactApplicationContext::class.java)
    Mockito.`when`(reactContext.applicationContext).thenReturn(reactContext)
    module = AppactorReactNativeModule(reactContext).apply {
      postToUiThread = { runnable -> runnable.run() }
    }
  }

  @After
  fun tearDown() {
    module.invalidate()
    Dispatchers.resetMain()
  }

  @Test
  fun executeRejectsAllRemovedCommandsWith1003ThroughNativeRouter() {
    val removedMethods = listOf(
      "set_integration_identifier",
      "update_attribution",
      "set_push_token",
      "collect_iab_tcf_consent",
      "collect_attribution_from_url",
      "collect_device_identifiers",
      "set_ad_consent",
      "enable_install_referrer",
    )

    val registered = AppActorPlugin.registeredMethods
    for (method in removedMethods) {
      assertFalse("Removed method $method must not be registered", registered.contains(method))
      val promise = Mockito.mock(Promise::class.java)
      module.execute(method, "{}", promise)
      mainDispatcher.scheduler.advanceUntilIdle()

      val captor = ArgumentCaptor.forClass(Any::class.java)
      Mockito.verify(promise).resolve(captor.capture())
      val response = captor.value as? String
      assertNotNull("Expected JSON envelope string for $method", response)
      assertTrue(
        "Expected code 1003 for $method, got: $response",
        Regex("\"code\"\\s*:\\s*1003").containsMatchIn(response!!),
      )
      assertTrue("Expected error envelope for $method, got: $response", response.contains("\"error\""))
      assertFalse("Unexpected success envelope for $method, got: $response", response.contains("\"success\""))
    }
  }

  @Test
  fun executeResolvesGetSdkVersionFromNativeRouter() {
    val promise = Mockito.mock(Promise::class.java)
    module.execute("get_sdk_version", "{}", promise)
    mainDispatcher.scheduler.advanceUntilIdle()

    val captor = ArgumentCaptor.forClass(Any::class.java)
    Mockito.verify(promise).resolve(captor.capture())
    val response = captor.value as? String
    assertNotNull(response)
    assertTrue("Expected success envelope, got: $response", response!!.contains("\"success\""))
    assertFalse("Unexpected error envelope, got: $response", response.contains("\"error\""))
  }
}
