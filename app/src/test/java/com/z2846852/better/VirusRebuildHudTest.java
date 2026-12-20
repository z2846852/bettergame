package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class VirusRebuildHudTest {
    @Test public void formatsUnitsWithoutRoundingIntoTheNextTier() {
        assertEquals("0", VirusRebuildHud.compact(0));
        assertEquals("999", VirusRebuildHud.compact(999));
        assertEquals("1k", VirusRebuildHud.compact(1000));
        assertEquals("1.01k", VirusRebuildHud.compact(1010));
        assertEquals("1.2k", VirusRebuildHud.compact(1200));
        assertEquals("9.99k", VirusRebuildHud.compact(9999));
        assertEquals("10.9k", VirusRebuildHud.compact(10999));
        assertEquals("999k", VirusRebuildHud.compact(999999));
        assertEquals("1M", VirusRebuildHud.compact(1_000_000));
        assertEquals("1B", VirusRebuildHud.compact(1_000_000_000));
        assertEquals("1T", VirusRebuildHud.compact(1_000_000_000_000L));
        assertEquals("5.1T", VirusRebuildHud.compact(5_100_000_000_000L));
        assertEquals("9223372T", VirusRebuildHud.compact(Long.MAX_VALUE));
        assertEquals("-9223372T", VirusRebuildHud.compact(Long.MIN_VALUE));
        assertEquals("-3.25k", VirusRebuildHud.compact(-3250));
    }

    @Test public void plannedHealthAndRemainingHealthAreLabeledSeparately() {
        assertEquals("1.2T / 2T", VirusRebuildHud.healthText(1_200_000_000_000L, 2_000_000_000_000L));
        assertEquals(.6f, VirusRebuildHud.healthFraction(1_200_000_000_000L, 2_000_000_000_000L), .00001f);
        assertEquals("0 / 10k", VirusRebuildHud.healthText(-50, 10000));
        assertEquals("10k / 10k", VirusRebuildHud.healthText(12000, 10000));
        assertEquals("不设上限", VirusRebuildHud.healthText(10000, 0));
        assertEquals(0f, VirusRebuildHud.healthFraction(13, 0), 0f);
        assertEquals(1f, VirusRebuildHud.healthFraction(Long.MAX_VALUE, 30), 0f);
        assertEquals(0f, VirusRebuildHud.healthFraction(-1, 10), 0f);
        assertTrue(VirusRebuildHud.battleDescription(12, 2, 4, 109, 10230, 28500, 1).contains("预计总血量 28500"));
    }

    @Test public void cooldownAndFuseNeverShowReadyWhilePositive() {
        assertEquals(0, VirusRebuildHud.timerTenths(0));
        assertEquals(1, VirusRebuildHud.timerTenths(.0001f));
        assertEquals(1, VirusRebuildHud.timerTenths(.1f));
        assertEquals(2, VirusRebuildHud.timerTenths(.11f));
        assertEquals("4.0s", VirusRebuildHud.timerText(VirusRebuildHud.timerTenths(4f)));
        assertEquals(0, VirusRebuildHud.timerTenths(Float.NaN));
        assertEquals(.6f, VirusRebuildHud.cooldownFraction(4f, 10f), .00001f);
        assertEquals(1f, VirusRebuildHud.cooldownFraction(-1, 10), 0f);
        assertEquals(0f, VirusRebuildHud.cooldownFraction(15, 10), 0f);
    }

    @Test public void loadoutStaysWithinTheReservedRailAndOffTheExistingCard() {
        assertTrue(VirusRebuildHud.LOADOUT_TOP > -VirusRebuildHud.TOP_RAIL);
        assertTrue(VirusRebuildHud.LOADOUT_BOTTOM < -44f);
    }
    @Test public void inBattleTitleNeverCompetesWithSupportOrPower() {
        assertEquals("第 9 关 · 1/2 波", VirusRebuildHud.stageLine(9,1,2));
        assertEquals("第 150 关 · 无尽", VirusRebuildHud.stageLine(150,0,0));
    }

    @Test public void aBlockedActionExplainsItsExactReason() {
        assertEquals("满盾", VirusRebuildHud.controlFootnote(false,"满盾",0));
        assertEquals("无目标", VirusRebuildHud.controlFootnote(false,"无目标",0));
        assertEquals("冷却 1s", VirusRebuildHud.controlFootnote(false,"冷却",.01f));
        assertEquals("可用", VirusRebuildHud.controlFootnote(true,"无目标",0));
    }
}
