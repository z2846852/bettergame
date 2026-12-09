# Location developer test

Authorized development and QA only. The screen uses the Android documented LocationManager test provider, with the user's explicit developer-settings mock application selection. The provider is marked as mock by Android. No bypass of app verification, background service, automatic restart, location collection, secret keys or account information. The test is stopped and provider removed in onPause; removal failures are shown. Selection on the map is preview until the user explicitly starts a test.

Map UI: osmdroid 6.1.20 (Apache-2.0), OSM map tiles with attribution. No bulk downloads. See https://operations.osmfoundation.org/policies/tiles/. The generic China overview is not the user's device location. Network map requests reveal the viewed area to the map service. Domestic map providers require authorized credentials and appropriate coordinate handling; this initial version does not integrate a domestic map SDK. See https://developer.android.com/reference/android/location/LocationManager.

Acceptance: compile, grant mock app authorization, test dragging and manual coordinates, confirm the mock flag in an authorized test client, check removal after leaving the screen, test denied authorization and offline coordinate entry. No device test performed yet.
