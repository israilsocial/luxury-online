import java.util.Properties

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

val uploadKeyFile = rootProject.file("key.properties")
val uploadKey = if (uploadKeyFile.isFile) {
    Properties().apply { uploadKeyFile.inputStream().use { load(it) } }
} else {
    null
}

fun Properties.signingProperty(name: String): String =
    getProperty(name)?.takeIf { it.isNotBlank() }
        ?: error("Missing $name in android/key.properties")

android {
    namespace = "com.luxuryonline.luxury_online"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_17.toString()
    }

    defaultConfig {
        applicationId = "com.luxuryonline.luxury_online"
        minSdk = 29
        targetSdk = 36
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    if (uploadKey != null) {
        val uploadSigning = signingConfigs.create("playUpload") {
            val keystore = rootProject.file(uploadKey.signingProperty("storeFile"))
            require(keystore.isFile) { "Upload keystore from android/key.properties was not found" }
            storeFile = keystore
            storePassword = uploadKey.signingProperty("storePassword")
            keyAlias = uploadKey.signingProperty("keyAlias")
            keyPassword = uploadKey.signingProperty("keyPassword")
        }
        buildTypes.getByName("release").signingConfig = uploadSigning
    }
}

flutter {
    source = "../.."
}
