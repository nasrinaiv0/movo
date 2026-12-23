// The one place MOVO touches @moerat/liquid-glass. It is loaded on demand, and only where MOVO draws its own glass
// (the website and Android with Liquid Glass on). The iPhone app keeps UIKit's glass and never loads this.
let engine = null;

/** The renderer needs WebGL2 on a canvas owned by a worker. Without it MOVO keeps its present look. */
export function glassEngineSupported(scope = typeof window === 'undefined' ? null : window) {
  return Boolean(scope && typeof scope.Worker === 'function' && typeof scope.OffscreenCanvas === 'function' &&
    typeof scope.WebGL2RenderingContext === 'function' &&
    typeof scope.HTMLCanvasElement?.prototype?.transferControlToOffscreen === 'function');
}

export function loadGlassEngine() {
  if (!engine) engine = import('@moerat/liquid-glass').catch(error => { engine = null; throw error; });
  return engine;
}
