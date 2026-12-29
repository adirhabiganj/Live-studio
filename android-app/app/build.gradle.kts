plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.windowslivestudio.camera"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.windowslivestudio.camera"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        // Optional remote Studio server URL override (e.g., -PSTUDIO_URL=https://your-server.com/mobile).
        // Empty by default so the APK launches instantly from its bundled offline UI assets.
        val studioUrl = (project.findProperty("STUDIO_URL") as String?) ?: ""
        buildConfigField("String", "STUDIO_MOBILE_URL", "\"$studioUrl\"")
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
}
