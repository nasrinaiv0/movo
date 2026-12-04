# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# Compact DEX class names on AGP 8.13. Android's default and the bridge
# keep rules below preserve names required for dynamic lookup.
-repackageclasses

# Capacitor bridge contract. These replace Capacitor's bundled consumer rules,
# which android/build.gradle drops: those also kept every field and helper of
# every plugin ({ *; }), so R8 could not optimize, rename or remove that code.
# Capacitor reaches a plugin only through:
#  - Class.forName(name in capacitor.plugins.json) and the public no-arg
#    constructor (PluginManager, PluginHandle);
#  - the @CapacitorPlugin annotation and its @Permission entries;
#  - public @PluginMethod methods, found by name with getMethods(), including
#    inherited ones such as addListener and checkPermissions;
#  - @PermissionCallback / @ActivityCallback methods, found by name on the
#    plugin class and its superclasses.
# Everything else in a plugin is ordinary code for R8. This includes the
# MovoNativePlugin security vault; ReleaseBridgeSmokeTest checks every
# plugin's reflected method names and calls on the minified release build.
-keep public class * extends com.getcapacitor.Plugin {
    public <init>();
}
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    public <init>();
    @com.getcapacitor.PluginMethod public <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}
-keepclassmembers class com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}
# Annotation types are read at runtime; without these, R8 full mode can treat
# them as never instantiated (see Capacitor's own rules).
-keep @interface com.getcapacitor.annotation.** { *; }
-keep @interface com.getcapacitor.PluginMethod { *; }
-keep @interface com.getcapacitor.NativePlugin { *; }
-keepattributes RuntimeVisibleAnnotations,AnnotationDefault,Signature,InnerClasses

# Merged rule set for review and for scripts/r8/experiment.py, which checks
# that Capacitor's broad bundled rule is really gone (path relative to this file).
-printconfiguration build/outputs/r8-merged-configuration.txt
