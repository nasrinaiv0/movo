package com.nasrinai.movo;

import java.util.Arrays;

/** Host-only test of the same selection policy used by the Android plugin. */
public final class LauncherIconSelectionTest {
    private static final class Fake implements LauncherIconSelection.Components {
        final boolean[] state = new boolean[LauncherIconSelection.COUNT]; { state[0] = true; }
        boolean failDisable;
        boolean atomic;
        boolean staleResolution;
        @Override public boolean enabled(int i) { return state[i]; }
        @Override public boolean resolves(int selected) { return !staleResolution && state[selected]; }
        @Override public void set(int i, boolean enabled) {
            if (!enabled && failDisable) { failDisable=false; throw new IllegalStateException("synthetic disable failure"); }
            state[i]=enabled;
            check(any(), "must never hide the app");
        }
        @Override public void batch(int selected) { atomic=true; Arrays.fill(state,false); state[selected]=true; }
        boolean any() { for(boolean b:state) if(b) return true; return false; }
    }
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private static void only(Fake f, int selected) { for(int i=0;i<f.state.length;i++) check(f.state[i]==(i==selected),"exactly one launcher must be enabled"); }
    public static void main(String[] args) {
        for (boolean atomic: new boolean[]{false,true}) {
            Fake f=new Fake();
            String[] names={"AppIcon-Bronze","AppIcon-Silver","AppIcon-Gold","AppIcon-Platinum",
                "AppIcon-Plain","AppIcon-Bronze-Plain","AppIcon-Silver-Plain","AppIcon-Gold-Plain","AppIcon-Platinum-Plain",null};
            int[] expected={1,2,3,4,5,6,7,8,9,0};
            for(int i=0;i<names.length;i++) { check(LauncherIconSelection.apply(f,names[i],atomic)==expected[i],"confirmed selection"); only(f,expected[i]); }
            check(f.atomic==atomic,"API 33 batch path");
            try { LauncherIconSelection.apply(f,"com.other.Activity",atomic); throw new AssertionError("invalid accepted"); }
            catch(IllegalArgumentException expectedError) { only(f,0); }
            f.staleResolution=true;
            try { LauncherIconSelection.apply(f,"AppIcon-Gold",atomic); throw new AssertionError("stale launcher accepted"); }
            catch(IllegalStateException expectedError) { only(f,0); }
            f.staleResolution=false;
            check(LauncherIconSelection.apply(f,"AppIcon-Gold",atomic)==3,"retry confirms Gold"); only(f,3);
            check(LauncherIconSelection.name(3).equals("AppIcon-Gold"),"bridge name");
            check(LauncherIconSelection.name(0).equals("default"),"default bridge name");
            check(LauncherIconSelection.className(5).equals("com.nasrinai.movo.LauncherPlain"),"plain alias");
            check(LauncherIconSelection.className(8).equals("com.nasrinai.movo.LauncherGoldPlain"),"plain badge alias");
        }
        Fake f=new Fake(); f.failDisable=true;
        try { LauncherIconSelection.apply(f,"AppIcon-Gold",false); throw new AssertionError("failure accepted"); }
        catch(IllegalStateException expected) { only(f,0); }
        f.state[0]=false; f.state[2]=true; f.state[3]=true;
        LauncherIconSelection.apply(f,"AppIcon-Platinum",false); only(f,4);
        System.out.println("Launcher selection policy: all 28 switch, reject, rollback, repair and stale-resolution retry cases passed");
    }
}
