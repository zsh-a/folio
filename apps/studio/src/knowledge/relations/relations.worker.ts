import { DiscoveryMirror, type DiscoveryDelta } from "./discoveryMirror";

const mirror = new DiscoveryMirror();
self.addEventListener("message", ({ data }: MessageEvent<DiscoveryDelta>) => {
  self.postMessage(mirror.run(data));
});
