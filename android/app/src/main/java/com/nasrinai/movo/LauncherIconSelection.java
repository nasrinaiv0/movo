package com.nasrinai.movo;

/** Launcher-only state machine; the real Activity is never disabled. */
final class LauncherIconSelection {
    private static final String[] SUFFIXES = {"Default", "Bronze", "Silver", "Gold", "Platinum"};
    static final int COUNT = SUFFIXES.length;
    interface Components { boolean enabled(int i); void set(int i, boolean enabled); void batch(int selected); }
    static String className(int i) { return "com.nasrinai.movo.Launcher" + SUFFIXES[i]; }
    static int index(String name) {
        if (name == null || name.isEmpty() || name.equals("default")) return 0;
        for (int i=1;i<COUNT;i++) if (("AppIcon-"+SUFFIXES[i]).equals(name)) return i;
        throw new IllegalArgumentException("Unknown MOVO app icon");
    }
    static synchronized void apply(Components components, String name, boolean atomic) {
        int selected = index(name), previous = -1;
        boolean same = true;
        for (int i=0;i<COUNT;i++) {
            boolean enabled=components.enabled(i);
            if (enabled && previous==-1) previous=i;
            if (enabled!=(i==selected)) same=false;
        }
        if (same) return;
        try {
            select(components,selected,atomic);
        } catch (RuntimeException failure) {
            try { select(components,previous<0?0:previous,atomic); }
            catch (RuntimeException rollbackFailure) { failure.addSuppressed(rollbackFailure); }
            throw failure;
        }
    }
    private static void select(Components components,int selected,boolean atomic) {
        if (atomic) { components.batch(selected); return; }
        // Pre-33: enable first, so there is no intermediate state without a launcher.
        if (!components.enabled(selected)) components.set(selected,true);
        for (int i=0;i<COUNT;i++) if (i!=selected && components.enabled(i)) components.set(i,false);
    }
}
