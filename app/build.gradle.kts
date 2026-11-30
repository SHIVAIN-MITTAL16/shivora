plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "com.shivain.shivora"
    compileSdk {
        version = release(37)
    }

    defaultConfig {
        applicationId = "com.shivain.shivora"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            optimization {
                enable = true
                packageScope = setOf("androidx.**", "kotlin.**", "kotlinx.**")
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.webkit)
    testImplementation(libs.junit)
    androidTestImplementation(platform(libs.androidx.compose.bom))
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
    debugImplementation(libs.androidx.compose.ui.tooling)
}

val webProjectDir = rootProject.layout.projectDirectory.dir("web-v2")
val webDistDir = webProjectDir.dir("dist")
val generatedWebAssetsDir = layout.buildDirectory.dir("generated/webV2Assets")
val npmCommand = if (System.getProperty("os.name").startsWith("Windows", ignoreCase = true)) "npm.cmd" else "npm"

val buildWebV2 = tasks.register<Exec>("buildWebV2") {
    workingDir(webProjectDir)
    commandLine(npmCommand, "run", "build")
    inputs.files(fileTree(webProjectDir) {
        include("src/**", "public/**", "index.html", "vite.config.ts", "tsconfig*.json")
    })
    inputs.file(webProjectDir.file("package.json"))
    inputs.file(webProjectDir.file("package-lock.json"))
    outputs.dir(webDistDir)
}

val packageWebV2Assets = tasks.register<Sync>("packageWebV2Assets") {
    dependsOn(buildWebV2)
    from(webDistDir)
    into(generatedWebAssetsDir)
}

android.sourceSets.getByName("main").assets.srcDir(generatedWebAssetsDir.get().asFile)
tasks.named("preBuild").configure {
    dependsOn(packageWebV2Assets)
}