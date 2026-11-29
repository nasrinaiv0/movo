package com.nasrinai.movo;

/** Launcher-only state machine; the real Activity is never disabled. */
final class LauncherIconSelection {
    private static final String[] SUFFIXES = {"Default", "Bronze", "Silver", "Gold", "Platinum"};
    static final int COUNT = SUFFIXES.length;
    interface Components { boolean enabled(int i); void set(int i, boolean enabled); void batch(int selected); boolean resolves(int selected); }
    static String className(int i) { return "com.nasrinai.movo.Launcher" + SUFFIXES[i]; }
    static String name(int i) { return i == 0 ? "default" : "AppIcon-" + SUFFIXES[i]; }
    static int index(String name) {
        if (name == null || name.isEmpty() || name.equals("default")) return 0;
        for (int i=1;i<COUNT;i++) if (("AppIcon-"+SUFFIXES[i]).equals(name)) return i;
        throw new IllegalArgumentException("Unknown MOVO app icon");
    }
    static synchronized int confirmed(Components components) {
        for (int i=0;i<COUNT;i++) if (matches(components,i)) return i;
        return -1;
    }
    static synchronized int apply(Components components, String name, boolean atomic) {
        int selected = index(name), previous = -1;
        for (int i=0;i<COUNT;i++) if (components.enabled(i) && previous==-1) previous=i;
        if (matches(components,selected)) return selected;
        try {
            select(components,selected,atomic);
            if (!matches(components,selected)) throw new IllegalStateException("Launcher selection not confirmed");
            return selected;
        } catch (RuntimeException failure) {
            try {
                select(components,previous<0?0:previous,atomic);
                if (!matches(components,previous<0?0:previous)) throw new IllegalStateException("Launcher rollback not confirmed");
            } catch (RuntimeException rollbackFailure) {
                failure.addSuppressed(rollbackFailure);
                // Last resort: restore the default alias using the ordered path, never disable MainActivity.
                try { select(components,0,false); }
                catch (RuntimeException recoveryFailure) { failure.addSuppressed(recoveryFailure); }
            }
            throw failure;
        }
    }
    private static boolean matches(Components components,int selected) {
        for (int i=0;i<COUNT;i++) if (components.enabled(i)!=(i==selected)) return false;
        return components.resolves(selected);
    }
    private static void select(Components components,int selected,boolean atomic) {
        if (atomic) {
            try { components.batch(selected); return; }
            catch (UnsupportedOperationException unsupported) { /* OEM does not implement batch; use ordered updates. */ }
        }
        // Enable first, so there is no intermediate state without a launcher.
        if (!components.enabled(selected)) components.set(selected,true);
        for (int i=0;i<COUNT;i++) if (i!=selected && components.enabled(i)) components.set(i,false);
    }
}
