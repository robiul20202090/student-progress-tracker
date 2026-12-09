-keepattributes SourceFile,LineNumberTable
-keepclassmembers class com.scholasticledger.spt.MainActivity$SPTAndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
# Unused optional Facebook provider inside @capacitor-firebase/authentication
-dontwarn com.facebook.**
-dontwarn io.capawesome.capacitorjs.plugins.firebase.authentication.handlers.FacebookAuthProviderHandler
