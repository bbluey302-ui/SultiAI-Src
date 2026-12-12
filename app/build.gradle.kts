plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

import java.util.Properties

android {
    namespace = "com.example.sultiai"
    compileSdk = 35

    // Use Java 17 toolchain for compatibility
    kotlin {
        jvmToolchain(17)
    }

    // Read local.properties, then Gradle -P properties, then environment
    // variables (used by CI builds where local.properties is not committed).
    val localProperties = Properties()
    val localPropertiesFile = rootProject.file("local.properties")
    if (localPropertiesFile.exists()) {
        localPropertiesFile.inputStream().use { localProperties.load(it) }
    }

    fun configValue(localKey: String, envKey: String, fallback: String = ""): String {
        localProperties.getProperty(localKey)?.takeIf { it.isNotBlank() }?.let { return it }
        (project.findProperty(localKey) as? String)?.takeIf { it.isNotBlank() }?.let { return it }
        return System.getenv(envKey)?.takeIf { it.isNotBlank() } ?: fallback
    }

    defaultConfig {
        applicationId = "com.aistudio.sultiai.jmcph"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // Add Supabase config to BuildConfig
        buildConfigField("String", "SUPABASE_URL", "\"${configValue("supabase.url", "SUPABASE_URL")}\"")
        buildConfigField("String", "SUPABASE_ANON_KEY", "\"${configValue("supabase.anon.key", "SUPABASE_ANON_KEY")}\"")
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"${configValue("google.web.client.id", "GOOGLE_WEB_CLIENT_ID")}\"")
        buildConfigField("String", "API_BASE_URL", "\"${configValue("api.base.url", "API_BASE_URL", "http://10.0.2.2:3000")}\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    // WebView shell only — the app renders the live web app, so the native
    // feature deps (CameraX, ML Kit, Supabase, Ktor, Compose) were removed.
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.activity.compose)
}
