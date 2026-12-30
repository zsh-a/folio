import type { ResizeRequest, ImageVariant } from "../content/imageVariants";

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ResizeRequest>) => void;
  postMessage: (message: ImageVariant | null) => void;
};

async function resize({ blob, edge, width, height }: ResizeRequest): Promise<ImageVariant> {
  const shrink = width && height && Math.max(width, height) > edge;
  const bitmap = await createImageBitmap(
    blob,
    shrink
      ? {
          ...(width > height ? { resizeWidth: edge } : { resizeHeight: edge }),
          resizeQuality: "high",
        }
      : {},
  );
  try {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(bitmap.width * scale)),
      Math.max(1, Math.round(bitmap.height * scale)),
    );
    const context = canvas.getContext("2d");
    if (!context) throw new Error("图片画布不可用");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const result = await canvas.convertToBlob({
      type: "image/webp",
      quality: edge <= 512 ? 0.8 : 0.92,
    });
    return { blob: result, width: canvas.width, height: canvas.height };
  } finally {
    bitmap.close();
  }
}

scope.onmessage = ({ data }) => {
  void resize(data).then(
    (result) => scope.postMessage(result),
    () => scope.postMessage(null),
  );
};
