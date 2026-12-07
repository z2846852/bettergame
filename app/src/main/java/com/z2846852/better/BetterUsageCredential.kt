package com.z2846852.better

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.io.FileNotFoundException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Only for opt-in usage upload to private My Diary, never the game's updater PAT. */
internal class BetterUsageCredential(context: Context) {
    private val storage = AtomicFile(File(context.noBackupFilesDir, "usage-diary-pat.bin"))
    private val alias = "better-usage-diary-key-v1"

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            generateKey()
        }
    }

    fun read(): String? {
        val data = try { storage.openRead().use {
            require(it.channel.size() in 48L..328L)
            it.readBytes()
        } }
        catch (_: FileNotFoundException) { return null }
        require(data.size in 48..328)
        return String(Cipher.getInstance("AES/GCM/NoPadding").run {
            init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, data, 0, 12))
            doFinal(data, 12, data.size - 12)
        }, Charsets.UTF_8)
    }

    fun save(token: String) {
        require(token.matches(Regex("[a-zA-Z0-9_]{20,300}")))
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
        require(cipher.iv.size == 12)
        val data = cipher.iv + cipher.doFinal(token.toByteArray(Charsets.UTF_8))
        val out = storage.startWrite()
        try { out.write(data); storage.finishWrite(out) }
        catch (e: Exception) { storage.failWrite(out); throw e }
    }

    fun clear() {
        storage.delete()
        check(!storage.baseFile.exists() && !File(storage.baseFile.path + ".bak").exists() &&
            !File(storage.baseFile.path + ".new").exists())
    }
}
