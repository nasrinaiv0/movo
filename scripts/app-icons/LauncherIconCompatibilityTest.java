package com.nasrinai.movo;

import java.util.Arrays;

/** Synthetic OEM failure modes; not evidence of a physical manufacturer's launcher. */
public final class LauncherIconCompatibilityTest {
    static final class Fake implements LauncherIconSelection.Components {
        final boolean[] state = new boolean[LauncherIconSelection.COUNT]; { state[0] = true; }
        boolean unsupportedBatch, stale, denyBatch, failDisable;
        int orderedWrites;
        public boolean enabled(int i) { return state[i]; }
        public boolean resolves(int i) { return !stale && state[i]; }
        public void set(int i, boolean value) {
            if (!value && failDisable) { failDisable=false; throw new IllegalStateException("disable"); }
            state[i]=value; orderedWrites++;
            for (boolean enabled:state) if (enabled) return;
            throw new AssertionError("no launcher");
        }
        public void batch(int selected) {
            if (unsupportedBatch) throw new UnsupportedOperationException();
            if (denyBatch) throw new SecurityException();
            Arrays.fill(state,false); state[selected]=true;
        }
    }
    static void check(boolean ok) { if (!ok) throw new AssertionError(); }
    static void reject(Runnable r) { try { r.run(); } catch (RuntimeException expected) { return; } throw new AssertionError("accepted"); }
    public static void main(String[] args) {
        for (boolean batch: new boolean[]{false,true}) {
            Fake f = new Fake(); f.unsupportedBatch=batch;
            for (int i=0;i<LauncherIconSelection.COUNT;i++) {
                check(LauncherIconSelection.apply(f,LauncherIconSelection.name(i),batch)==i);
                check(LauncherIconSelection.confirmed(f)==i);
            }
            check(f.orderedWrites>0);
            f.state[0]=true; check(LauncherIconSelection.confirmed(f)==-1);
            check(LauncherIconSelection.apply(f,"default",batch)==0);
            Arrays.fill(f.state,false); check(LauncherIconSelection.confirmed(f)==-1);
            check(LauncherIconSelection.apply(f,"AppIcon-Gold",batch)==3);
            f.failDisable=true; reject(()->LauncherIconSelection.apply(f,"AppIcon-Silver",batch));
            check(LauncherIconSelection.confirmed(f)==3);
            f.stale=true; reject(()->LauncherIconSelection.apply(f,"AppIcon-Bronze",batch));
            check(LauncherIconSelection.confirmed(f)==-1 && f.state[0]);
            f.stale=false; check(LauncherIconSelection.confirmed(f)==0);
        }
        Fake denied=new Fake(); denied.denyBatch=true;
        reject(()->LauncherIconSelection.apply(denied,"AppIcon-Gold",true));
        check(LauncherIconSelection.confirmed(denied)==0);
        reject(()->LauncherIconSelection.apply(denied,"evil",true));
        check(LauncherIconSelection.confirmed(denied)==0);
        System.out.println("Synthetic compatibility: both ordered and unsupported-batch paths, repair, rollback, stale resolution, denial and allowlist passed");
    }
}
