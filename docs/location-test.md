# Location developer test

Authorized development and QA only. The screen uses the Android documented LocationManager test provider, with the user's explicit developer-settings mock application selection. The provider is marked as mock by Android. No bypass of app verification, background service, automatic restart, location collection, secret keys or account information. The test is stopped and provider removed in onPause; removal failures are shown. Selection on the map is preview until the user explicitly starts a test.

Map UI: osmdroid 6.1.20 (Apache-2.0), OSM map tiles with attribution. No bulk downloads. See https://operations.osmfoundation.org/policies/tiles/. The generic China overview is not the user's device location. Network map requests reveal the viewed area to the map service. Domestic map providers require authorized credentials and appropriate coordinate handling; this initial version does not integrate a domestic map SDK. See https://developer.android.com/reference/android/location/LocationManager.

Acceptance: compile, grant mock app authorization, test dragging and manual coordinates, confirm the mock flag in an authorized test client, check removal after leaving the screen, test denied authorization and offline coordinate entry. No device test performed yet.

## Map selection improvements
- Last map center and zoom are restored from private local preferences; opening the screen never starts a test automatically.
- History records up to 100 distinct explicitly applied test points, newest first, only after the initial provider update succeeds. Favorites store up to 100 user-selected named points. Each list supports map preview, deletion and confirmed clearing. No real location is collected and these records are not uploaded.
- Search uses Android Geocoder on a worker thread, only when the user submits a query; the system provider may process the query remotely. Availability and accuracy depend on the device and network. Manual coordinates and map dragging remain available. No API key or direct domestic POI provider is integrated yet.
- The map dependency can be resolved from Google's official Maven Central mirror scoped to org.osmdroid, addressing the previous CI HTTP 429.

Optional readback: tap 系统回读 and allow precise foreground location, then start the test. This reads only the system GPS provider's last-known fix during the active test. It distinguishes an empty result, stale cache, a non-mock result, a different mock, and a fresh matching mock. Only the matching test point is shown with its timestamp. No readback results are saved or uploaded. A match confirms the Android GPS provider's result for this app, not another app's behavior.
