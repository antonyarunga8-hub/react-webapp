import com.android.build.api.variant.BuildConfigField
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
}

// Firebase is optional. Without google-services.json the app builds and reports push as "not configured".
val firebaseConfigured = file("google-services.json").exists()
if (firebaseConfigured) apply(plugin = libs.plugins.google.services.get().pluginId)

val appLinkHost = providers.gradleProperty("APSE_APP_LINK_HOST").orElse("apseshopping-react.vercel.app")
val debugApiUrl = providers.gradleProperty("APSE_DEBUG_API_URL").orElse("http://10.0.2.2:4000/api/v1/")
val releaseApiUrl: Provider<String> = providers.gradleProperty("APSE_API_URL")

fun requireReleaseUrl(value: String?): String {
    if (value.isNullOrBlank()) {
        throw GradleException(
            "APSE_API_URL is missing. A release build needs the public API address, for example: " +
                "./gradlew assembleRelease -PAPSE_API_URL=https://api.example.com/api/v1/",
        )
    }
    if (!value.startsWith("https://")) throw GradleException("APSE_API_URL must start with https:// (got \"$value\").")
    return value.trimEnd('/') + "/"
}

android {
    namespace = "com.apseshopping.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.apseshopping.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        manifestPlaceholders["appLinkHost"] = appLinkHost.get()
        buildConfigField("String", "APP_LINK_HOST", "\"${appLinkHost.get()}\"")
        buildConfigField("boolean", "PUSH_CONFIGURED", firebaseConfigured.toString())
    }

    // Release signing comes only from the environment. Without it the release build is unsigned.
    val keystore = System.getenv("APSE_KEYSTORE_FILE")
    if (keystore != null) {
        signingConfigs.create("release") {
            storeFile = file(keystore)
            storePassword = System.getenv("APSE_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("APSE_KEY_ALIAS")
            keyPassword = System.getenv("APSE_KEY_PASSWORD")
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }

    sourceSets["main"].java.srcDir(if (firebaseConfigured) "src/firebase/java" else "src/noFirebase/java")
    if (firebaseConfigured) sourceSets["release"].manifest.srcFile("src/firebase/AndroidManifest.xml")
    if (firebaseConfigured) sourceSets["debug"].manifest.srcFile("src/firebase/AndroidManifest.xml")

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions {
        unitTests.isIncludeAndroidResources = true
        unitTests.all {
            it.maxHeapSize = "2g"
            // Set to run the live smoke test, for example -PliveApiUrl=http://localhost:4000/api/v1/
            providers.gradleProperty("liveApiUrl").orNull?.let { url -> it.systemProperty("live.api.url", url) }
            providers.gradleProperty("screenshotDir").orNull?.let { dir -> it.systemProperty("screenshot.dir", dir) }
            it.testLogging { events("failed", "skipped") }
        }
    }

    lint {
        abortOnError = true
        // compileSdk is pinned to 35, so newer library versions that need 36 are not an error here.
        disable += setOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion", "OldTargetApi")
    }
}

androidComponents {
    onVariants { variant ->
        val url = if (variant.buildType == "release") {
            provider { requireReleaseUrl(releaseApiUrl.orNull) }
        } else {
            debugApiUrl
        }
        variant.buildConfigFields?.put("API_URL", url.map { BuildConfigField("String", "\"$it\"", "Base address of the API") })
    }
}

kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_17) }
}

ksp {
    arg("room.schemaLocation", "$projectDir/schemas")
}

dependencies {
    implementation(libs.core.ktx)
    implementation(libs.activity.compose)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.navigation.compose)
    implementation(libs.browser)
    implementation(libs.work.runtime)
    implementation(libs.coroutines.android)

    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.compose.icons)

    implementation(libs.retrofit)
    implementation(libs.retrofit.serialization)
    implementation(libs.okhttp)
    implementation(libs.serialization.json)
    implementation(libs.coil.compose)
    implementation(libs.coil.okhttp)

    implementation(libs.room.runtime)
    implementation(libs.room.ktx)
    ksp(libs.room.compiler)

    if (firebaseConfigured) {
        implementation(platform(libs.firebase.bom))
        implementation(libs.firebase.messaging)
    }

    testImplementation(libs.junit)
    testImplementation(libs.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver)
    testImplementation(libs.robolectric)
    testImplementation(libs.test.core)
    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.compose.ui.test.junit4)
    debugImplementation(libs.compose.ui.test.manifest)
}
