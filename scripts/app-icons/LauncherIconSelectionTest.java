package com.nasrinai.movo;

import java.util.Arrays;

/** Host-only test of the same selection policy used by the Android plugin. */
public final class LauncherIconSelectionTest {
    private static final class Fake implements LauncherIconSelection.Components {
        final boolean[] state = {true,false,false,false,false};
        boolean failDisable;
        boolean atomic;
        @Override public boolean enabled(int i) { return state[i]; }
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
            String[] names={"AppIcon-Bronze","AppIcon-Silver","AppIcon-Gold","AppIcon-Platinum",null};
            int[] expected={1,2,3,4,0};
            for(int i=0;i<names.length;i++) { LauncherIconSelection.apply(f,names[i],atomic); only(f,expected[i]); }
            check(f.atomic==atomic,"API 33 batch path");
            try { LauncherIconSelection.apply(f,"com.other.Activity",atomic); throw new AssertionError("invalid accepted"); }
            catch(IllegalArgumentException expectedError) { only(f,0); }
        }
        Fake f=new Fake(); f.failDisable=true;
        try { LauncherIconSelection.apply(f,"AppIcon-Gold",false); throw new AssertionError("failure accepted"); }
        catch(IllegalStateException expected) { only(f,0); }
        f.state[0]=false; f.state[2]=true; f.state[3]=true;
        LauncherIconSelection.apply(f,"AppIcon-Platinum",false); only(f,4);
        System.out.println("Launcher selection policy: all 14 switch, reject, rollback and repair cases passed");
    }
}
