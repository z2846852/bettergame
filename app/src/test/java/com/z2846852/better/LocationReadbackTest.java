package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.assertEquals;

public class LocationReadbackTest {
    @Test public void rejectsAnOldMatchingPoint() {
        assertEquals(LocationReadback.Result.STALE,LocationReadback.classify(true,99,100,22,114,22,114));
    }
    @Test public void rejectsNonMockEvenWhenCoordinatesMatch() {
        assertEquals(LocationReadback.Result.NOT_MOCK,LocationReadback.classify(false,100,100,22,114,22,114));
    }
    @Test public void rejectsOtherPoint() {
        assertEquals(LocationReadback.Result.DIFFERENT,LocationReadback.classify(true,101,100,23,114,22,114));
    }
    @Test public void acceptsFreshMatchingMockAcrossLongitudeBoundary() {
        assertEquals(LocationReadback.Result.MATCH,LocationReadback.classify(true,101,100,22,-180,22,180));
    }
}
