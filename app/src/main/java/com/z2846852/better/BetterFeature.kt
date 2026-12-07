package com.z2846852.better

import com.z2846852.mykit.FeatureUsage

internal enum class BetterFeature(val mode: String, val label: String, private val usageKey: String) : FeatureUsage.Feature {
    VIRUS("virus", "病毒大作战", "open_virus"),
    LIBRARY("webgames", "离线游戏库", "open_offline_library"),
    PARKING("puzzle_parking", "停车场挑战", "open_parking"),
    ANTS("puzzle_ants", "蚂蚁搬家", "open_ants"),
    SOKOBAN("puzzle_shove", "推箱子挑战", "open_sokoban"),
    BALLS("physics", "1024 合成球", "open_1024"),
    ARCADE("arcade", "雷电弹幕", "open_arcade"),
    MAZE("maze", "后室迷宫", "open_maze"),
    ORBIT("orbit", "无垠宇宙", "open_orbit");

    override fun key(): String = usageKey

    companion object {
        fun byMode(mode: String) = entries.firstOrNull { it.mode == mode }
    }
}
