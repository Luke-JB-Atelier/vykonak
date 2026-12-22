"use strict";
let sweepReady;
function loadSweep() {
  if (!sweepReady) {
    importScripts("counter-cluster.js?v=944", "counter-sweep.js?v=944", "counter-instances.js?v=944", "counter-presence.js?v=944", "counter-instance-session.js?v=944", "vendor/opencv-4.13.0.js");
    sweepReady = new Promise((resolve, reject) => {
      // OpenCV's module is thenable; wrap it rather than resolving it directly.
      const initialize = cv => resolve({counter:new self.CounterSweep(cv),instances:new self.CounterInstanceSession(cv),cv});
      if (self.cv.Mat) initialize(self.cv);
      else self.cv.then(initialize, reject);
    });
  }
  return sweepReady;
}

self.onmessage = async function (event) {
  const { pixels, width, height, time, method, profile, focus } = event.data;
  try {
    const {counter,instances,cv} = await loadSweep();
    const started=performance.now();
    const result=method==='instances'?instances.process(pixels,width,height,profile,time,focus):counter.process(pixels,width,height,{time});
    self.postMessage({ ...result, width, height, processingMs:Math.round(performance.now()-started) });
  } catch (error) {
    self.postMessage({ error: "detection-failed" });
  }
};
