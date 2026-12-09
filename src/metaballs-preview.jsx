import {useLayoutEffect, useRef} from 'react';
import {createRoot} from 'react-dom/client';
import MetaBalls from './MetaBalls';

function VinylMetaBalls({design, onReady}) {
  const host = useRef(null);

  useLayoutEffect(() => {
    const canvas = host.current.querySelector('canvas');
    const getContext = canvas.getContext;
    // Keep the visible frame available to the studio's PNG exporter.
    canvas.getContext = function (type, options) {
      const context = getContext.call(this, type, {...options, preserveDrawingBuffer: true});
      if (type === 'webgl2' && context) onReady(canvas);
      return context;
    };
    const lost = () => onReady(null);
    canvas.addEventListener('webglcontextlost', lost);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
    };
  }, [onReady]);

  return <div ref={host} className="liquid-metaballs-engine">
    <MetaBalls
      color={design.colors[2]}
      cursorBallColor={design.colors[2]}
      variant="solid"
      motion="orbit"
      ballCount={design.ballCount ?? 15}
      animationSize={25}
      gooeyness={design.gooeyness ?? 0.75}
      stretch={0.5}
      wobble={0.55}
      enableTransparency
      speed={0.02}
      clumpFactor={design.clumpFactor ?? 0.8}
      cursorBallSize={4.75}
      hoverSmoothness={0.11}
      stickiness={0.6}
    />
  </div>;
}

export function createMetaBallsPreview(host, onReady) {
  let root;
  let seed;
  return {
    show(design) {
      root ??= createRoot(host);
      if (seed !== design.seed) {
        onReady(null);
        seed = design.seed;
      }
      root.render(<VinylMetaBalls key={seed} design={design} onReady={onReady} />);
    },
    hide() {
      if (!root) return;
      root.unmount();
      root = undefined;
      seed = undefined;
      onReady(null);
    }
  };
}
