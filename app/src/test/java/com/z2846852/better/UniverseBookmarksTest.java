package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class UniverseBookmarksTest {
    @Test public void favoritesRemainStableAcrossAnyZoomLevel(){
        UniverseBookmarks book=new UniverseBookmarks();
        assertTrue(book.toggle(-220,38));
        assertTrue(book.toggle(300,24));
        assertEquals(2,book.count());
        assertTrue(book.contains(-220,38));
        UniverseBookmarks saved=UniverseBookmarks.parse(book.serialize());
        assertTrue(saved.contains(-220,38));
        assertTrue(saved.contains(300,24));
        assertEquals(2,saved.count());
        assertFalse(saved.toggle(-220,38));
        assertEquals(1,saved.count());
    }
    @Test public void noDuplicateOrMalformedFavorites(){
        UniverseBookmarks b=UniverseBookmarks.parse("12:5,12:5,bad,18:-2,3:9");
        assertEquals(2,b.count());
        assertEquals("12:5",b.list().get(0));
        assertEquals("3:9",b.list().get(1));
    }
}
