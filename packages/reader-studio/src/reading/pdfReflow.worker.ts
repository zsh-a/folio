import { analyzePdfFlow, type FlowInput } from "./pdfReflowLayout";

self.onmessage = (event: MessageEvent<FlowInput>) => {
  self.postMessage(analyzePdfFlow(event.data));
};
