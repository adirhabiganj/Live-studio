package com.windowslivestudio.camera

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream

class MainActivity : AppCompatActivity() {
    companion object {
        private const val PREFS_NAME = "wls_camera_prefs"
        private const val KEY_REMOTE_URL = "remote_server_url"
        private const val LOCAL_ORIGIN = "https://appassets.androidplatform.net"
        private const val LOCAL_START_URL = "$LOCAL_ORIGIN/index.html?mode=mobile"
    }

    private lateinit var webView: WebView
    private lateinit var errorOverlay: LinearLayout
    private lateinit var errorMessageView: TextView
    private lateinit var assetLoader: WebViewAssetLoader
    private var pendingWebPermissionRequest: PermissionRequest? = null

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val camGranted = results[Manifest.permission.CAMERA] == true || hasPermission(Manifest.permission.CAMERA)
        val micGranted = results[Manifest.permission.RECORD_AUDIO] == true || hasPermission(Manifest.permission.RECORD_AUDIO)

        pendingWebPermissionRequest?.let { req ->
            if (camGranted || micGranted) {
                req.grant(req.resources)
            } else {
                req.deny()
            }
            pendingWebPermissionRequest = null
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        // Serve bundled React/Vite dist assets from app/src/main/assets/studio over HTTPS secure context
        assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/") { path -> serveBundledAsset(path) }
            .build()

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0B0E14"))
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0B0E14"))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        root.addView(webView)

        errorOverlay = createErrorOverlay()
        root.addView(errorOverlay)

        // Subtle floating Server URL button so operators can switch between bundled UI and a live server
        val serverButton = TextView(this).apply {
            text = "Server"
            setTextColor(Color.parseColor("#E2E8F0"))
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(10), dp(6), dp(10), dp(6))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#CC111622"))
                setStroke(dp(1), Color.parseColor("#33FFFFFF"))
                cornerRadius = dp(6).toFloat()
            }
            setOnClickListener { showServerConfigDialog() }
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM or Gravity.END
            ).apply {
                rightMargin = dp(12)
                bottomMargin = dp(14)
            }
        }
        root.addView(serverButton)

        setContentView(root)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(request.url)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url ?: return false
                val scheme = url.scheme?.lowercase() ?: return false
                return scheme != "http" && scheme != "https"
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (url != null && url.startsWith(LOCAL_ORIGIN)) {
                    errorOverlay.visibility = View.GONE
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    val desc = error?.description?.toString() ?: "Unable to connect"
                    showError("Could not load ${request.url}\n$desc")
                }
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: WebResourceResponse?
            ) {
                super.onReceivedHttpError(view, request, errorResponse)
                if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 200) >= 400) {
                    showError("Server returned HTTP ${errorResponse?.statusCode} for ${request.url}")
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val needed = mutableListOf<String>()
                    if (request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) &&
                        !hasPermission(Manifest.permission.CAMERA)
                    ) {
                        needed.add(Manifest.permission.CAMERA)
                    }
                    if (request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) &&
                        !hasPermission(Manifest.permission.RECORD_AUDIO)
                    ) {
                        needed.add(Manifest.permission.RECORD_AUDIO)
                    }

                    if (needed.isEmpty()) {
                        request.grant(request.resources)
                    } else {
                        pendingWebPermissionRequest = request
                        permissionLauncher.launch(needed.toTypedArray())
                    }
                }
            }
        }

        // Load UI immediately so the user NEVER sees a blank waiting screen
        loadTargetUrl(resolveStartUrl(intent))

        // Request Camera & Microphone permissions smoothly in parallel
        requestMissingMediaPermissions()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (::webView.isInitialized) {
            loadTargetUrl(resolveStartUrl(intent))
        }
    }

    private fun serveBundledAsset(rawPath: String): WebResourceResponse? {
        val trimmed = rawPath.trimStart('/')

        // Graceful offline API responses so bundled UI loads cleanly with zero errors
        if (trimmed.startsWith("api/")) {
            val payload = when (trimmed) {
                "api/ice-servers" -> """{"iceServers":[{"urls":"stun:stun.l.google.com:19302"}],"customIceServers":[],"envTurnConfigured":false}"""
                "api/health" -> """{"ok":true,"offline":true,"standaloneMobile":true}"""
                else -> """{"ok":false,"offline":true}"""
            }
            return WebResourceResponse(
                "application/json",
                "UTF-8",
                200,
                "OK",
                mapOf("Cache-Control" to "no-store"),
                ByteArrayInputStream(payload.toByteArray(Charsets.UTF_8))
            )
        }

        val assetPath = when {
            trimmed.isEmpty() ||
                trimmed == "mobile" ||
                trimmed == "mobile/" ||
                trimmed == "guest" ||
                trimmed == "guest/" -> "studio/index.html"
            else -> "studio/$trimmed"
        }

        return try {
            val stream = assets.open(assetPath)
            val mime = guessMimeType(assetPath)
            val encoding = if (isTextMime(mime)) "UTF-8" else null
            WebResourceResponse(mime, encoding, stream)
        } catch (_: Exception) {
            // SPA fallback for routes without a file extension
            if (!trimmed.contains('.')) {
                try {
                    WebResourceResponse("text/html", "UTF-8", assets.open("studio/index.html"))
                } catch (_: Exception) {
                    null
                }
            } else {
                null
            }
        }
    }

    private fun guessMimeType(path: String): String {
        val lower = path.lowercase()
        return when {
            lower.endsWith(".html") -> "text/html"
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "text/javascript"
            lower.endsWith(".css") -> "text/css"
            lower.endsWith(".json") -> "application/json"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".gif") -> "image/gif"
            lower.endsWith(".ico") -> "image/x-icon"
            lower.endsWith(".woff2") -> "font/woff2"
            lower.endsWith(".woff") -> "font/woff"
            lower.endsWith(".ttf") -> "font/ttf"
            lower.endsWith(".wasm") -> "application/wasm"
            else -> "application/octet-stream"
        }
    }

    private fun isTextMime(mime: String): Boolean {
        return mime.startsWith("text/") ||
            mime == "application/json" ||
            mime == "image/svg+xml"
    }

    private fun requestMissingMediaPermissions() {
        val missing = listOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
            .filter { !hasPermission(it) }
        if (missing.isNotEmpty()) {
            permissionLauncher.launch(missing.toTypedArray())
        }
    }

    private fun getSavedRemoteUrl(): String? {
        val saved = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
            .getString(KEY_REMOTE_URL, null)
            ?.trim()
            ?.trimEnd('/')
        if (!saved.isNullOrEmpty() && (saved.startsWith("https://") || saved.startsWith("http://"))) {
            return saved
        }
        val buildDefault = BuildConfig.STUDIO_MOBILE_URL.trim().trimEnd('/')
        if (buildDefault.startsWith("https://") || buildDefault.startsWith("http://")) {
            return buildDefault
        }
        return null
    }

    private fun saveRemoteUrl(url: String?) {
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
            .edit()
            .putString(KEY_REMOTE_URL, url)
            .apply()
    }

    private fun resolveStartUrl(launchIntent: Intent?): String {
        val data: Uri? = launchIntent?.data
        val inviteToken = data?.getQueryParameter("invite")
        val remoteBase = getSavedRemoteUrl()
        val baseUrl = remoteBase ?: LOCAL_START_URL

        return if (!inviteToken.isNullOrBlank()) {
            val sep = if (baseUrl.contains('?')) "&" else "?"
            "$baseUrl${sep}invite=${Uri.encode(inviteToken)}"
        } else {
            baseUrl
        }
    }

    private fun loadTargetUrl(url: String) {
        errorOverlay.visibility = View.GONE
        webView.loadUrl(url)
    }

    private fun showError(message: String) {
        runOnUiThread {
            errorMessageView.text = message
            errorOverlay.visibility = View.VISIBLE
        }
    }

    private fun createErrorOverlay(): LinearLayout {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#0B0E14"))
            setPadding(dp(24), dp(24), dp(24), dp(24))
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        val title = TextView(this).apply {
            text = "Live Studio Cam"
            setTextColor(Color.WHITE)
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
        }
        container.addView(title)

        errorMessageView = TextView(this).apply {
            text = "Connection error."
            setTextColor(Color.parseColor("#94A3B8"))
            textSize = 13f
            gravity = Gravity.CENTER
            setPadding(0, dp(10), 0, dp(20))
        }
        container.addView(errorMessageView)

        val localBtn = Button(this).apply {
            text = "Open Built-in Camera App"
            isAllCaps = false
            setBackgroundColor(Color.parseColor("#3B82F6"))
            setTextColor(Color.WHITE)
            setOnClickListener {
                saveRemoteUrl(null)
                loadTargetUrl(LOCAL_START_URL)
            }
        }
        container.addView(localBtn)

        val retryBtn = Button(this).apply {
            text = "Change Server URL"
            isAllCaps = false
            setTextColor(Color.parseColor("#CBD5E1"))
            setBackgroundColor(Color.parseColor("#1E293B"))
            val params = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(10)
            }
            layoutParams = params
            setOnClickListener { showServerConfigDialog() }
        }
        container.addView(retryBtn)

        return container
    }

    private fun showServerConfigDialog() {
        val input = EditText(this).apply {
            hint = "https://your-studio-server.example.com/mobile"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setText(getSavedRemoteUrl() ?: "")
            setPadding(dp(16), dp(12), dp(16), dp(12))
        }

        AlertDialog.Builder(this)
            .setTitle("Studio Server URL")
            .setMessage("Leave empty to use the built-in offline Camera App, or enter your live Studio Server URL to pair over the internet.")
            .setView(input)
            .setPositiveButton("Connect") { _, _ ->
                val entered = input.text.toString().trim().trimEnd('/')
                if (entered.startsWith("https://") || entered.startsWith("http://")) {
                    saveRemoteUrl(entered)
                    loadTargetUrl(entered)
                } else {
                    saveRemoteUrl(null)
                    loadTargetUrl(LOCAL_START_URL)
                }
            }
            .setNeutralButton("Use Built-in App") { _, _ ->
                saveRemoteUrl(null)
                loadTargetUrl(LOCAL_START_URL)
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun dp(value: Int): Int {
        return (value * resources.displayMetrics.density).toInt()
    }

    private fun hasPermission(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.destroy()
        }
        super.onDestroy()
    }
}
