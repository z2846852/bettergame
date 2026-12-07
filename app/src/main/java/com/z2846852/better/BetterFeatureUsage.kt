package com.z2846852.better

import android.app.Activity
import android.app.AlertDialog
import android.app.DatePickerDialog
import android.content.Context
import android.os.Build
import android.text.InputType
import android.view.ViewGroup
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import androidx.annotation.RequiresApi
import com.z2846852.mykit.FeatureUsageHost
import com.z2846852.mykit.FeatureUsageSync
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.Executors

/** Referenced from Java only behind a Build.VERSION.SDK_INT >= 26 guard. */
@RequiresApi(Build.VERSION_CODES.O)
object BetterFeatureUsage {
    private val app = FeatureUsageSync.App.entries.firstOrNull { it.key == "bettergame" }
    private val credentialsWorker = Executors.newSingleThreadExecutor()
    @Volatile private var instance: FeatureUsageHost<BetterFeature>? = null
    @JvmStatic fun available(): Boolean = app != null

    private fun host(context: Context): FeatureUsageHost<BetterFeature> = instance ?: synchronized(this) {
        instance ?: FeatureUsageHost(context.applicationContext, BetterFeature::class.java, requireNotNull(app))
            .also { instance = it }
    }

    @JvmStatic fun onOpen(context: Context) {
        if (!available()) return
        val application = context.applicationContext
        credentialsWorker.execute {
            host(application).onOpen(runCatching { BetterUsageCredential(application).read() }.getOrNull().orEmpty())
        }
    }

    @JvmStatic fun recordMode(context: Context, mode: String) {
        if (available()) BetterFeature.byMode(mode)?.let { host(context).record(it) }
    }

    @JvmStatic fun show(activity: Activity) {
        if (!available()) return
        val host = host(activity)
        val credential = BetterUsageCredential(activity.applicationContext)
        val pad = Ui.dp(activity, 18f)
        val form = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        val scroll = ScrollView(activity).apply { addView(form, ViewGroup.LayoutParams(-1, -2)) }
        fun text(value: String) = TextView(activity).apply { text = value; form.addView(this) }
        val intro = text("仅统计从大厅主动打开功能的日期和次数。不记录关卡、操作或游玩内容。默认关闭。")
        intro.setPadding(0, 0, 0, pad / 2)
        val local = Switch(activity).apply { text = "本机统计"; setSaveEnabled(false); form.addView(this) }
        val remote = Switch(activity).apply { text = "同步到私有 My Diary"; setSaveEnabled(false); form.addView(this) }
        val settings = Ui.button(activity, "配置 My Diary PAT", Ui.PANEL).apply { form.addView(this) }
        val sync = Ui.button(activity, "立即同步", Ui.PANEL).apply { form.addView(this) }
        val dateBtn = Ui.button(activity, "选择日期", Ui.PANEL).apply { form.addView(this) }
        val tally = text("")
        val status = text("")
        val progress = ProgressBar(activity).apply { form.addView(this, ViewGroup.LayoutParams(-2, -2)) }
        val dialog = AlertDialog.Builder(activity).setTitle("功能使用统计").setView(scroll).setPositiveButton("关闭", null).create()
        var current: FeatureUsageHost.State? = null
        var configured = false
        var busy = true
        var day = LocalDate.now()
        var updating = false
        fun render(message: String = "") {
            updating = true
            local.isChecked = current?.enabled == true
            remote.isChecked = current?.syncEnabled == true
            local.isEnabled = !busy && current != null
            remote.isEnabled = !busy && configured && current?.enabled == true
            settings.isEnabled = !busy && current?.enabled == true
            settings.text = if (configured) "移除 My Diary 凭据" else "配置 My Diary PAT"
            sync.isEnabled = !busy && configured && current?.syncEnabled == true
            sync.visibility = if (current?.syncEnabled == true) android.view.View.VISIBLE else android.view.View.GONE
            progress.visibility = if (busy) android.view.View.VISIBLE else android.view.View.GONE
            dateBtn.text = "选择日期 · $day"
            val entries = current?.days?.get(day)
            tally.text = if (entries == null) "这一天没有统计记录。" else BetterFeature.entries.joinToString("\n") {
                "${it.label}：${entries[it.key()] ?: 0} 次"
            }
            status.text = message
            updating = false
        }
        fun refresh(result: Result<FeatureUsageHost.State>) {
            activity.runOnUiThread {
                if (!dialog.isShowing) return@runOnUiThread
                busy = false
                result.onSuccess { current = it }
                render(if (result.isSuccess) "" else "统计读取或保存失败，请重试。")
            }
        }
        local.setOnCheckedChangeListener { _, enabled ->
            if (!updating && !busy) { busy = true; render(); host.setCollection(enabled, ::refresh) }
        }
        remote.setOnCheckedChangeListener { _, enabled ->
            if (!updating && !busy) { busy = true; render(); host.setCloudSync(enabled, ::refresh) }
        }
        settings.setOnClickListener {
            if (busy) return@setOnClickListener
            if (configured) {
                busy = true; render()
                host.setCloudSync(false) { result ->
                    if (result.isFailure) refresh(result)
                    else credentialsWorker.execute {
                        val cleared = runCatching { credential.clear() }.isSuccess
                        activity.runOnUiThread {
                            if (!dialog.isShowing) return@runOnUiThread
                            busy = false
                            current = result.getOrNull()
                            if (cleared) configured = false
                            render(if (cleared) "已停止同步并移除凭据。" else "已停止同步，但凭据未能移除。")
                        }
                    }
                }
                return@setOnClickListener
            }
            val entry = EditText(activity).apply {
                hint = "My Diary PAT"; isSingleLine = true; isSaveEnabled = false
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                importantForAutofill = android.view.View.IMPORTANT_FOR_AUTOFILL_NO
                filters = arrayOf(android.text.InputFilter.LengthFilter(300))
            }
            AlertDialog.Builder(activity).setTitle("单独配置 My Diary PAT")
                .setMessage("使用只授权私有 My Diary 内容读写的 PAT。不会使用更新凭据。")
                .setView(entry).setNegativeButton("取消", null).setPositiveButton("加密保存") { _, _ ->
                    val token = entry.text.toString().trim()
                    entry.text.clear()
                    busy = true; render()
                    credentialsWorker.execute {
                        val saved = runCatching { credential.save(token) }.isSuccess
                        activity.runOnUiThread {
                            if (!dialog.isShowing) return@runOnUiThread
                            busy = false; configured = saved
                            render(if (saved) "已加密保存，可单独开启私有同步。" else "未保存。请检查 PAT 格式。")
                        }
                    }
                }.show()
        }
        sync.setOnClickListener {
            if (busy) return@setOnClickListener
            busy = true; render()
            credentialsWorker.execute {
                val token = runCatching { credential.read() }.getOrNull().orEmpty()
                if (token.isBlank()) {
                    activity.runOnUiThread {
                        if (!dialog.isShowing) return@runOnUiThread
                        busy = false; render("无法读取 My Diary PAT。")
                    }
                } else host.syncNow(token) { result ->
                    activity.runOnUiThread {
                        if (!dialog.isShowing) return@runOnUiThread
                        busy = false
                        val response = result.getOrNull()
                        if (response == null) { render("同步失败。请检查网络及私有 My Diary 的 PAT 权限。"); return@runOnUiThread }
                        current = response.first
                        render(when (response.second) {
                            FeatureUsageSync.WriteResult.NO_COMPLETED_DAYS -> "还没有已结束的统计日。"
                            FeatureUsageSync.WriteResult.UNCHANGED -> "已核对，无需上传。"
                            FeatureUsageSync.WriteResult.UPLOADED -> "已同步到私有 My Diary。"
                        })
                    }
                }
            }
        }
        dateBtn.setOnClickListener {
            DatePickerDialog(activity, { _, year, month, date -> day = LocalDate.of(year, month + 1, date); render() },
                day.year, day.monthValue - 1, day.dayOfMonth).also {
                it.datePicker.maxDate = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
            }.show()
        }
        render()
        dialog.show()
        credentialsWorker.execute {
            val hasToken = runCatching { credential.read() }.getOrNull() != null
            activity.runOnUiThread { if (dialog.isShowing) configured = hasToken }
            host.snapshot(::refresh)
        }
    }
}
