const { withProjectBuildGradle } = require('expo/config-plugins');

// The RN template's versionless classpath otherwise selects its older Kotlin
// compiler even when expo-build-properties overrides the version catalog.
module.exports = function withAndroidKotlin(config) {
  return withProjectBuildGradle(config, (config) => {
    config.modResults.contents = config.modResults.contents.replace(
      /classpath\(['"]org\.jetbrains\.kotlin:kotlin-gradle-plugin['"]\)/g,
      `classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:\${findProperty('android.kotlinVersion') ?: '2.1.20'}")`,
    );
    return config;
  });
};
