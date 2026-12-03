import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const enabled = process.env.EXPO_PUBLIC_FIREBASE_ENABLED === "true";
  const iosUrlScheme =
    process.env.GOOGLE_IOS_URL_SCHEME ||
    "com.googleusercontent.apps.419517320892-pp5hiqkgfm3q2p4g2i10urum1an4ej6o";

  const nativePlugins: NonNullable<ExpoConfig["plugins"]> = enabled
    ? [
        "@react-native-firebase/app",
        "@react-native-firebase/auth",
        [
          "@react-native-google-signin/google-signin",
          { iosUrlScheme },
        ],
      ]
    : [];

  return {
    ...config,
    name: "EatSmart",
    slug: "eatsmart",
    ios: {
      ...config.ios,
      bundleIdentifier: "com.shricharan.EatSmart",
      ...(enabled
        ? {
            googleServicesFile:
              process.env.GOOGLE_SERVICES_PLIST || "./GoogleService-Info.plist",
          }
        : {}),
    },
    android: {
      ...config.android,
      ...(enabled
        ? {
            googleServicesFile:
              process.env.GOOGLE_SERVICES_JSON || "./google-services.json",
          }
        : {}),
    },
    plugins: [
      ...(config.plugins || []),
      "./plugins/with-android-kotlin.cjs",
      ...nativePlugins,
      [
        "expo-build-properties",
        {
          // Reads Firebase Auth's Kotlin 2.4 metadata and has an Expo Pika compiler artifact.
          android: { kotlinVersion: "2.3.20" },
          ...(enabled ? { ios: { useFrameworks: "static" } } : {}),
        },
      ],
    ],
  };
};
