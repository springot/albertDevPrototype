// Three.js is bundled with this route so previews also work without a CDN.
// The self-contained CommonJS build is evaluated only inside the sandboxed iframe.
import threeSource from "../../../node_modules/three/build/three.cjs?raw";

function scriptValue(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

const bundledThree = scriptValue(threeSource);

/**
 * Create an isolated preview document. The owner must use sandbox="allow-scripts".
 * Examples receive THREE, container, width, height, mount({ scene, camera, renderer })
 * and onFrame(({ time, delta }) => {}). Time and delta are expressed in seconds.
 */
export function createPreviewDocument(code: string, runId: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    * { box-sizing: border-box; }
    html, body, #scene { width: 100%; height: 100%; margin: 0; overflow: hidden; }
    body { background: #101827; color: #e2e8f0; font-family: system-ui, sans-serif; }
    canvas { display: block; width: 100%; height: 100%; outline: none; }
    #failure { position: absolute; inset: 0; display: none; align-items: center; justify-content: center;
      padding: 28px; background: rgba(16, 24, 39, .95); }
    #failure p { width: min(100%, 440px); margin: 0; color: #fda4af; font: 13px/1.8 system-ui, sans-serif;
      white-space: pre-wrap; overflow-wrap: anywhere; }
  </style>
</head>
<body>
  <div id="scene"></div>
  <div id="failure" role="alert"><p></p></div>
  <script>
  (() => {
    "use strict";
    const runId = ${scriptValue(runId)};
    const userCode = ${scriptValue(code)};
    const container = document.getElementById("scene");
    const frameCallbacks = new Set();
    let active = null;
    let failed = false;
    let disposed = false;
    let frameId = 0;
    let observer = null;
    let startedAt = 0;
    let previousTime = 0;
    let statsStartedAt = 0;
    let frameCount = 0;
    let ready = false;

    function post(type, details = {}) {
      parent.postMessage({ source: "threejs-playground", runId, type, ...details }, "*");
    }

    function fail(error) {
      if (failed || disposed) return;
      failed = true;
      cancelAnimationFrame(frameId);
      let message = error && error.message ? error.message : String(error || "代码运行失败");
      if (/creating WebGL context|WebGL 2 is not available|WebGL2.*not supported/i.test(message)) {
        message = "无法创建 WebGL 2 上下文，请检查浏览器是否启用了硬件加速。\\n" + message;
      }
      const stack = error && error.stack ? String(error.stack) : "";
      const location = stack.match(/threejs-playground-user\\.js:(\\d+):(\\d+)/);
      if (location) message += "\\n代码第 " + Math.max(1, Number(location[1]) - 3) + " 行";
      const failure = document.getElementById("failure");
      failure.style.display = "flex";
      failure.querySelector("p").textContent = message;
      post("error", { message });
    }

    window.addEventListener("error", event => {
      event.preventDefault();
      fail(event.error || new Error(event.message));
    });
    window.addEventListener("unhandledrejection", event => {
      event.preventDefault();
      fail(event.reason);
    });

    function dimensions() {
      return { width: Math.max(1, container.clientWidth), height: Math.max(1, container.clientHeight) };
    }

    function resize() {
      if (!active || failed || disposed) return;
      try {
        const { renderer, camera } = active;
        const { width, height } = dimensions();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        if (camera.isPerspectiveCamera) {
          camera.aspect = width / height;
        } else if (camera.isOrthographicCamera) {
          const halfHeight = (camera.top - camera.bottom) / 2;
          const center = (camera.left + camera.right) / 2;
          camera.left = center - halfHeight * width / height;
          camera.right = center + halfHeight * width / height;
        }
        camera.updateProjectionMatrix();
      } catch (error) {
        fail(error);
      }
    }

    function mount(value) {
      if (active) throw new Error("每次运行只能调用一次 mount({ scene, camera, renderer })。");
      if (!value || !value.scene?.isScene || !value.camera?.isCamera || !value.renderer?.isWebGLRenderer) {
        throw new Error("mount 需要有效的 THREE.Scene、相机和 THREE.WebGLRenderer。");
      }
      active = value;
      container.replaceChildren(value.renderer.domElement);
      value.renderer.domElement.addEventListener("webglcontextlost", event => {
        event.preventDefault();
        fail(new Error("WebGL 上下文已丢失，请点击运行重新创建场景。"));
      });
      if (!value.renderer.debug.onShaderError) {
        value.renderer.debug.onShaderError = (gl, program, vertexShader, fragmentShader) => {
          const details = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertexShader),
            gl.getShaderInfoLog(fragmentShader)].filter(Boolean).join("\\n");
          fail(new Error("着色器编译失败\\n" + details));
        };
      }
      resize();
      observer = new ResizeObserver(resize);
      observer.observe(container);
    }

    function onFrame(callback) {
      if (typeof callback !== "function") throw new Error("onFrame 需要一个动画回调函数。");
      frameCallbacks.add(callback);
      return () => frameCallbacks.delete(callback);
    }

    function render(timestamp) {
      if (failed || disposed) return;
      if (!startedAt) startedAt = previousTime = statsStartedAt = timestamp;
      const time = (timestamp - startedAt) / 1000;
      const delta = Math.min((timestamp - previousTime) / 1000, 0.1);
      previousTime = timestamp;
      try {
        for (const callback of frameCallbacks) callback({ time, delta });
        if (failed || disposed) return;
        active.renderer.render(active.scene, active.camera);
        if (failed || disposed) return;
        if (!ready) {
          ready = true;
          post("ready");
        }
        frameCount += 1;
        if (timestamp - statsStartedAt >= 700) {
          post("stats", { fps: Math.round(frameCount * 1000 / (timestamp - statsStartedAt)) });
          statsStartedAt = timestamp;
          frameCount = 0;
        }
        frameId = requestAnimationFrame(render);
      } catch (error) {
        fail(error);
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frameId);
      observer?.disconnect();
      frameCallbacks.clear();
      if (!active) return;
      const geometries = new Set();
      const materials = new Set();
      const textures = new Set();
      active.scene.traverse(object => {
        if (object.geometry) geometries.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (!material) continue;
          materials.add(material);
          for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
          for (const uniform of Object.values(material.uniforms || {})) {
            if (uniform?.value?.isTexture) textures.add(uniform.value);
          }
        }
      });
      if (active.scene.background?.isTexture) textures.add(active.scene.background);
      if (active.scene.environment?.isTexture) textures.add(active.scene.environment);
      for (const resource of [...geometries, ...materials, ...textures]) {
        try { resource.dispose(); } catch (error) { /* Release remaining resources even after a custom disposal error. */ }
      }
      active.renderer.dispose();
      active.renderer.forceContextLoss();
      active = null;
    }

    window.addEventListener("pagehide", dispose);
    window.addEventListener("unload", dispose);
    window.addEventListener("message", event => {
      if (event.source === parent && event.data?.source === "threejs-playground" &&
          event.data?.runId === runId && event.data?.type === "dispose") dispose();
    });

    try {
      const THREE = {};
      new Function("exports", ${bundledThree} + "\\n//# sourceURL=threejs-local-runtime.js")(THREE);
      const { width, height } = dimensions();
      const execute = new Function("THREE", "container", "width", "height", "mount", "onFrame",
        '"use strict";\\n' + userCode + "\\n//# sourceURL=threejs-playground-user.js");
      execute(THREE, container, width, height, mount, onFrame);
      if (!active) throw new Error("请使用 mount({ scene, camera, renderer }) 将场景挂载到预览区。");
      if (!failed && !disposed) frameId = requestAnimationFrame(render);
    } catch (error) {
      fail(error);
    }
  })();
  </script>
</body>
</html>`;
}
