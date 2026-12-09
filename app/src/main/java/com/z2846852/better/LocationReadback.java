package com.z2846852.better;

final class LocationReadback {
    enum Result { STALE, NOT_MOCK, DIFFERENT, MATCH }

    private LocationReadback() {}

    static Result classify(boolean mock,long reportedNanos,long earliestNanos,
                           double lat,double lon,double expectedLat,double expectedLon) {
        if (earliestNanos<=0 || reportedNanos<earliestNanos) return Result.STALE;
        if (!mock) return Result.NOT_MOCK;
        double lonDelta=Math.abs(Math.IEEEremainder(lon-expectedLon,360.0));
        return Math.abs(lat-expectedLat)<=0.000001 && lonDelta<=0.000001
            ? Result.MATCH : Result.DIFFERENT;
    }
}
